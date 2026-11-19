import hashlib
import hmac
import json
import os
import secrets
import sqlite3
import time
import uuid
from contextlib import asynccontextmanager, contextmanager
from pathlib import Path
from urllib.parse import urlparse

from fastapi import Depends, FastAPI, HTTPException, Request, Response
from fastapi.responses import FileResponse
from pydantic import BaseModel, ConfigDict, Field

DB = os.getenv('DATABASE_PATH', 'data/jonoobco.db')
MEDIA = Path(DB).parent / 'media'
USERNAME = os.getenv('ADMIN_USERNAME', 'admin')
PASSWORD = os.environ.get('ADMIN_PASSWORD', '')
LOCAL_SHORT_PASSWORD = (
    os.getenv('ALLOW_SHORT_LOCAL_ADMIN_PASSWORD', '').lower() == 'true'
    and os.getenv('BIND_ADDRESS') == '127.0.0.1'
    and os.getenv('COOKIE_SECURE', 'false').lower() == 'false'
)
minimum_password_length = 12 if LOCAL_SHORT_PASSWORD else 16
if not minimum_password_length <= len(PASSWORD) <= 256 or PASSWORD == 'replace-with-a-long-random-password':
    raise RuntimeError(f'ADMIN_PASSWORD must contain at least {minimum_password_length} characters')
SALT = secrets.token_bytes(16)
PASSWORD_HASH = hashlib.scrypt(PASSWORD.encode(), salt=SALT, n=16384, r=8, p=1)
SECURE = os.getenv('COOKIE_SECURE', 'false').lower() == 'true'
MAX_CONTENT = 2 * 1024 * 1024

@contextmanager
def db():
    conn = sqlite3.connect(DB, timeout=15)
    conn.row_factory = sqlite3.Row
    try:
        with conn:
            yield conn
    finally:
        conn.close()

DEFAULT = json.loads(Path(__file__).with_name('company.json').read_text(encoding='utf-8'))

@asynccontextmanager
async def lifespan(app):
    Path(DB).parent.mkdir(parents=True, exist_ok=True)
    with db() as c:
        c.executescript('''CREATE TABLE IF NOT EXISTS content(id INTEGER PRIMARY KEY, body TEXT NOT NULL);
        CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY, expires REAL NOT NULL);
        CREATE TABLE IF NOT EXISTS messages(id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT, phone TEXT, company TEXT, service TEXT, message TEXT, created REAL, seen INTEGER DEFAULT 0);
        CREATE TABLE IF NOT EXISTS limits(key TEXT PRIMARY KEY, count INTEGER, expires REAL);''')
        if not any(column['name'] == 'kind' for column in c.execute('PRAGMA table_info(messages)')):
            c.execute("ALTER TABLE messages ADD COLUMN kind TEXT NOT NULL DEFAULT 'cooperation'")
        c.execute('INSERT OR IGNORE INTO content VALUES(1,?)', (json.dumps(DEFAULT, ensure_ascii=False),))
    yield

app = FastAPI(title='Jonoobco API', lifespan=lifespan, docs_url=None, redoc_url=None)

@app.middleware('http')
async def protection(request: Request, call_next):
    if request.method not in ('GET','HEAD','OPTIONS'):
        origin = request.headers.get('origin')
        if origin and urlparse(origin).netloc != request.headers.get('host'):
            return Response(status_code=403)
        if request.url.path == '/api/admin/media':
            return await call_next(request)
        try:
            if int(request.headers.get('content-length', '0')) > MAX_CONTENT:
                return Response(status_code=413)
        except ValueError:
            return Response(status_code=400)
        # Also enforce the limit when Content-Length is missing or chunked.
        size = 0
        chunks = []
        async for chunk in request.stream():
            size += len(chunk)
            if size > MAX_CONTENT:
                return Response(status_code=413)
            chunks.append(chunk)
        request._body = b''.join(chunks)
    response = await call_next(request)
    response.headers.setdefault('Cache-Control','no-store')
    return response

def throttle(request, kind, maximum):
    # Node overwrites this header and is the only exposed ingress in Compose.
    key = kind + ':' + (request.headers.get('x-jonoobco-client') or (request.client.host if request.client else 'local'))[:64]
    now = time.time()
    with db() as c:
        c.execute('DELETE FROM limits WHERE expires < ?', (now,))
        row = c.execute('SELECT count FROM limits WHERE key=?', (key,)).fetchone()
        if row and row['count'] >= maximum:
            raise HTTPException(429, 'تعداد درخواست‌ها زیاد است؛ چند دقیقه دیگر تلاش کنید.')
        c.execute('INSERT INTO limits VALUES(?,1,?) ON CONFLICT(key) DO UPDATE SET count=count+1', (key, now+600))

def admin(request: Request):
    token = hashlib.sha256(request.cookies.get('session','').encode()).hexdigest()
    with db() as c:
        row = c.execute('SELECT token FROM sessions WHERE token=? AND expires>?', (token,time.time())).fetchone()
    if not row:
        raise HTTPException(401, 'ابتدا وارد حساب مدیریت شوید.')

class Login(BaseModel):
    username: str = Field(max_length=100)
    password: str = Field(max_length=256)

class TextModel(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)

class Service(TextModel):
    title: str = Field(min_length=1,max_length=100)
    description: str = Field(min_length=1,max_length=1000)
    icon: str = Field(default='build', pattern='^(design|build|supply|maintain)$')
    title_en: str = Field(default='',max_length=100)
    description_en: str = Field(default='',max_length=1000)

Asset = str

class Project(TextModel):
    id: str = Field(min_length=1,max_length=100)
    title: str = Field(min_length=1,max_length=150)
    category: str = Field(min_length=1,max_length=100)
    location: str = Field(max_length=100)
    description: str = Field(max_length=2000)
    title_en: str = Field(default='',max_length=150)
    category_en: str = Field(default='',max_length=100)
    location_en: str = Field(default='',max_length=100)
    description_en: str = Field(default='',max_length=2000)
    employer: str = Field(default='',max_length=150)
    employer_en: str = Field(default='',max_length=150)
    scope: str = Field(default='',max_length=1000)
    scope_en: str = Field(default='',max_length=1000)
    phase: str = Field(default='ongoing',pattern='^(ongoing|completed)$')
    photos: list[Asset] = Field(default_factory=list,max_length=15)
    videos: list[Asset] = Field(default_factory=list,max_length=5)
    endorsement: Asset = ''

class Entry(TextModel):
    name: str = Field(min_length=1,max_length=200)
    name_en: str = Field(default='',max_length=200)
    detail: str = Field(default='',max_length=3000)
    detail_en: str = Field(default='',max_length=3000)
    role: str = Field(default='',max_length=150)
    role_en: str = Field(default='',max_length=150)
    asset: Asset = ''
    video: Asset = ''
    lat: float | None = Field(default=None,ge=-90,le=90)
    lon: float | None = Field(default=None,ge=-180,le=180)

class SolarPhoto(TextModel):
    name: str = Field(min_length=1,max_length=200)
    name_en: str = Field(default='',max_length=200)
    asset: Asset = Field(min_length=1,max_length=200)

class Content(TextModel):
    company: str = Field(min_length=1,max_length=100)
    tagline: str = Field(min_length=1,max_length=200)
    description: str = Field(min_length=1,max_length=2000)
    about: str = Field(min_length=1,max_length=5000)
    phone: str = Field(max_length=100)
    email: str = Field(max_length=200)
    address: str = Field(max_length=500)
    postal_code: str = Field(default='',pattern=r'^(?:[0-9]{10})?$')
    registration_number: str = Field(default='',max_length=20,pattern=r'^[0-9]*$')
    national_id: str = Field(default='',pattern=r'^(?:[0-9]{11})?$')
    services: list[Service] = Field(max_length=20)
    projects: list[Project] = Field(max_length=100)
    company_en: str = Field(default='',max_length=100)
    tagline_en: str = Field(default='',max_length=200)
    description_en: str = Field(default='',max_length=2000)
    about_en: str = Field(default='',max_length=5000)
    history: str = Field(default='',max_length=5000)
    history_en: str = Field(default='',max_length=5000)
    hse: str = Field(default='',max_length=5000)
    hse_en: str = Field(default='',max_length=5000)
    quality: str = Field(default='',max_length=5000)
    quality_en: str = Field(default='',max_length=5000)
    address_en: str = Field(default='',max_length=500)
    whatsapp: str = Field(default='',pattern=r'^(?:\+?[0-9]{8,15})?$')
    logo: Asset = ''
    managers: list[Entry] = Field(default_factory=list,max_length=30)
    industries: list[Entry] = Field(default_factory=list,max_length=40)
    equipment: list[Entry] = Field(default_factory=list,max_length=40)
    clients: list[Entry] = Field(default_factory=list,max_length=40)
    certificates: list[Entry] = Field(default_factory=list,max_length=40)
    testimonials: list[Entry] = Field(default_factory=list,max_length=40)
    documents: list[Entry] = Field(default_factory=list,max_length=40)
    gallery: list[Entry] = Field(default_factory=list,max_length=60)
    solar: list[SolarPhoto] = Field(default_factory=list,max_length=60)
    locations: list[Entry] = Field(default_factory=list,max_length=20)

class Message(TextModel):
    name: str = Field(min_length=2,max_length=100)
    phone: str = Field(min_length=7,max_length=30, pattern=r'^[+\d\s()\-]+$')
    company: str = Field(default='',max_length=150)
    service: str = Field(default='',max_length=100)
    message: str = Field(min_length=10,max_length=3000)
    kind: str = Field(default='cooperation',pattern='^(cooperation|quote)$')

@app.get('/api/health')
def health():
    with db() as c:
        c.execute('SELECT 1').fetchone()
    return {'status':'ok'}

@app.get('/api/content')
def content():
    with db() as c:
        saved = json.loads(c.execute('SELECT body FROM content WHERE id=1').fetchone()['body'])
    return Content.model_validate({**DEFAULT, **saved})

@app.post('/api/auth/login')
def login(body: Login, request: Request, response: Response):
    throttle(request, 'login', 15)
    candidate = hashlib.scrypt(body.password.encode(),salt=SALT,n=16384,r=8,p=1)
    if not (hmac.compare_digest(body.username.encode(),USERNAME.encode()) & hmac.compare_digest(candidate,PASSWORD_HASH)):
        raise HTTPException(401, 'نام کاربری یا رمز عبور صحیح نیست.')
    token = secrets.token_urlsafe(48)
    with db() as c:
        c.execute('DELETE FROM sessions WHERE expires < ?', (time.time(),))
        c.execute('INSERT INTO sessions VALUES(?,?)',(hashlib.sha256(token.encode()).hexdigest(),time.time()+28800))
    response.set_cookie('session',token,httponly=True,samesite='strict',secure=SECURE,max_age=28800,path='/')
    return {'username':USERNAME}

@app.get('/api/auth/me', dependencies=[Depends(admin)])
def me():
    return {'username':USERNAME}

@app.post('/api/auth/logout')
def logout(request: Request, response: Response):
    with db() as c:
        c.execute('DELETE FROM sessions WHERE token=?',(hashlib.sha256(request.cookies.get('session','').encode()).hexdigest(),))
    response.delete_cookie('session',path='/')
    return {'ok':True}

@app.put('/api/admin/content',dependencies=[Depends(admin)])
def update(body: Content):
    if len({p.id for p in body.projects}) != len(body.projects):
        raise HTTPException(422,'شناسه پروژه‌ها باید یکتا باشد.')
    pictures = ('jpg','png','webp')
    if body.logo != DEFAULT['logo']:
        validate_asset(body.logo,pictures)
    bundled_solar_images = {photo['asset'] for photo in DEFAULT['solar']}
    bundled_gallery_images = {photo['asset'] for photo in DEFAULT['gallery']}
    for photo in body.solar:
        if photo.asset not in bundled_solar_images:
            validate_asset(photo.asset,pictures)
    for project in body.projects:
        for photo in project.photos:
            validate_asset(photo,pictures)
        for video in project.videos:
            validate_asset(video,('mp4',))
        validate_asset(project.endorsement,('pdf',))
    for section in ('managers','industries','equipment','clients','certificates','testimonials','documents','gallery','locations'):
        extensions = ('pdf',) if section=='documents' else (*pictures,'pdf') if section=='certificates' else pictures
        for item in getattr(body,section):
            if section != 'gallery' or item.asset not in bundled_gallery_images:
                validate_asset(item.asset,extensions)
            validate_asset(item.video,('mp4',))
            if section=='locations' and (item.lat is None) != (item.lon is None):
                raise HTTPException(422,'برای نمایش روی نقشه، هر دو مختصات موقعیت را وارد کنید.')
    with db() as c:
        if 'solar' in body.model_fields_set:
            c.execute('UPDATE content SET body=? WHERE id=1',(body.model_dump_json(),))
        else:
            c.execute("""
                UPDATE content
                SET body=json_patch(?, json_object('solar', json_extract(body, '$.solar')))
                WHERE id=1
                """, (body.model_dump_json(exclude={'solar'}),))
    return {'ok':True}

@app.post('/api/contact',status_code=201)
def contact(body: Message, request: Request):
    throttle(request,'contact',20)
    with db() as c:
        c.execute('INSERT INTO messages(name,phone,company,service,message,created,kind) VALUES(?,?,?,?,?,?,?)',(body.name,body.phone,body.company,body.service,body.message,time.time(),body.kind))
    return {'ok':True,'message':'درخواست شما ثبت شد. از همراهی شما سپاسگزاریم.'}

@app.get('/api/admin/messages',dependencies=[Depends(admin)])
def messages():
    with db() as c:
        return [dict(r) for r in c.execute('SELECT * FROM messages ORDER BY id DESC LIMIT 500')]

@app.patch('/api/admin/messages/{message_id}',dependencies=[Depends(admin)])
def seen(message_id: int):
    with db() as c:
        if c.execute('UPDATE messages SET seen=1 WHERE id=?',(message_id,)).rowcount == 0:
            raise HTTPException(404,'پیام پیدا نشد.')
    return {'ok':True}

MEDIA_TYPES = {'jpg':'image/jpeg','png':'image/png','webp':'image/webp','mp4':'video/mp4','pdf':'application/pdf'}

def media_path(name):
    stem, dot, extension = name.partition('.')
    if not dot or extension not in MEDIA_TYPES or len(stem) != 32 or any(ch not in '0123456789abcdef' for ch in stem):
        return None
    path = MEDIA / name
    return path if path.is_file() else None

def validate_asset(ref,extensions):
    if not ref:
        return
    path = media_path(ref.removeprefix('/api/media/')) if ref.startswith('/api/media/') else None
    if not path or path.suffix[1:] not in extensions:
        raise HTTPException(422,'فایل انتخاب‌شده برای این بخش معتبر نیست.')

@app.post('/api/admin/media',status_code=201,dependencies=[Depends(admin)])
async def upload(request: Request):
    content_type = request.headers.get('content-type','').split(';',1)[0]
    ext = next((ext for ext,mime in MEDIA_TYPES.items() if mime == content_type),None)
    if ext is None:
        raise HTTPException(415,'فرمت مجاز: JPG، PNG، WebP، MP4 و PDF.')
    limit = 50 * 1024 * 1024 if ext == 'mp4' else 12 * 1024 * 1024
    MEDIA.mkdir(parents=True,exist_ok=True)
    name = f'{uuid.uuid4().hex}.{ext}'
    temp = MEDIA / (name + '.part')
    total = 0
    prefix = bytearray()
    try:
        with temp.open('xb') as file:
            async for chunk in request.stream():
                total += len(chunk)
                if total > limit:
                    raise HTTPException(413,'حجم فایل بیش از حد مجاز است.')
                prefix.extend(chunk[:max(0,16-len(prefix))])
                file.write(chunk)
        valid = {
            'jpg':prefix.startswith(b'\xff\xd8\xff'),
            'png':prefix.startswith(b'\x89PNG\r\n\x1a\n'),
            'webp':prefix.startswith(b'RIFF') and prefix[8:12]==b'WEBP',
            'mp4':prefix[4:8]==b'ftyp',
            'pdf':prefix.startswith(b'%PDF-'),
        }
        if not valid[ext]:
            raise HTTPException(415,'محتوای فایل با فرمت اعلام‌شده همخوانی ندارد.')
        temp.rename(MEDIA / name)
        return {'url':'/api/media/'+name}
    finally:
        temp.unlink(missing_ok=True)

@app.get('/api/media/{name}')
def media(name: str, request: Request):
    path = media_path(name)
    if not path:
        raise HTTPException(404)
    with db() as c:
        published = c.execute(
            """SELECT 1 FROM content, json_tree(content.body) AS entry
               WHERE entry.value=? AND (entry.key IN ('asset','logo','video','endorsement')
               OR entry.path LIKE '%.photos' OR entry.path LIKE '%.videos') LIMIT 1""",
            ('/api/media/'+name,),
        ).fetchone()
    if not published:
        try:
            admin(request)
        except HTTPException:
            raise HTTPException(404) from None
    headers = {'X-Content-Type-Options':'nosniff','Cache-Control':'private, no-store'}
    if path.suffix == '.pdf':
        headers['Content-Disposition'] = f'attachment; filename="{name}"'
    return FileResponse(path,media_type=MEDIA_TYPES[path.suffix[1:]],headers=headers)

import {collections,profile,limits} from './schema.js';

const $ = selector => document.querySelector(selector);
const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({
  '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'
})[c]);
const image = 'image/jpeg,image/png,image/webp';
const video = 'video/mp4';
const pdf = 'application/pdf';
const editor = $('#editor');
let data, active = 'profile', changed = false, uploading = 0, saving = false;

async function api(url, method='GET', body) {
  const options = {method};
  if (body !== undefined) {
    options.headers = {'Content-Type': body instanceof File ? body.type : 'application/json'};
    options.body = body instanceof File ? body : JSON.stringify(body);
  }
  const response = await fetch(url, options);
  const result = await response.json().catch(() => ({}));
  if (!response.ok) {
    const message = typeof result.detail === 'string' ? result.detail :
      Array.isArray(result.detail) ? 'این فیلد را بررسی کنید: ' + result.detail[0].loc.slice(1).join(' / ') :
      'درخواست انجام نشد. دوباره تلاش کنید.';
    throw Error(message);
  }
  return result;
}

function field(key, title, value, length, options={}) {
  const attributes = `name="${key}" maxlength="${length}" ${options.required?'required':''} ${options.english?'dir="ltr"':''}`;
  const control = length >= 500
    ? `<textarea ${attributes} rows="3">${esc(value)}</textarea>`
    : `<input ${attributes} value="${esc(value)}">`;
  return `<label>${title}${control}</label>`;
}

function pair(item, key, label, length, required=false) {
  return `<div class="form-row">${field(key,label,item[key],length,{required})}${field(key+'_en',label+' (English)',item[key+'_en'],length,{english:true})}</div>`;
}

function selection(key, label, current, choices) {
  return `<label>${label}<select name="${key}">${Object.entries(choices).map(([value,text]) =>
    `<option value="${value}" ${value===current?'selected':''}>${text}</option>`).join('')}</select></label>`;
}

function uploadControl(item, key, label, types, multiple=false) {
  const values = multiple ? item[key] : [item[key]];
  return `<div class="upload-control"><label>${label}<input type="file" accept="${types}" data-upload="${key}" ${multiple?'multiple':''}></label>
    <div class="file-list">${(values??[]).filter(Boolean).map((url,index)=>`<span><a href="${esc(url)}" target="_blank" rel="noopener">مشاهده فایل ${index+1}</a> <button type="button" class="remove-button" data-file-key="${key}" data-file-index="${index}">حذف</button></span>`).join('')}</div></div>`;
}

function renderProfile() {
  return Object.entries(profile).map(([key,[title,length]]) =>
    pair(data,key,title,length,['company','tagline','description','about'].includes(key))).join('')+
    `<div class="form-row">${field('phone','تلفن (شماره‌ها را با ویرگول جدا کنید)',data.phone,100)}
    ${field('postal_code','کد پستی (۱۰ رقم انگلیسی)',data.postal_code,10,{english:true})}
    ${field('whatsapp','شماره واتساپ با کد کشور (مثلاً 989…)',data.whatsapp,16)}</div>
    ${field('email','ایمیل',data.email,200,{english:true})}
    <div class="form-row">${field('registration_number','شماره ثبت (ارقام انگلیسی)',data.registration_number,20,{english:true})}
    ${field('national_id','شناسه ملی (۱۱ رقم انگلیسی)',data.national_id,11,{english:true})}</div>
    ${uploadControl(data,'logo','لوگوی رسمی شرکت',image)}`;
}

function itemEditor(item) {
  if (active === 'solar') {
    return pair(item,'name','عنوان عکس',200,true)+uploadControl(item,'asset','عکس نیروگاه',image);
  }
  if (active === 'services') {
    return pair(item,'title','عنوان خدمت',100,true)+pair(item,'description','شرح خدمت',1000,true)+
      selection('icon','نماد',item.icon,{design:'طراحی',build:'ساخت',supply:'تأمین',maintain:'پشتیبانی'});
  }
  if (active === 'projects') {
    return pair(item,'title','عنوان پروژه',150,true)+pair(item,'category','حوزه فعالیت',100,true)+
      pair(item,'employer','نام کارفرما',150)+pair(item,'location','محل اجرا',100)+
      pair(item,'description','شرح پروژه',2000)+pair(item,'scope','خدمات انجام شده',1000)+
      selection('phase','مرحله پروژه',item.phase,{ongoing:'در حال اجرا',completed:'انجام شده'})+
      uploadControl(item,'photos','تصاویر پروژه',image,true)+uploadControl(item,'videos','ویدئوهای پروژه',video,true)+
      uploadControl(item,'endorsement','رضایت‌نامه یا تأییدیه کارفرما',pdf);
  }
  let html = pair(item,'name','عنوان یا نام',200,true)+pair(item,'detail','توضیحات',3000);
  if (active === 'managers') html += pair(item,'role','سمت (مدیرعامل را در ردیف اول بگذارید)',150);
  if (active === 'certificates') html += pair(item,'role','صادرکننده',150);
  if (active === 'testimonials') return html;
  if (active === 'locations') {
    return html+`<div class="form-row"><label>عرض جغرافیایی<input name="lat" type="number" step="any" min="-90" max="90" value="${esc(item.lat)}" dir="ltr"></label>
      <label>طول جغرافیایی<input name="lon" type="number" step="any" min="-180" max="180" value="${esc(item.lon)}" dir="ltr"></label></div>`;
  }
  const types = active === 'documents' ? pdf : active === 'certificates' ? pdf+','+image : image;
  html += uploadControl(item,'asset',types===pdf?'فایل PDF':'تصویر یا مدرک',types);
  if (active === 'gallery') html += uploadControl(item,'video','ویدئو',video);
  return html;
}

function renderEditor() {
  if (active === 'profile') {
    editor.innerHTML = renderProfile();
    return;
  }
  const items = data[active];
  editor.innerHTML = `<p class="editor-hint">محتوای هر ردیف را به فارسی و انگلیسی وارد کنید. تغییرات با دکمه ذخیره در سایت نمایش داده می‌شوند.</p>`+
    items.map((item,index)=>`<fieldset class="editor-item" data-index="${index}"><legend>${esc(item.title||item.name||'ردیف تازه')}</legend>
      ${itemEditor(item)}<button type="button" class="remove-button" data-remove="${index}">حذف ردیف</button></fieldset>`).join('')+
    `<button type="button" class="secondary-button" id="add-item" ${items.length>=limits[active]?'disabled':''}>${active==='solar'?'افزودن عکس':'افزودن ردیف'} ＋</button>`;
}

function newItem() {
  if (active === 'solar') return {name:'',name_en:'',asset:''};
  if (active === 'services') return {title:'',description:'',icon:'build'};
  if (active === 'projects') return {id:crypto.randomUUID(),title:'',category:'',location:'',description:'',phase:'ongoing',photos:[],videos:[],endorsement:''};
  return {name:'',detail:'',asset:'',video:''};
}

async function showMessages() {
  editor.textContent = 'در حال دریافت پیام‌ها…';
  try {
    const messages = await api('/api/admin/messages');
    if (active !== 'messages') return;
    editor.innerHTML = messages.map(m=>`<article class="message-card ${m.seen?'':'unread'}"><h3>${esc(m.name)} · ${m.kind==='quote'?'استعلام قیمت':'درخواست همکاری'}</h3>
      <div class="message-meta">${esc(m.company)} · ${esc(m.service)} · <bdi>${esc(m.phone)}</bdi></div>
      <time>${new Intl.DateTimeFormat('fa-IR',{dateStyle:'medium',timeStyle:'short'}).format(new Date(m.created*1000))}</time>
      <p>${esc(m.message)}</p>${m.seen?'خوانده شده':`<button type="button" class="secondary-button" data-seen="${m.id}">علامت‌گذاری به عنوان خوانده شده</button>`}</article>`).join('')||'درخواستی ثبت نشده است.';
  } catch(error) { if(active==='messages') editor.textContent = error.message; }
}

const tabs = {profile:'اطلاعات و معرفی شرکت',...Object.fromEntries(Object.entries(collections).map(([key,val])=>[key,val[0]])),messages:'پیام‌ها و استعلام‌ها'};

function switchTab(key) {
  if (uploading || saving) return;
  active = key;
  $('#tabs').querySelectorAll('button').forEach(button=>button.classList.toggle('active',button.dataset.tab===key));
  $('#pane-title').textContent = tabs[key];
  $('#save').hidden = key==='messages';
  $('#state').textContent = changed ? 'تغییرات ذخیره‌نشده دارید.' : '';
  if (key==='messages') showMessages(); else renderEditor();
}

function markChanged() {
  changed = true;
  $('#state').textContent = 'تغییرات ذخیره‌نشده دارید.';
}

editor.addEventListener('input',event=>{
  const input = event.target;
  if (!input.name || active==='messages') return;
  const row = input.closest('[data-index]');
  const item = row ? data[active][Number(row.dataset.index)] : data;
  item[input.name] = input.type==='number' ? (input.value==='' ? null : input.valueAsNumber) : input.value;
  markChanged();
});

editor.addEventListener('click',async event=>{
  const button = event.target.closest('button');
  if (!button || uploading || saving) return;
  if (button.id==='add-item') {
    data[active].push(newItem());
  } else if ('remove' in button.dataset) {
    if (!confirm('این ردیف از فهرست حذف شود؟')) return;
    data[active].splice(Number(button.dataset.remove),1);
  } else if ('fileKey' in button.dataset) {
    const row = button.closest('[data-index]');
    const item = row ? data[active][Number(row.dataset.index)] : data;
    const key = button.dataset.fileKey;
    if (Array.isArray(item[key])) item[key].splice(Number(button.dataset.fileIndex),1);
    else item[key] = '';
  } else if ('seen' in button.dataset) {
    button.disabled = true;
    try {
      await api('/api/admin/messages/'+button.dataset.seen,'PATCH');
      if(active==='messages') showMessages();
    } catch(error) { $('#state').textContent=error.message; button.disabled=false; }
    return;
  } else return;
  markChanged();
  renderEditor();
});

editor.addEventListener('change',async event=>{
  const input = event.target;
  const key = input.dataset.upload;
  if (!key || !input.files.length || uploading || saving) return;
  const row = input.closest('[data-index]');
  const item = row ? data[active][Number(row.dataset.index)] : data;
  const files = [...input.files];
  const maximum = key==='photos'?15:5;
  if (input.multiple && (item[key]?.length??0)+files.length>maximum) {
    $('#state').textContent = 'تعداد فایل‌ها از حد مجاز بیشتر است.';
    input.value='';
    return;
  }
  uploading++;
  $('#save').disabled = true;
  $('#state').textContent = 'در حال بارگذاری فایل…';
  try {
    for (const file of files) {
      const {url} = await api('/api/admin/media','POST',file);
      if (input.multiple) (item[key]??=[]).push(url); else item[key]=url;
      changed = true;
    }
    markChanged();
  } catch(error) { $('#state').textContent=error.message; }
  finally { uploading--; $('#save').disabled=false; renderEditor(); }
});

$('#save').onclick = async ()=>{
  if (uploading || saving || !editor.reportValidity()) return;
  if (data.solar.some(photo=>!photo.asset || !photo.name.trim())) {
    switchTab('solar');
    $('#state').textContent='برای هر ردیف نوار خورشیدی یک عکس و عنوان فارسی وارد کنید.';
    return;
  }
  saving=true;
  $('#save').disabled=true;
  editor.inert=true;
  try {
    await api('/api/admin/content','PUT',data);
    changed=false;
    $('#state').textContent='محتوا ذخیره و منتشر شد.';
  } catch(error) { $('#state').textContent=error.message; }
  finally { saving=false; $('#save').disabled=false; editor.inert=false; }
};

async function start() {
  data = await api('/api/content');
  $('#login-panel').hidden = true;
  $('#dashboard').hidden = false;
  $('#tabs').innerHTML = Object.entries(tabs).map(([key,label])=>`<button type="button" data-tab="${key}">${label}</button>`).join('');
  $('#tabs').onclick = event => {if(event.target.dataset.tab) switchTab(event.target.dataset.tab);};
  switchTab('profile');
}

$('#login').onsubmit = async event=>{
  event.preventDefault();
  const button = event.target.querySelector('button');
  button.disabled=true;
  try {
    await api('/api/auth/login','POST',Object.fromEntries(new FormData(event.target)));
    event.target.reset();
    await start();
  } catch(error) { $('#login-status').textContent=error.message; }
  finally { button.disabled=false; }
};

$('#logout').onclick = async ()=>{
  if (uploading || saving || (changed && !confirm('تغییرات ذخیره‌نشده از بین بروند و خارج شوید؟'))) return;
  try {
    await api('/api/auth/logout','POST');
    changed=false;
    location.reload();
  } catch(error) { $('#state').textContent=error.message; }
};

window.addEventListener('beforeunload',event=>{
  if(changed || uploading){ event.preventDefault(); event.returnValue=''; }
});
api('/api/auth/me').then(start).catch(()=>{});

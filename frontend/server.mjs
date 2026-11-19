import http from 'node:http';
import {readFile} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {routes} from './public/routes.js';

const root = path.resolve(fileURLToPath(new URL('./public/', import.meta.url)));
const api = new URL(process.env.API_URL || 'http://127.0.0.1:8000');
const types = {
  '.html':'text/html; charset=utf-8',
  '.css':'text/css; charset=utf-8',
  '.js':'application/javascript; charset=utf-8',
  '.jpg':'image/jpeg',
  '.webp':'image/webp',
  '.png':'image/png',
  '.svg':'image/svg+xml',
  '.woff2':'font/woff2'
};

function proxyApi(req, res, url) {
  const headers = {...req.headers,'x-jonoobco-client':req.socket.remoteAddress};
  delete headers.connection;
  const upstream = http.request({
    hostname:api.hostname,
    port:api.port,
    path:url.pathname+url.search,
    method:req.method,
    headers
  }, response=>{
    response.on('error',err=>res.destroy(err));
    res.writeHead(response.statusCode,response.headers);
    response.pipe(res);
  });
  upstream.setTimeout(15000,()=>upstream.destroy());
  req.on('aborted',()=>upstream.destroy());
  res.on('close',()=>{if(!res.writableFinished) upstream.destroy();});
  upstream.on('error',()=>{
    if(res.headersSent) {
      res.destroy();
      return;
    }
    res.writeHead(502,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'});
    res.end(JSON.stringify({detail:'سرویس موقتاً در دسترس نیست'}));
  });
  req.pipe(upstream);
}

const server = http.createServer(async (req,res)=>{
  res.setHeader('X-Content-Type-Options','nosniff');
  res.setHeader('Referrer-Policy','strict-origin-when-cross-origin');
  res.setHeader('X-Frame-Options','DENY');
  res.setHeader('Content-Security-Policy',"default-src 'self'; img-src 'self' data:; style-src 'self'; script-src 'self'; font-src 'self'; frame-src https://www.openstreetmap.org; frame-ancestors 'none'; base-uri 'self'; form-action 'self'");
  let url;
  try {
    url = new URL(req.url,'http://localhost');
  } catch {
    res.writeHead(400).end();
    return;
  }
  if(url.pathname.startsWith('/api/')) {
    proxyApi(req,res,url);
    return;
  }
  if(!['GET','HEAD'].includes(req.method)) {
    res.writeHead(405,{Allow:'GET, HEAD'}).end();
    return;
  }
  try {
    let name = decodeURIComponent(url.pathname);
    if(name==='/' || Object.hasOwn(routes,name.slice(1).replace(/\/$/,''))) name='/index.html';
    if(name==='/admin'||name==='/admin/') name='/admin.html';
    const filename = path.resolve(root,'.'+name);
    if(!filename.startsWith(root+path.sep)) {
      res.writeHead(404).end('Not found');
      return;
    }
    const content = await readFile(filename);
    res.writeHead(200,{
      'Content-Type':types[path.extname(filename)]||'application/octet-stream',
      'Cache-Control':'no-cache'
    });
    res.end(req.method==='HEAD'?undefined:content);
  } catch {
    res.writeHead(404).end('Not found');
  }
});

const port = Number(process.env.PORT||3500);
server.listen(port,process.env.LISTEN_HOST||'0.0.0.0',()=>console.log('Jonoobco: http://localhost:'+port));

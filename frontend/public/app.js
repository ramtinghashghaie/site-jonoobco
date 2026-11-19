import {collections} from './schema.js';
import labels from './i18n.js';
import {routes} from './routes.js';

const $ = selector => document.querySelector(selector);
const en = new URLSearchParams(location.search).get('lang') === 'en';
const language = en ? 'en' : 'fa-IR';
const t = key => labels[key][Number(en)];
const loc = (item,key) => en ? item[key+'_en'] || item[key] : item[key];
const groupName = key => collections[key][Number(en)];
const esc = value => String(value ?? '').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
const safeAsset = value => /^\/api\/media\/[a-f0-9]{32}\.(png|jpg|webp|mp4|pdf)$/.test(value||'') ? value : '';
const projectHref = id => '/projects?'+new URLSearchParams({...en&&{lang:'en'},project:id});
const icon = {design:'⌑',build:'▥',supply:'⬡',maintain:'⚙'};
const resourceKeys = ['equipment','clients','certificates','documents','gallery'];
const activePath = location.pathname.replace(/\/$/,'') || '/';
const route = Object.hasOwn(routes,activePath.slice(1)) ? routes[activePath.slice(1)] : '';
const hrefFor = (id,lang=en) => {
  const routeName = Object.keys(routes).find(key=>routes[key]===id);
  const suffix = lang?'?lang=en':'';
  return routeName ? '/'+routeName+suffix : (id==='history'?'/about':'/')+suffix+'#'+id;
};
let content;
let searchable = [];

document.documentElement.lang = en ? 'en' : 'fa';
document.documentElement.dir = en ? 'ltr' : 'rtl';
document.querySelectorAll('[data-i]').forEach(el=>el.textContent=t(el.dataset.i));
document.querySelectorAll('[data-i-alt]').forEach(el=>el.alt=t(el.dataset.iAlt));
$('#home-link').href = en ? '/?lang=en' : '/';
function alternateLanguage() {
  const params = new URLSearchParams(location.search);
  if(en) params.delete('lang'); else params.set('lang','en');
  return activePath+(params.size?'?'+params:'')+location.hash;
}
$('#language').href = alternateLanguage();
$('#language').textContent = en ? 'فارسی' : 'EN';
$('#language').hreflang = $('#language').lang = en ? 'fa' : 'en';
$('#language').onclick = event=>{
  event.preventDefault();
  location.href=alternateLanguage();
};
$('#open-search').setAttribute('aria-label',t('search'));
$('.menu-toggle').setAttribute('aria-label',t('menu'));
$('#year').textContent = new Intl.DateTimeFormat(language,{year:'numeric'}).format(new Date());
$('#hero-description').textContent = t('loading');
$('#projects-grid').textContent = t('loading');

function configurePage() {
  document.querySelectorAll('header nav a').forEach(link=>{
    const id=link.hash.slice(1);
    link.href=hrefFor(id);
    if(id===route) link.setAttribute('aria-current','page');
  });
  $('.header-cta').href = route && route!=='contact' ? hrefFor('contact') : '#contact';
  $('.about-copy .text-link').href = hrefFor('leadership');
  const section = route && document.getElementById(route);
  if (!section) return;
  const parentSection = section.closest('#main>section');
  document.querySelectorAll('#main>section').forEach(block=>block.hidden=block!==parentSection);
  if (section!==parentSection) {
    let current=section;
    while(current!==parentSection) {
      [...current.parentElement.children].forEach(sibling=>{if(sibling!==current)sibling.hidden=true;});
      current=current.parentElement;
    }
    parentSection.classList.add('focused-page');
  }
  document.body.classList.add('inner-page');
}
configurePage();

function empty(message='empty') {
  return `<p class="section-empty">${t(message)}</p>`;
}

function description(text) {
  return text ? `<p class="copy-text">${esc(text)}</p>` : '';
}

function downloads(file,label=t('download')) {
  const url = safeAsset(file);
  return url ? `<a class="secondary-button download-link" download href="${url}">${label} <span aria-hidden="true">↓</span></a>` : '';
}

function picture(file,title) {
  const url = safeAsset(file);
  if (!url || !/\.(jpg|png|webp)$/.test(url)) return '';
  return `<button type="button" class="media-thumb" data-picture="${url}"><img src="${url}" loading="lazy" alt="${esc(title)}"></button>`;
}

function movie(file,title) {
  const url = safeAsset(file);
  return url && url.endsWith('.mp4') ?
    `<video controls playsinline preload="none" src="${url}" aria-label="${esc(title)}"></video>` : '';
}

function renderLocations(item,title) {
  if (item.lat == null || item.lon == null) return '';
  const {lat,lon} = item;
  const box = [lon-.016,lat-.009,lon+.016,lat+.009].join(',');
  const params = new URLSearchParams({bbox:box,layer:'mapnik',marker:lat+','+lon});
  const external = 'https://www.openstreetmap.org/?mlat='+lat+'&mlon='+lon+'#map=15/'+lat+'/'+lon;
  return `<iframe class="location-map" title="${esc(title)}" loading="lazy" src="https://www.openstreetmap.org/export/embed.html?${params}"></iframe><a class="text-link dark" target="_blank" rel="noopener" href="${external}">${t('map')}</a>`;
}

function renderCollection(key,target=key) {
  const items = content[key];
  const title = groupName(key);
  const cards = items.map(item=>{
    const name = loc(item,'name');
    const asset = safeAsset(item.asset);
    const media = key==='documents' || asset.endsWith('.pdf') ? '' : picture(asset,name);
    const file = asset.endsWith('.pdf') ? downloads(asset) : '';
    return `<article class="entry-card">${media}<h4>${esc(name)}</h4>
      ${loc(item,'role')?`<small>${esc(loc(item,'role'))}</small>`:''}${description(loc(item,'detail'))}
      ${movie(item.video,name)}${file}${key==='locations'?renderLocations(item,name):''}</article>`;
  }).join('');
  $('#'+target).innerHTML = `<div class="subsection-heading"><h3>${title}</h3></div>${cards?`<div class="entry-grid">${cards}</div>`:empty()}`;
}

function renderProjects() {
  const phase = $('#phase-filter').value;
  const category = $('#category-filter').value;
  const projects = content.projects.filter(project=>
    (!phase || project.phase===phase) && (!category || project.category===category));
  $('#projects-grid').innerHTML = projects.map(project=>{
    const title = loc(project,'title');
    const cover = safeAsset(project.photos[0]);
    const artwork = cover ? `<img src="${cover}" alt="${esc(title)}" loading="lazy">` :
      '<div class="project-placeholder" aria-hidden="true">▥</div>';
    return `<a href="${esc(projectHref(project.id))}" class="project-card" data-project="${esc(project.id)}">
      <div class="project-image">${artwork}<span class="project-status">${t(project.phase)}</span><span class="project-plus" aria-hidden="true">＋</span></div>
      <div class="project-copy"><small>${esc(loc(project,'category'))}</small><h3>${esc(title)}</h3><span>${esc(loc(project,'location'))}</span></div></a>`;
  }).join('') || empty(content.projects.length?'noProjects':'empty');
}

function showProject(id) {
  const project = content?.projects.find(item=>item.id===id);
  if (!project) return;
  const title = loc(project,'title');
  const details = [['employer','employer'],['site','location'],['scope','scope']].map(([label,key])=>{
    const value = loc(project,key);
    return value ? `<div><dt>${t(label)}</dt><dd>${esc(value)}</dd></div>` : '';
  }).join('');
  const media = project.photos.map(url=>picture(url,title)).join('')+project.videos.map(url=>movie(url,title)).join('');
  $('#project-detail').innerHTML = `<div class="dialog-copy"><div class="eyebrow">${esc(loc(project,'category'))}</div><h2 id="project-title">${esc(title)}</h2>
    <p>${t(project.phase)}</p>${description(loc(project,'description'))}<dl class="project-details">${details}</dl>
    ${media?`<div class="detail-media">${media}</div>`:''}${downloads(project.endorsement,t('endorsement'))}
    <a href="${route?hrefFor('contact'):'#contact'}" class="button" data-contact>${t('work')}</a></div>`;
  $('#project-dialog').showModal();
}

function renderContact() {
  $('#service-select').innerHTML = `<option value="">${t('choose')}</option>`+content.services.map(service=>
    `<option value="${esc(service.title)}">${esc(loc(service,'title'))}</option>`).join('');
  const selected = new URLSearchParams(location.search).get('service');
  if(content.services.some(item=>item.title===selected)) $('#service-select').value=selected;
  const phone = content.phone.replace(/[^+\d]/g,'');
  const email = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(content.email) ? content.email : '';
  const details = [['phone',content.phone,phone&&'tel:'+phone],['email',content.email,email&&'mailto:'+email],['address',loc(content,'address'),'']];
  $('#contact-details').innerHTML = details.filter(([,value])=>value).map(([key,value,url])=>
    `<div><small>${t(key)}</small>${url?`<a href="${esc(url)}"><bdi>${esc(value)}</bdi></a>`:`<b>${esc(value)}</b>`}</div>`).join('');
  $('#contact-actions').innerHTML = (phone ? `<a class="secondary-button download-link" href="tel:${phone}">${t('call')}</a>` : '')+
    (content.whatsapp?`<a class="secondary-button download-link" href="https://wa.me/${content.whatsapp.replace(/^\+/,'')}" target="_blank" rel="noopener">${t('whatsapp')}</a>`:'');
  renderCollection('locations');
}

function buildSearch() {
  searchable = [['about','about','about'],['history','history','history'],['hse','hse','hse'],['quality','quality','quality'],['contact','contact','address']].map(([key,label,field])=>({
    target:key,title:t(label),words:loc(content,field)
  }));
  for (const key of Object.keys(collections)) {
    const group = key==='managers'?'leadership':key;
    searchable.push({target:group,title:groupName(key),words:''});
    content[key].forEach(item=>{
      const title = loc(item,item.title!==undefined?'title':'name');
      const words = ['description','category','location','employer','scope','detail','role'].flatMap(field=>[item[field],item[field+'_en']]).filter(Boolean).join(' ');
      searchable.push({target:group,title,words,id:key==='projects'?item.id:null});
    });
  }
}

const normalize = text => String(text??'').toLowerCase().replace(/[يى]/g,'ی').replace(/ك/g,'ک').replace(/[\u200c\s]+/g,' ').trim();
$('#search-input').oninput = event=>{
  const query = normalize(event.target.value);
  if (!query) {
    $('#search-results').replaceChildren();
    return;
  }
  const terms = query.split(' ');
  const hits = searchable.filter(hit=>{
    const words=normalize(hit.title+' '+hit.words);
    return terms.every(term=>words.includes(term));
  }).slice(0,20);
  $('#search-results').innerHTML = hits.map(hit=>hit.id ?
    `<button type="button" class="search-result" data-project="${esc(hit.id)}">${esc(hit.title)}</button>` :
    `<a class="search-result" href="${hrefFor(hit.target)}">${esc(hit.title)}</a>`).join('') || empty('noResults');
};

function render() {
  const company = loc(content,'company');
  const routeKey = route==='leadership'?'managers':route;
  const title = collections[routeKey] ? groupName(routeKey) : labels[routeKey] ? t(routeKey) : t('heroKicker');
  document.title = (route?title+' | ':'')+company+(route?'':' | '+title);
  $('meta[name="description"]').content = loc(content,'description');
  document.querySelectorAll('[data-company]').forEach(el=>el.textContent=company);
  const logo = safeAsset(content.logo);
  if (logo) document.querySelectorAll('.brand-mark').forEach(el=>{
    el.classList.add('custom-logo');
    el.innerHTML = `<img src="${logo}" alt="">`;
  });
  $('#hero-description').textContent = loc(content,'description');
  $('#hero-tagline').textContent = loc(content,'tagline');
  $('#footer-tagline').textContent = loc(content,'tagline');
  $('#about-text').textContent = loc(content,'about');
  for (const field of ['history','hse','quality']) $('#'+field+'-text').textContent = loc(content,field)||t('empty');
  $('#services-grid').innerHTML = content.services.map(service=>
    `<article class="service-card"><div class="service-icon" aria-hidden="true">${icon[service.icon]}</div>
    <h3>${esc(loc(service,'title'))}</h3><p>${esc(loc(service,'description'))}</p>
    <a href="${route?'/contact?'+new URLSearchParams({...en&&{lang:'en'},service:service.title}):'#contact'}" data-service="${esc(service.title)}">${t('work')} <span aria-hidden="true">＋</span></a></article>`).join('') || empty();
  renderCollection('managers','leadership');
  renderCollection('industries');
  resourceKeys.forEach(key=>renderCollection(key));
  $('#resource-links').innerHTML = resourceKeys.map(key=>`<a href="${hrefFor(key)}">${groupName(key)}</a>`).join('');
  const categories = new Map(content.projects.map(project=>[project.category,loc(project,'category')]));
  $('#category-filter').innerHTML = `<option value="">${t('allIndustries')}</option>`+[...categories].map(([value,label])=>
    `<option value="${esc(value)}">${esc(label)}</option>`).join('');
  renderProjects();
  renderContact();
  buildSearch();
  if (location.hash) document.getElementById(location.hash.slice(1))?.scrollIntoView();
}

async function load() {
  try {
    const response = await fetch('/api/content');
    if(!response.ok) throw Error('Content unavailable');
    content = await response.json();
    render();
    const project = new URLSearchParams(location.search).get('project');
    if(project && route==='projects') showProject(project);
    $('#load-error').hidden = true;
  } catch(error) {
    console.error(error);
    $('#load-error').hidden = false;
  }
}

$('#contact-form').onsubmit = async event=>{
  event.preventDefault();
  const form = event.target;
  const button = form.querySelector('button');
  const status = $('#contact-status');
  const payload = Object.fromEntries(new FormData(form));
  payload.phone = payload.phone.replace(/[۰-۹]/g,c=>String(c.charCodeAt(0)-1776)).replace(/[٠-٩]/g,c=>String(c.charCodeAt(0)-1632));
  payload.name = payload.name.trim();
  payload.message = payload.message.trim();
  button.disabled = true;
  status.textContent = t('sending');
  try {
    const response = await fetch('/api/contact',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)});
    if (!response.ok) {
      status.textContent = t(response.status===422?'invalid':response.status===429?'limit':'error');
      return;
    }
    status.textContent = t('sent');
    form.reset();
  } catch { status.textContent = t('error'); }
  finally { button.disabled = false; }
};

document.querySelectorAll('.filters select').forEach(select=>select.onchange=()=>{ if(content) renderProjects(); });
$('.menu-toggle').onclick = ()=>{
  const open = $('#navigation').classList.toggle('open');
  $('.menu-toggle').setAttribute('aria-expanded',open);
};
$('#navigation').onclick = event=>{
  if(event.target.closest('a')) {
    $('#navigation').classList.remove('open');
    $('.menu-toggle').setAttribute('aria-expanded','false');
  }
};
$('#open-search').onclick=()=>{
  $('#search-dialog').showModal();
  $('#search-input').focus();
};
document.querySelectorAll('dialog').forEach(dialog=>{
  const close = dialog.querySelector('.dialog-close');
  close.setAttribute('aria-label',t('close'));
  close.onclick = ()=>dialog.close();
  dialog.onclick = event=>{if(event.target===dialog) dialog.close();};
  dialog.addEventListener('close',()=>dialog.querySelectorAll('video').forEach(video=>video.pause()));
});
document.addEventListener('click',event=>{
  const project = event.target.closest('[data-project]');
  const pictureButton = event.target.closest('[data-picture]');
  const service = event.target.closest('[data-service]');
  if(project) {
    if(event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    if($('#search-dialog').open) $('#search-dialog').close();
    showProject(project.dataset.project);
  }
  if(pictureButton) {
    $('#full-image').src = pictureButton.dataset.picture;
    $('#full-image').alt = pictureButton.querySelector('img').alt;
    $('#image-dialog').showModal();
  }
  if(service) $('#service-select').value = service.dataset.service;
  if(event.target.closest('#search-results a')) $('#search-dialog').close();
  if(event.target.closest('[data-contact]')) $('#project-dialog').close();
});
$('#retry').onclick=load;
load();

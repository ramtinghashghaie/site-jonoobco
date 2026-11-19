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
const asciiDigits = value => value.replace(/[۰-۹]/g,c=>String(c.charCodeAt(0)-1776)).replace(/[٠-٩]/g,c=>String(c.charCodeAt(0)-1632));
const safeAsset = value => /^\/api\/media\/[a-f0-9]{32}\.(png|jpg|webp|mp4|pdf)$/.test(value||'') ? value : '';
const portfolioPhoto = value => /^\/images\/company-portfolio\/[a-z0-9-]+\.webp$/.test(value||'') ? value : '';
const projectHref = id => '/projects?'+new URLSearchParams({...en&&{lang:'en'},project:id});
const icon = {design:'⌑',build:'▥',supply:'⬡',maintain:'⚙'};
const resourceKeys = ['equipment','clients','certificates','testimonials','documents','gallery'];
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
function languageHref(target) {
  const params = new URLSearchParams(location.search);
  if(target === 'en') params.set('lang','en'); else params.delete('lang');
  return activePath+(params.size?'?'+params:'')+location.hash;
}
const languageSwitch = $('.language-switch');
languageSwitch.setAttribute('aria-label',en ? 'Site language' : 'زبان سایت');
const languageLinks = languageSwitch.querySelectorAll('a');
languageLinks.forEach(link=>{
  if(link.hreflang === document.documentElement.lang) link.setAttribute('aria-current','true');
  else link.removeAttribute('aria-current');
});
function updateLanguageLinks() {
  languageLinks.forEach(link=>link.href=languageHref(link.hreflang));
}
updateLanguageLinks();
window.addEventListener('hashchange',updateLanguageLinks);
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

const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
let nextEntranceAt = 0;
const scrollEntrance = 'IntersectionObserver' in window && new IntersectionObserver((entries,observer)=>{
  const now = performance.now();
  for (const {target,isIntersecting} of entries) {
    if (!isIntersecting) continue;
    observer.unobserve(target);
    if (reducedMotion.matches || !target.isConnected) continue;
    const delay = Math.max(0,nextEntranceAt-now);
    nextEntranceAt = now+delay+75;
    target.animate(
      [{opacity:0,translate:'0 16px'},{opacity:1,translate:'0 0'}],
      {duration:420,delay,easing:'ease-out',fill:'backwards'}
    );
  }
},{threshold:.12});

function observeScrollEntrance(root,selector) {
  if (!scrollEntrance || reducedMotion.matches) return;
  root.querySelectorAll(selector).forEach(element=>scrollEntrance.observe(element));
}
observeScrollEntrance(document,'.capabilities-strip i, .standards-grid article > span, .solar-facts > div');

const serviceRow = $('#services-grid');
const serviceArrows = [...document.querySelectorAll('.service-arrow')];
const rtlServices = document.documentElement.dir === 'rtl';
function updateServiceArrows() {
  const viewport = serviceRow.getBoundingClientRect();
  const first = serviceRow.firstElementChild?.getBoundingClientRect();
  const last = serviceRow.lastElementChild?.getBoundingClientRect();
  const overflow = serviceRow.scrollWidth > serviceRow.clientWidth + 2;
  for (const arrow of serviceArrows) arrow.hidden = !overflow;
  if (!overflow || !first || !last) return;
  serviceArrows[0].disabled = rtlServices ? first.right <= viewport.right + 2 : first.left >= viewport.left - 2;
  serviceArrows[1].disabled = rtlServices ? last.left >= viewport.left - 2 : last.right <= viewport.right + 2;
}
serviceArrows.forEach((arrow,index)=>{
  arrow.setAttribute('aria-label',t(index ? 'nextService' : 'previousService'));
  arrow.onclick = ()=>{
    const step = serviceRow.firstElementChild?.getBoundingClientRect().width ?? 0;
    const direction = (index ? 1 : -1) * (rtlServices ? -1 : 1);
    const behavior = matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth';
    serviceRow.scrollBy({left:step*direction,behavior});
  };
});
serviceRow.addEventListener('scroll',updateServiceArrows,{passive:true});
new ResizeObserver(updateServiceArrows).observe(serviceRow);

function renderSolarPhotos() {
  const photos = (content.solar ?? []).flatMap(photo=>{
    const asset = safeAsset(photo.asset) || (/^\/images\/solar-iran-[a-z0-9-]+\.webp$/.test(photo.asset) ? photo.asset : '');
    if (!asset) return [];
    return [`<figure><img src="${asset}" loading="lazy" alt=""><figcaption>${esc(loc(photo,'name'))}</figcaption></figure>`];
  });
  $('#solar-gallery').hidden = $('.solar-gallery-heading').hidden = !photos.length;
  const track = $('.solar-track');
  if (!photos.length) {
    track.replaceChildren();
    return;
  }
  const slides = document.createElement('div');
  slides.className = 'solar-slides';
  slides.innerHTML = photos.join('');
  const originals = [...slides.children];
  // Each half of the loop must span the viewport even with only one photo.
  while (slides.children.length<4) {
    for (const original of originals) {
      const repeat = original.cloneNode(true);
      repeat.setAttribute('aria-hidden','true');
      slides.append(repeat);
    }
  }
  const copy = slides.cloneNode(true);
  copy.setAttribute('aria-hidden','true');
  track.replaceChildren(slides,copy);
}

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

function picture(file,title,bundled=false) {
  const url = safeAsset(file) || (bundled ? portfolioPhoto(file) : '');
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

function entryCard(item,key) {
  const name = loc(item,'name');
  const asset = safeAsset(item.asset);
  const media = key==='documents' || asset.endsWith('.pdf') ? '' : picture(item.asset,name,key==='gallery');
  const file = asset.endsWith('.pdf') ? downloads(asset) : '';
  return `<article class="entry-card">${media}<h4>${esc(name)}</h4>
    ${loc(item,'role')?`<small>${esc(loc(item,'role'))}</small>`:''}${description(loc(item,'detail'))}
    ${movie(item.video,name)}${file}${key==='locations'?renderLocations(item,name):''}</article>`;
}

function renderCollection(key) {
  const cards = content[key].map(item=>entryCard(item,key)).join('');
  $('#'+key).innerHTML = `<div class="subsection-heading"><h3>${groupName(key)}</h3></div>${cards?`<div class="entry-grid">${cards}</div>`:empty()}`;
}

function renderLeadership(company) {
  const management = [];
  const chairs = [];
  const members = [];
  for (const person of content.managers) {
    const fa = normalize(person.role);
    const en = normalize(person.role_en);
    if (/^(?:رئیس|رییس) هی[ئاأ]ت ?مدیره/.test(fa) || /^(?:board chair|chair(?:man|woman|person)? of (?:the )?board)\b/.test(en)) {
      chairs.push(person);
    } else if (/هی[ئاأ]ت ?مدیره/.test(fa) || /\bboard\b/.test(en)) {
      members.push(person);
    } else {
      management.push(person);
    }
  }

  const cards = people=>people.map(person=>entryCard(person,'managers')).join('');
  const branch = (label,body)=>`<section class="org-branch" aria-label="${t(label)}">
    <p class="org-branch-label">${t(label)}</p>${body}</section>`;
  const branches = [
    management.length ? branch('executiveManagement',`<div class="org-leads">${cards(management)}</div>`) : '',
    chairs.length || members.length ? branch('boardOfDirectors',
      `${chairs.length?`<div class="org-leads">${cards(chairs)}</div>`:''}
       ${members.length?`<div class="org-members">${cards(members)}</div>`:''}`) : ''
  ].join('');
  const leadership = $('#leadership');
  leadership.innerHTML = `<div class="subsection-heading"><h3>${groupName('managers')}</h3></div>${branches?
    `<div class="org-chart"><p class="org-root">${esc(company)}</p><div class="org-branches">${branches}</div></div>`:empty()}`;
  observeScrollEntrance(leadership,'.org-branch .entry-card');
}

function renderProjects() {
  $('#portfolio-note').hidden = !content.projects.some(project=>project.id.startsWith('resume-'));
  const phase = $('#phase-filter').value;
  const category = $('#category-filter').value;
  const projects = content.projects.filter(project=>
    (!phase || project.phase===phase) && (!category || project.category===category));
  const grid = $('#projects-grid');
  if (scrollEntrance) grid.querySelectorAll('.project-card').forEach(card=>scrollEntrance.unobserve(card));
  grid.innerHTML = projects.map(project=>{
    const title = loc(project,'title');
    const cover = safeAsset(project.photos[0]);
    const examples = {
      'آب و فاضلاب':['03','01','02'],
      'نفت و گاز':['10','11','07'],
      'آبیاری و زهکشی':['05','04','06'],
      'سازه‌های آبی':['09','08','12']
    }[project.category];
    const sample = !cover && /^resume-\d+$/.test(project.id) && examples
      ? '/images/company-portfolio/p09-'+examples[Number(project.id.slice(7)) % examples.length]+'.webp' : '';
    const artwork = cover || sample ? `<img src="${cover || sample}" alt="${esc(sample?t('sampleProjectPhoto'):title)}" loading="lazy">` :
      '<div class="project-placeholder" aria-hidden="true">▥</div>';
    return `<a href="${esc(projectHref(project.id))}" class="project-card" data-project="${esc(project.id)}">
      <div class="project-image">${artwork}<span class="project-status">${t(project.phase)}</span><span class="project-plus" aria-hidden="true">＋</span></div>
      <div class="project-copy"><small>${esc(loc(project,'category'))}</small><h3>${esc(title)}</h3><span>${esc(loc(project,'location'))}</span></div></a>`;
  }).join('') || empty(content.projects.length?'noProjects':'empty');
  observeScrollEntrance(grid,'.project-card');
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
  const phones = content.phone.split(/[,،;؛\n]+/).map(value=>value.trim()).filter(Boolean).map(value=>({
    value, number:asciiDigits(value).replace(/[^+\d]/g,'')
  }));
  const email = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(content.email) ? content.email : '';
  const details = [...phones.map(({value,number})=>['phone',value,number&&'tel:'+number]),
    ['email',content.email,email&&'mailto:'+email],['address',loc(content,'address'),''],['postalCode',content.postal_code,'']];
  $('#contact-details').innerHTML = details.filter(([,value])=>value).map(([key,value,url])=>
    `<div><small>${t(key)}</small>${url?`<a href="${esc(url)}"><bdi>${esc(value)}</bdi></a>`:`<b>${esc(value)}</b>`}</div>`).join('');
  const primaryPhone = phones[0]?.number;
  $('#contact-actions').innerHTML = (primaryPhone ? `<a class="secondary-button download-link" href="tel:${esc(primaryPhone)}">${t('call')}</a>` : '')+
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
  const logo = content.logo === '/images/company-logo.svg' ? content.logo : safeAsset(content.logo);
  if (logo) document.querySelectorAll('.brand-mark').forEach(el=>{
    el.classList.add('custom-logo');
    el.innerHTML = `<img src="${logo}" alt="">`;
  });
  $('#hero-description').textContent = loc(content,'description');
  $('#hero-tagline').textContent = loc(content,'tagline');
  $('#footer-tagline').textContent = loc(content,'tagline');
  const identifiers = $('#company-identifiers');
  const companyIds = [['registrationNumber',content.registration_number],['nationalId',content.national_id]];
  identifiers.innerHTML = companyIds.filter(([,value])=>value).map(([label,value])=>{
    const digits = en ? value : value.replace(/[0-9]/g,digit=>'۰۱۲۳۴۵۶۷۸۹'[Number(digit)]);
    return `<li>${t(label)} <bdi>${esc(digits)}</bdi></li>`;
  }).join('');
  identifiers.hidden = !identifiers.children.length;
  $('#about-text').textContent = loc(content,'about');
  for (const field of ['history','hse','quality']) $('#'+field+'-text').textContent = loc(content,field)||t('empty');
  $('#services-grid').innerHTML = content.services.map(service=>
    `<article class="service-card" data-icon="${esc(service.icon)}"><div class="service-visual" aria-hidden="true"><span class="service-icon">${icon[service.icon]}</span></div>
    <h3>${esc(loc(service,'title'))}</h3><p>${esc(loc(service,'description'))}</p>
    <a href="${route?'/contact?'+new URLSearchParams({...en&&{lang:'en'},service:service.title}):'#contact'}" data-service="${esc(service.title)}">${t('work')} <span aria-hidden="true">＋</span></a></article>`).join('') || empty();
  updateServiceArrows();
  renderLeadership(company);
  renderCollection('industries');
  observeScrollEntrance($('#services'),'.service-icon, #industries .entry-card');
  resourceKeys.forEach(key=>renderCollection(key));
  $('#resource-links').innerHTML = resourceKeys.map(key=>`<a href="${hrefFor(key)}">${groupName(key)}</a>`).join('');
  const categories = new Map(content.projects.map(project=>[project.category,loc(project,'category')]));
  $('#category-filter').innerHTML = `<option value="">${t('allIndustries')}</option>`+[...categories].map(([value,label])=>
    `<option value="${esc(value)}">${esc(label)}</option>`).join('');
  renderProjects();
  renderSolarPhotos();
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
  payload.phone = asciiDigits(payload.phone);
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

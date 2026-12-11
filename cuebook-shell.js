(() => {
  'use strict';
  const mount = document.currentScript;
  const file = location.pathname.split('/').pop() || 'index.html';
  const main = file === 'index.html';
  const version = new URL(mount.src).search;
  const home = main ? '' : 'index.html' + version;
  const sections = [
    ['Diary', [['Home','#home'], ['Diary','#diary'], ['Shows','#shows'], ['People','#people'], ['Roles','#roles'], ['Companions','#companions']]],
    ['Explore', [['Stats','#stats'], ['Money','money.html'], ['Recaps','#recap'], ['Broadway','#broadway'], ['Venues','#venues'], ['Musicians','#musicians'], ['Entities','#entities']]],
    ['Tools', [['Cast Book','castbook.html'], ['Compare visits','#compare'], ['Random performance','#random'], ['Souvenir Program','souvenir.html'], ['Logo Manager','logo-manager.html'], ['Corrections','#corrections'], ['Data Health','qa.html'], ['Offline','#offline']]]
  ];
  function destination(route) { return route.startsWith('#') ? home + route : route + version; }
  const shortcuts = sections.flatMap(([,items])=>items)
    .filter(([,route])=>['#home','#diary','#shows','#people','#stats'].includes(route));
  const header = document.createElement('header');
  header.className = 'cueMast';
  header.innerHTML = `<a class="cueSkip" href="#cue-content">Skip to content</a><div class="cueMastInner">
    <a class="cueMastBrand" href="${destination('#home')}" aria-label="Cuebook home"><img src="cuebook-logo.png" alt="" width="34" height="34"><b>Cuebook</b></a>
    ${main ? `<nav class="cueHomeLinks" aria-label="Shortcuts">
      ${shortcuts.map(([label,route]) =>
        `<a href="${route}"${route==='#home'?' aria-current="page"':''}>${label}</a>`).join('')}
    </nav>` : ''}
    <form id="globalSearch" role="search"><input id="topQ" type="search" aria-label="Search Cuebook" placeholder="Search Cuebook…" autocomplete="off"><button aria-label="Search" type="submit"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 5 5"/></svg></button><div id="searchSuggest" class="searchSuggest" hidden></div></form>
    <button type="button" class="cueMenuOpener" aria-controls="cueMenu" aria-expanded="false" aria-haspopup="dialog"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 6h18M3 12h18M3 18h18"/></svg><span>Menu</span></button>
  </div>`;
  const dialog = document.createElement('dialog');
  dialog.id = 'cueMenu';
  dialog.setAttribute('aria-labelledby','cueMenuTitle');
  dialog.innerHTML = `<div class="cueMenuHeading"><h2 id="cueMenuTitle">Menu</h2><button type="button" autofocus aria-label="Close menu">×</button></div>
    <nav aria-label="Cuebook pages"><div class="cueContext"></div>${sections.map(([title,items]) => `<section><h3>${title}</h3><div>${items.map(([label,route]) => `<a data-destination="${route}" href="${destination(route)}">${label}</a>`).join('')}</div></section>`).join('')}</nav>`;
  mount.before(header,dialog);
  document.documentElement.classList.add('cueFrame');
  const openButton = header.querySelector('.cueMenuOpener');
  // Keep a single menu and move its trigger into reach on narrow screens.
  const phone=matchMedia('(max-width:959px)');
  const dock=document.createElement('nav');
  dock.id='cueDock';
  dock.setAttribute('aria-label','Quick links');
  const icons={
    Home:'M3 10 12 3l9 7v10H15v-6H9v6H3Z',
    Diary:'M5 3h15v18H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2Zm3 0v18m4-13h5m-5 4h4',
    Shows:'M2 6h20v4a2 2 0 0 0 0 4v4H2v-4a2 2 0 0 0 0-4ZM15 6v12',
    People:'M14 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0ZM3 21v-2a7 6 0 0 1 14 0v2m0-17a4 4 0 0 1 0 7m2 3q3 1 3 6'
  };
  dock.innerHTML=shortcuts.filter(([name])=>icons[name]).map(([name,route])=>
    `<a href="${destination(route)}" data-destination="${route}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${icons[name]}"/></svg>${name}</a>`
  ).join('');
  const mast=header.querySelector('.cueMastInner'), field=header.querySelector('#topQ');
  const form=field.form;
  const dismiss=document.createElement('button');
  dismiss.className='cueDismiss';
  dismiss.type='button';
  dismiss.setAttribute('aria-label','Close search');
  dismiss.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>';
  mast.append(dismiss);
  dialog.after(dock);
  document.documentElement.dataset.cuePage=main?'diary':file.split('.')[0];
  function fitNavigation(){
    if(phone.matches)dock.append(openButton);
    else mast.insertBefore(openButton,dismiss);
    field.placeholder=phone.matches?'Search':'Search Cuebook…';
    header.classList.remove('cueSearching');
  }
  fitNavigation();
  phone.addEventListener('change',fitNavigation);
  function endSearch(){
    if(!header.classList.contains('cueSearching'))return;
    header.classList.remove('cueSearching');
    const box=document.getElementById('searchSuggest');
    if(box)box.hidden=true;
    if(document.activeElement===field)field.blur();
  }
  field.addEventListener('focus',()=>{
    if(phone.matches)header.classList.add('cueSearching');
  });
  dismiss.addEventListener('click',()=>{field.value='';endSearch();});
  header.addEventListener('keydown',event=>{if(event.key==='Escape')endSearch();});
  document.addEventListener('pointerdown',event=>{
    if(!header.contains(event.target)&&!event.target.closest('#searchSuggest'))endSearch();
  });
  window.addEventListener('hashchange',endSearch);
  window.addEventListener('pagehide',endSearch);
  form.addEventListener('submit',endSearch);
  function markDock(active){
    let selected=false;
    for(const item of dock.querySelectorAll('a')){
      if(item.dataset.destination===active){item.setAttribute('aria-current','page');selected=true;}
      else item.removeAttribute('aria-current');
    }
    openButton.classList.toggle('cueMoreActive',!selected);
  }
  function markCurrent() {
    const page = location.hash.slice(1).split('?')[0].replace(/-\d+$/,'') || 'home';
    const parent = {show:'shows',person:'people',perf:'diary',edit:'diary',role:'roles',venue:'venues',entity:'entities',qa:'qa.html'};
    const active = main ? (page === 'qa' ? parent.qa : '#' + (parent[page] || page)) : file === 'companions.html' ? '#companions' : file;
    markDock(active);
    for (const link of header.querySelectorAll('.cueHomeLinks a')) {
      if(link.hash===active)link.setAttribute('aria-current','page');
      else link.removeAttribute('aria-current');
    }
    for (const link of dialog.querySelectorAll('a[data-destination]')) {
      if (link.dataset.destination === active) link.setAttribute('aria-current','page');
      else link.removeAttribute('aria-current');
    }
  }

  const context = dialog.querySelector('.cueContext');
  let jumpTarget = null;
  let movingToPage = false;
  function focusContent(element) {
    if (!element) return;
    if (!element.hasAttribute('tabindex')) element.tabIndex = -1;
    element.focus({preventScroll:true});
  }
  function mainHeading() {
    const body = document.querySelector('#app,main,[role="main"],#out');
    return body?.querySelector('h1,h2') || body;
  }
  header.querySelector('.cueSkip').addEventListener('click', event => {
    event.preventDefault();
    const heading = mainHeading();
    focusContent(heading);
    heading?.scrollIntoView({block:'start'});
  });
  function fillContext() {
    const template = document.querySelector('#app template[data-cue-menu]');
    context.replaceChildren();
    for (const [key,route] of [['compare','#compare'],['diary','#diary']]) {
      dialog.querySelector(`[data-destination="${route}"]`).href = template?.dataset[key] || destination(route);
    }
    if (!template) return;
    const content = template.content.cloneNode(true);
    for (const item of content.querySelectorAll('[data-cue-jump]')) {
      if (!document.getElementById(item.dataset.cueJump)) item.remove();
    }
    context.append(content);
  }
  openButton.addEventListener('click', () => {
    fillContext();
    dialog.scrollTop = 0;
    markCurrent();
    dialog.showModal();
    document.documentElement.classList.add('cueMenuOpen');
    openButton.setAttribute('aria-expanded','true');
  });
  dialog.querySelector('button').addEventListener('click', () => dialog.close());
  dialog.addEventListener('click', event => {
    const jump = event.target.closest('[data-cue-jump]');
    const link = event.target.closest('a');
    if (jump) {
      jumpTarget = document.getElementById(jump.dataset.cueJump);
      dialog.close();
    } else if (link && !event.ctrlKey && !event.metaKey && !event.shiftKey && !event.altKey) {
      movingToPage = true;
      dialog.close();
    }
    else if (event.target === dialog) {
      const r = dialog.getBoundingClientRect();
      if (event.clientX < r.left || event.clientX > r.right || event.clientY < r.top || event.clientY > r.bottom) dialog.close();
    }
  });
  dialog.addEventListener('close', () => {
    openButton.setAttribute('aria-expanded','false');
    document.documentElement.classList.remove('cueMenuOpen');
    if (jumpTarget) {
      const target = jumpTarget;
      jumpTarget = null;
      for (let el = target; el; el = el.parentElement) {
        if (el.tagName === 'DETAILS') el.open = true;
      }
      focusContent(target);
      target.scrollIntoView({block:'start'});
    } else if (movingToPage) {
      requestAnimationFrame(() => focusContent(mainHeading()));
    } else {
      openButton.focus({preventScroll:true});
    }
    movingToPage = false;
  });
  for (const event of ['pageshow','hashchange']) window.addEventListener(event, () => {
    if (dialog.open) dialog.close();
    markCurrent();
  });
  markCurrent();
  if (!main) header.querySelector('form').addEventListener('submit', event => {
    event.preventDefault();
    const q = header.querySelector('input').value.trim();
    location.href = destination('#search') + '?' + new URLSearchParams({q,lookup:'1'});
  });
})();

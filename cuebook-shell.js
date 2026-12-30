// A local privacy screen for the static site. The published data remains public.
(() => {
  'use strict';
  const marker = 'cuebook:diary:open:v1';
  const expected = 'd0b09a309a2797fa5896307dcae58a0f96ae32608cc41972c4dd1cacd2486bab';
  const root = document.documentElement;
  const curtain = document.createElement('style');
  curtain.textContent = 'html:not([data-cue-open]){overflow:hidden!important;background:#13172d!important}html:not([data-cue-open]) body>:not(#cueGate){visibility:hidden!important}html:not([data-cue-open]) body{background:#13172d!important}';
  document.head.append(curtain);
  let granted = false, unlockFirstView;
  window.cueUnlocked = new Promise(resolve => { unlockFirstView = resolve; });
  function remembered() {
    try { return sessionStorage.getItem(marker) === 'yes'; }
    catch { return granted; }
  }
  function grant() {
    granted = true;
    root.setAttribute('data-cue-open','');
    unlockFirstView();
  }

  const host = document.createElement('div');
  host.id = 'cueGate';
  const shadow = host.attachShadow({mode:'open'});
  shadow.innerHTML = `
    <style>
      :host {display:contents}
      * {box-sizing:border-box}
      dialog {width:100%;max-width:none;height:100%;height:100dvh;max-height:none;inset:0;margin:0;
        color:#fffaf1;background:#13172d;border:0;padding:0;overflow:auto;overscroll-behavior:contain;
        font:16px/1.35 -apple-system,BlinkMacSystemFont,"Segoe UI",Arial,sans-serif;text-align:center;
        -webkit-user-select:none;user-select:none;color-scheme:dark}
      dialog::backdrop {background:#13172d}
      .frame {min-height:100%;display:grid;place-items:center;
        padding:max(20px,env(safe-area-inset-top)) 18px max(20px,env(safe-area-inset-bottom))}
      .panel {width:min(100%,302px)}
      .brand {display:flex;align-items:center;justify-content:center;gap:9px;
        font-size:25px;letter-spacing:-1px;font-weight:700}
      .brand img {width:38px;height:38px;object-fit:contain}
      h1 {font:600 32px/1.2 var(--cb-sans,"Cuebook Sans",Arial,sans-serif);letter-spacing:-.9px;margin:clamp(20px,4.8vh,44px) 0 22px;
        color:#ffedce;outline:none}
      .dots {display:flex;justify-content:center;gap:18px}
      i {display:block;width:14px;height:14px;border-radius:100%;border:1.5px solid #b5b8cb}
      .filled {background:#ffcd83;border-color:#ffcd83}
      .message {font-size:14px;color:#ffb8af;margin:10px 0 12px;height:20px}
      .keys {display:grid;grid-template-columns:repeat(3,1fr);gap:12px}
      button {color:inherit;font:500 26px/1 system-ui,sans-serif;font-variant-numeric:tabular-nums;
        background:#262c47;min-width:0;height:clamp(52px,8.2vh,68px);border-radius:18px;
        border:1px solid #40465e;display:grid;place-items:center;cursor:pointer;
        touch-action:manipulation;-webkit-tap-highlight-color:transparent}
      .edit {background:none;border-color:transparent;font-size:15px;color:#f4dfc1}
      button:focus-visible {outline:3px solid #ffcd83;outline-offset:2px}
      @media(hover:hover) {button:hover {background:#343b5a}}
      button:active {background:#ffe6c1;color:#171932;transform:scale(.96)}
      @media(max-height:550px) {
        .frame {padding-block:12px}
        .brand {font-size:20px}
        .brand img {width:30px;height:30px}
        h1 {margin:12px 0;font-size:26px}
        .message {margin:3px 0}
        .keys {gap:6px}
        button {height:48px;border-radius:12px}
      }
      @media(max-height:430px) and (min-width:520px) {
        .panel {width:min(100%,600px);display:grid;grid-template-columns:1fr 1fr;align-items:center}
      }
    </style>
    <dialog aria-labelledby="pinTitle" aria-describedby="progress">
      <div class="frame"><div class="panel">
        <div>
          <div class="brand"><img src="cuebook-logo.png" alt="">Cuebook</div>
          <h1 id="pinTitle" tabindex="-1" autofocus>Enter your PIN</h1>
          <div class="dots" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></div>
          <div id="progress" role="status" aria-label="0 of 5 digits entered" class="message"></div>
        </div>
        <div class="keys" role="group" aria-label="PIN keypad">
          ${[1,2,3,4,5,6,7,8,9].map(n=>'<button type="button">'+n+'</button>').join('')}
          <button class="edit" type="button" data-key="clear">Clear</button>
          <button type="button">0</button>
          <button class="edit" type="button" aria-label="Delete last digit" data-key="back">
            <svg width="26" height="22" viewBox="0 0 26 22" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path d="M9 3h14a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1H9l-7-8Z M12 8l6 6m0-6-6 6"/></svg>
          </button>
        </div>
      </div></div>
    </dialog>`;
  document.body.append(host);
  const dialog = shadow.querySelector('dialog'), status = shadow.querySelector('#progress');
  const dots = [...shadow.querySelectorAll('i')];
  let digits = '', checking = false;
  function display(error = '') {
    dots.forEach((dot,i) => dot.classList.toggle('filled',i<digits.length));
    status.textContent = error;
    status.setAttribute('aria-label',error || digits.length+' of 5 digits entered');
  }
  function lock() {
    try { sessionStorage.removeItem(marker); } catch {}
    granted = false;
    root.removeAttribute('data-cue-open');
    digits = '';
    display();
    if (!dialog.open) dialog.showModal();
  }
  async function press(key) {
    if (!dialog.open || checking) return;
    if (key==='back') digits=digits.slice(0,-1);
    else if (key==='clear') digits='';
    else if (/^[0-9]$/.test(key)) digits+=key;
    else return;
    display();
    if (digits.length<5) return;
    checking=true;
    const input = new TextEncoder().encode('cuebook/diary/'+digits);
    digits='';
    try {
      const digest = await crypto.subtle.digest('SHA-256',input);
      const hex = Array.from(new Uint8Array(digest),n=>n.toString(16).padStart(2,'0')).join('');
      if (hex!==expected) { display('Incorrect PIN. Try again.'); return; }
      try { sessionStorage.setItem(marker,'yes'); } catch {}
      grant();
      dialog.close();
      display();
    } catch { display('Open Cuebook over HTTPS to unlock.'); }
    finally { checking=false; }
  }
  dialog.addEventListener('cancel',e=>e.preventDefault());
  dialog.addEventListener('click',e=>{
    const b=e.target.closest('button');
    if (b) press(b.dataset.key || b.textContent);
  });
  window.addEventListener('keydown',e=>{
    if (!dialog.open || e.altKey || e.metaKey || e.ctrlKey) return;
    const key=({Backspace:'back',Delete:'clear',Escape:'clear'})[e.key] || e.key;
    if (!/^(?:back|clear|[0-9])$/.test(key)) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    if (!e.repeat) press(key);
  },true);
  if (remembered()) grant(); else lock();
  window.addEventListener('pageshow',e=>{
    if (e.persisted && !remembered()) lock();
  });
  document.addEventListener('DOMContentLoaded',()=>{
    const menu=document.querySelector('#cueMenu');
    const tools=menu?.querySelector('nav section:last-child > div');
    if (!tools) return;
    const button=document.createElement('button');
    button.type='button';
    button.textContent='Lock Cuebook';
    button.addEventListener('click',()=>{menu.close();lock();});
    tools.append(button);
  });
})();

(() => {
  'use strict';
  const mount = document.currentScript;
  const file = location.pathname.split('/').pop() || 'index.html';
  const main = file === 'index.html';
  const version = new URL(mount.src).search;
  const home = main ? '' : 'index.html' + version;
  const sections = [
    ['Diary', [['Home','#home'], ['Diary','#diary'], ['Shows','#shows'], ['People','#people'], ['Roles','#roles'], ['Companions','#companions']]],
    ['Explore', [['Stats','#stats'], ['Awards','#awards'], ['Money','money.html'], ['Recaps','#recap'], ['Broadway','#broadway'], ['Venues','#venues'], ['Musicians','#musicians'], ['Entities','#entities']]],
    ['Tools', [['Cast Book','castbook.html'], ['Compare visits','#compare'], ['Random performance','#random'], ['Souvenir Program','souvenir.html'], ['Logo Manager','logo-manager.html'], ['Corrections','#corrections'], ['Data Health','qa.html'], ['Offline','#offline']]]
  ];
  function destination(route) { return route.startsWith('#') ? home + route : route + version; }
  const shortcuts = sections.flatMap(([,items])=>items)
    .filter(([,route])=>['#home','#diary','#shows','#people','#stats'].includes(route));
  const header = document.createElement('header');
  header.className = 'cueMast';
  header.innerHTML = `<a class="cueSkip" href="#cue-content">Skip to content</a><div class="cueMastInner">
    <a class="cueMastBrand" href="${destination('#home')}" aria-label="Cuebook home"><img src="cuebook-logo.png" alt="" width="34" height="34"><b>Cuebook</b></a>
    <nav class="cueHomeLinks" aria-label="Shortcuts">
      ${shortcuts.map(([label,route]) =>
        `<a href="${destination(route)}">${label}</a>`).join('')}
    </nav>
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

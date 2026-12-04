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
  const header = document.createElement('header');
  header.className = 'cueMast';
  header.innerHTML = `<div class="cueMastInner">
    <a class="cueMastBrand" href="${destination('#home')}" aria-label="Cuebook home"><img src="cuebook-logo.png" alt="" width="34" height="34"><b>Cuebook</b></a>
    <form id="globalSearch" role="search"><input id="topQ" type="search" aria-label="Search Cuebook" placeholder="Search Cuebook…" autocomplete="off"><button aria-label="Search" type="submit"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 5 5"/></svg></button><div id="searchSuggest" class="searchSuggest" hidden></div></form>
    <button type="button" class="cueMenuOpener" aria-controls="cueMenu" aria-expanded="false" aria-haspopup="dialog"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 6h18M3 12h18M3 18h18"/></svg><span>Menu</span></button>
  </div>`;
  const dialog = document.createElement('dialog');
  dialog.id = 'cueMenu';
  dialog.setAttribute('aria-labelledby','cueMenuTitle');
  dialog.innerHTML = `<div class="cueMenuHeading"><h2 id="cueMenuTitle">Menu</h2><button type="button" autofocus aria-label="Close menu">×</button></div>
    <nav aria-label="Cuebook pages">${sections.map(([title,items]) => `<section><h3>${title}</h3><div>${items.map(([label,route]) => `<a data-destination="${route}" href="${destination(route)}">${label}</a>`).join('')}</div></section>`).join('')}</nav>`;
  mount.before(header,dialog);
  document.documentElement.classList.add('cueFrame');
  const openButton = header.querySelector('.cueMenuOpener');
  function markCurrent() {
    const page = location.hash.slice(1).split('?')[0].replace(/-\d+$/,'') || 'home';
    const parent = {show:'shows',person:'people',perf:'diary',edit:'diary',role:'roles',venue:'venues',entity:'entities',qa:'qa.html'};
    const active = main ? (page === 'qa' ? parent.qa : '#' + (parent[page] || page)) : file === 'companions.html' ? '#companions' : file;
    for (const link of dialog.querySelectorAll('a')) {
      if (link.dataset.destination === active) link.setAttribute('aria-current','page');
      else link.removeAttribute('aria-current');
    }
  }
  openButton.addEventListener('click', () => {
    markCurrent();
    dialog.showModal();
    document.documentElement.classList.add('cueMenuOpen');
    openButton.setAttribute('aria-expanded','true');
  });
  dialog.querySelector('button').addEventListener('click', () => dialog.close());
  dialog.addEventListener('click', event => {
    if (event.target.closest('a')) dialog.close();
    else if (event.target === dialog) {
      const r = dialog.getBoundingClientRect();
      if (event.clientX < r.left || event.clientX > r.right || event.clientY < r.top || event.clientY > r.bottom) dialog.close();
    }
  });
  dialog.addEventListener('close', () => {
    openButton.setAttribute('aria-expanded','false');
    document.documentElement.classList.remove('cueMenuOpen');
    openButton.focus({preventScroll:true});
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

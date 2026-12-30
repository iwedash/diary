// The award catalog contains public wins and reviewed ID links. Visits always come from Cuebook.
window.createCuebookAwards = function (catalog, api) {
  'use strict';
  const {esc, fmtDate, shell, eligible, personName, showTitle, venue, role} = api;
  const {labels, people, sources, announcements} = catalog;
  const codes = Object.keys(labels);
  const short = {...labels, C:'OCC'};
  const typeLabels = {lead:'Lead', featured:'Featured / supporting', solo:'Solo',
    visiting:'Visiting', sustained:'Sustained performance', performance:'Performance'};
  const modes = {won:'Winning roles', all:'All winners', other:'Other credits',
    early:'Before the win', multiple:'Multiple roles'};
  const count = (n,word) => n+' '+word+(n===1?'':'s');
  const searchText = s => s.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g,'')
    .replace(/&/g,'and').replace(/[^a-z0-9]+/g,'');
  const category = c => /^lead/i.test(c)?'lead':/^(featured|supporting)/i.test(c)?'featured':
    /^solo/i.test(c)?'solo':/^visiting/i.test(c)?'visiting':/^sustained/i.test(c)?'sustained':'performance';
  const year = w => w.type==='T' && w.year===2020?'2020–21':w.year;
  const date = w => announcements[w.type+w.year];
  const before = (v,w) => /^\d{4}-\d\d-\d\d$/.test(v.date) &&
    (date(w) ? v.date < date(w)[0] : Number(v.date.slice(0,4)) < w.year);
  const listOnly = a => ['program-listed','program-baseline','engagement-roster'].includes(a.evidenceStatus);
  const byPerson = new Map(), byApp = new Map();
  let artists = [], dialog;
  const visibleVisit = (a,p) => p && eligible(a,p);
  function rebuild(apps, getPerf) {
    byPerson.clear();
    byApp.clear();
    const lookup = new Map();
    for(const [pid,person] of Object.entries(people)) {
      for(const award of person.wins) {
        for(const [app,perf,show,place,part] of award.credits||[]) {
          if(!lookup.has(app))lookup.set(app,[]);
          lookup.get(app).push({pid:+pid,perf,show,place,part,award});
        }
      }
    }
    for (const a of apps) {
      const id = Number(a.personId);
      if(!Object.hasOwn(people,id))continue;
      const p = getPerf(a.performanceId);
      if(!visibleVisit(a,p))continue;
      if(!byPerson.has(id)) {
        const person=people[id];
        byPerson.set(id,{id,name:person.name,wins:person.wins,groups:new Map(),
          query:searchText(person.name+' '+personName(id))});
      }
      const artist=byPerson.get(id), part=role(a), title=showTitle(p.showId), place=venue(p.venueId);
      // Require the performer, visit, production, venue and part. A transfer or a new visit
      // never inherits a gold badge just because the actor and title are the same.
      const linked=(lookup.get(+a.id)||[]).filter(x=>x.pid===id && x.perf===+p.id &&
        x.show===+p.showId && x.place===+p.venueId && x.part===+a.roleId && !listOnly(a)).map(x=>x.award);
      const k=JSON.stringify([p.showId,p.venueId,p.type,part,linked.map(w=>artist.wins.indexOf(w))]);
      if(!artist.groups.has(k))artist.groups.set(k,{part,title,place,kind:p.type,showId:+p.showId,
        won:linked,visits:[],query:searchText([title,place,p.type,part].join(' '))});
      const group=artist.groups.get(k);
      const visit={id:+p.id,app:+a.id,date:p.date||'',time:p.time||'',listed:listOnly(a)};
      group.visits.push(visit);
      byApp.set(+a.id,{artist,group,visit});
    }
    artists=Array.from(byPerson.values());
    for(const artist of artists) {
      artist.credits=[...artist.groups.values()];
      for(const g of artist.credits)g.visits.sort((a,b)=>b.date.localeCompare(a.date)||b.id-a.id);
      artist.credits.sort((a,b)=>Number(!!b.won.length)-Number(!!a.won.length)||
        b.visits[0].date.localeCompare(a.visits[0].date));
    }
  }

  function chipText(w,won) {
    return short[w.type]+' '+(won?year(w):'winner');
  }
  function chips(record, compact=false, active) {
    if(!record)return '';
    const {artist,group,visit}=record, wins=active||artist.wins;
    const gold=group.won.filter(w=>wins.includes(w));
    const shown=[...gold];
    for(const w of wins)if(!shown.some(x=>x.type===w.type))shown.push(w);
    if(!shown.length)return '';
    const n=compact?1:Math.max(2,gold.length);
    const description=shown.map(w=>chipText(w,gold.includes(w))+
      (gold.includes(w)?' for this performance':' for other work')).join(', ');
    return `<button type="button" class="cbAwardTags${compact?' cbAwardMini':''}" data-aw-app="${visit.app}" aria-haspopup="dialog"
      aria-label="${esc(artist.name+' · '+description+'. Open award details')}">${shown.slice(0,n).map(w=>
        `<span class="cbAwardChip${gold.includes(w)?' cbWon':''}">${esc(chipText(w,gold.includes(w)))}</span>`).join('')}${shown.length>n?`<span class="cbMore">+${shown.length-n}</span>`:''}</button>`;
  }
  function badges(a,compact=false) {
    const record=byApp.get(+a?.id);
    return record && record.artist.id===+a.personId && record.visit.id===+a.performanceId ? chips(record,compact) : '';
  }
  function profile(id) {
    const p=byPerson.get(+id);
    if(!p)return '';
    const winningCredits=p.credits.filter(g=>g.won.length).length;
    const summary=codes.filter(c=>p.wins.some(w=>w.type===c)).map(c=>{
      const ws=p.wins.filter(w=>w.type===c);
      return `<span class="cbAwardChip">${short[c]}${ws.length>1?' × '+ws.length:''}</span>`;
    }).join('');
    return `<div class="cbAwardProfile"><button type="button" data-aw-person="${p.id}" aria-haspopup="dialog" class="cbAwardTags"><strong>Acting awards</strong>${summary}${winningCredits?'<span class="cbAwardChip cbWon">'+count(winningCredits,'winning credit')+'</span>':''}<span class="cbMore">Details ›</span></button>
      <a href="#awards?mode=all&amp;q=${encodeURIComponent(p.name)}">View credits</a></div>`;
  }

  function external(index,label){
    const url=sources[index];
    return /^https:\/\//.test(url)?`<a href="${esc(url)}" target="_blank" rel="noopener noreferrer">${esc(label)} ↗</a>`:'';
  }
  function awardList(rows,heading,won) {
    if(!rows.length)return '';
    return `<section><h3>${esc(heading)}</h3>${rows.map(w=>{
      const announcement=date(w);
      return `<div class="cbAwardItem"><b class="cbAwardChip${won?' cbWon':''}">${esc(labels[w.type])} · ${year(w)}</b>
        <strong>${esc(w.title||w.category)}</strong>
        <small>${esc([w.title?w.category:'',w.context].filter(Boolean).join(' · '))}</small>
        <div>${external(w.source,'Award record')}${announcement?' · '+external(announcement[1],fmtDate(announcement[0])):''}</div></div>`;
    }).join('')}</section>`;
  }
  function closeDialog(){
    if(dialog){const current=dialog;dialog=null;current.close();current.remove();}
  }
  function details(record,artist) {
    const p=artist||record?.artist;
    if(!p)return;
    closeDialog();
    const g=record?.group,v=record?.visit;
    const gold=new Set(g?g.won:p.credits.flatMap(c=>c.won));
    const subtitle=g?[g.title,g.part,g.place,fmtDate(v.date)].join(' · '):'Acting wins in your archive';
    const note=v?.listed?'Program listing only. ': '';
    dialog=document.createElement('dialog');
    dialog.className='cbAwardDialog';
    dialog.setAttribute('aria-labelledby','cbAwardHeading');
    dialog.innerHTML=`<div class="cbAwardTop"><h2 id="cbAwardHeading">${esc(p.name)}</h2><button type="button" aria-label="Close awards" autofocus>×</button></div>
      <div class="cbAwardInside"><p>${esc(note+subtitle)}</p>
      ${g&&!gold.size?'<p class="cbAwardNotice">Career badge only. No win is linked to this performance.</p>':''}
      ${awardList([...gold],g?'Won for this role and production':'Winning performances you saw',true)}
      ${awardList(p.wins.filter(w=>!gold.has(w)),gold.size?'Other career wins':'Career wins',false)}
      <nav><a href="#person-${p.id}">Performer profile</a><a href="#awards?mode=all&amp;q=${encodeURIComponent(p.name)}">All award credits</a></nav></div>`;
    document.body.appendChild(dialog);
    dialog.addEventListener('click',e=>{
      if(e.target.closest('button')||e.target.closest('a[href^="#"]'))closeDialog();
    });
    const node=dialog;
    node.addEventListener('close',()=>{node.remove();if(dialog===node)dialog=null;},{once:true});
    dialog.showModal();
  }
  document.addEventListener('click',e=>{
    const b=e.target.closest('[data-aw-app],[data-aw-person]');
    if(!b)return;
    e.preventDefault();
    details(byApp.get(+b.dataset.awApp),byPerson.get(+b.dataset.awPerson));
  });
  window.addEventListener('hashchange',closeDialog);

  function roleKey(g) {
    // Transfers count as separate award credits, but repeating the same character
    // in different theatres does not qualify as two different winning roles.
    return g.showId+'|'+searchText(g.part.split(/\s+\/\s+/)[0]);
  }
  function filter(options) {
    const {mode,award,year:yr,cat,q}=options, query=searchText(q||'');
    const results=[];
    for(const artist of artists) {
      const active=artist.wins.filter(w=>(!award||w.type===award)&&(!yr||String(w.year)===yr)&&
        (!cat||category(w.category)===cat));
      if(!active.length)continue;
      const credits=[];
      for(const g of artist.credits){
        const won=g.won.filter(w=>active.includes(w));
        if(mode==='other' && won.length)continue;
        if(!won.length && mode!=='other' && mode!=='all')continue;
        const visits=mode==='early'?g.visits.filter(v=>won.every(w=>before(v,w))):g.visits;
        if(visits.length)credits.push({...g,won,visits});
      }
      if(mode==='multiple'&&new Set(credits.map(roleKey)).size<2)continue;
      const filtered=!query||artist.query.includes(query)?credits:credits.filter(g=>g.query.includes(query));
      if(!filtered.length)continue;
      const latest=filtered.reduce((d,g)=>g.visits[0].date>d?g.visits[0].date:d,'');
      results.push({artist,active,credits:filtered,latest});
    }
    return results.sort((a,b)=>b.latest.localeCompare(a.latest)||a.artist.name.localeCompare(b.artist.name));
  }
  function stats(results){
    const records=results.flatMap(r=>r.credits);
    return {artists:results.length,credits:records.length,visits:new Set(records.flatMap(g=>g.visits.map(v=>v.id))).size};
  }
  function visitsHtml(g){
    return g.visits.map(v=>`<a href="#perf-${v.id}">${esc([fmtDate(v.date),v.time==='-'?'':v.time,v.listed?'Program only':''].filter(Boolean).join(' · '))}</a>`).join('');
  }
  function creditHtml(artist,g,active) {
    const v=g.visits[0], one=g.visits.length===1;
    const dates=one?visitsHtml(g):`<details><summary>${count(g.visits.length,'visit')}${g.visits.some(x=>x.listed)?' · includes program listings':''}</summary><div>${visitsHtml(g)}</div></details>`;
    const early=g.won.length>0 && g.visits.some(v=>g.won.every(w=>before(v,w)));
    return `<div class="cbAwCredit"><div><a class="cbAwTitle" href="#show-${g.showId}">${esc(g.title)}</a>
      <div>${esc(g.part)}</div><small>${esc([g.place,g.kind].filter(Boolean).join(' · '))}</small></div>
      <div class="cbAwRight">${chips({artist,group:g,visit:v},false,active)}
      ${early?'<small>Seen before the win</small>':''}<div class="cbAwDates">${dates}</div></div></div>`;
  }
  function artistHtml({artist:p,active,credits}) {
    const rows=credits.map(g=>creditHtml(p,g,active));
    const rest=rows.length>3?`<details class="cbExtra"><summary>Show ${rows.length-3} more</summary>${rows.slice(3).join('')}</details>`:'';
    return `<article><header><h2><a href="#person-${p.id}">${esc(p.name)}</a></h2>
      <button type="button" data-aw-person="${p.id}" aria-haspopup="dialog">Award history ›</button></header>
      ${rows.slice(0,3).join('')}${rest}</article>`;
  }
  function options(items,empty,selected) {
    return `<option value="">${empty}</option>`+items.map(([val,label])=>
      `<option value="${esc(val)}"${val===selected?' selected':''}>${esc(label)}</option>`).join('');
  }
  function page(){
    const url=new URLSearchParams(location.hash.split('?').slice(1).join('?'));
    const mode=Object.hasOwn(modes,url.get('mode'))?url.get('mode'):'won';
    const all=filter({mode:'all'}),won=filter({mode:'won'}),early=filter({mode:'early'});
    const totals=stats(won);
    const years=Array.from(new Set(artists.flatMap(p=>p.wins.map(w=>String(w.year))))).sort().reverse();
    const snapshot=codes.map(key=>{
      const a=filter({award:key,mode:'all'}),b=filter({award:key,mode:'won'});
      return `<tr><th scope="row">${esc(labels[key])}</th><td>${a.length}</td><td>${stats(b).credits}</td></tr>`;
    }).join('');
    const counter=(n,label)=>`<div><b>${n}</b><span>${label}</span></div>`;
    shell(`<div class="cbAwPage">
      <section class="cbAwIntro"><div class="cbAwOverline">Performance awards · 1990–2026</div><h1>Awards</h1>
      <div class="cbAwTotals">${counter(all.length,'Winners seen')}${counter(totals.credits,'Winning credits')}${counter(totals.visits,'Visits with a winning role')}${counter(stats(early).credits,'Seen before the win')}</div></section>
      <div class="cbAwLegend"><span><b class="cbAwardChip cbWon">Tony 2013</b> Won for this role and production</span>
        <span><b class="cbAwardChip">Tony winner</b> Career win</span></div>
      <details class="cbAwAbout"><summary>Breakdown by award and coverage</summary>
        <table><thead><tr><th>Award</th><th>Winners</th><th>Winning credits</th></tr></thead><tbody>${snapshot}</tbody></table>
        <p>${totals.artists} performers won for roles you saw. Each role in a production counts once, including previews. Repeat visits count separately. A performance can earn several awards. The overview counts each credit and visit once across awards.</p>
        <p>Gold requires a reviewed match to the performer, role and production. An outline shows career history, including later wins. Tap a badge for the production and sources. A new visit gets career badges until its winning credits are checked.</p>
        <p>Coverage is partial. Individual acting and solo wins start in 1990 for the Tony Awards, Drama Desk and Obies, in 1991 for selected Helen Hayes results and in 1996 for selected Outer Critics Circle results (OCC). Includes individual Obies for sustained performance. Some years, ties and name variants are missing. Program listings can differ from the cast on the night.</p>
        <p>Before the win uses the first matching announcement for that credit. If only the award year is known, only visits from earlier years count. The 2020 Tony season was presented in 2021.</p>
      </details>
      <form id="cbAwFilters" autocomplete="off">
       <div class="cbAwModes" role="group" aria-label="Award views">${Object.entries(modes).map(([k,v])=>`<button type="button" data-mode="${k}" aria-pressed="${mode===k}">${v}</button>`).join('')}</div>
       <div class="cbAwFields"><input type="search" name="q" aria-label="Performer, show, role or venue" placeholder="Performer, show, role or venue" value="${esc(url.get('q')||'')}">
       <select name="award" aria-label="Award">${options(Object.entries(labels),'All awards',url.get('award'))}</select>
       <select name="year" aria-label="Award year">${options(years.map(y=>[y,y]),'All years',url.get('year'))}</select>
       <select name="cat" aria-label="Category">${options(Object.entries(typeLabels),'All categories',url.get('cat'))}</select></div>
       <div class="cbAwStatus"><span aria-live="polite" id="cbAwCounts"></span><button type="button" data-clear>Reset filters</button></div>
      </form>
      <div id="cbAwResults"></div><button type="button" id="cbAwMore">Show more</button></div>`);
    const form=document.getElementById('cbAwFilters'),results=document.getElementById('cbAwResults');
    const more=document.getElementById('cbAwMore'),summary=document.getElementById('cbAwCounts');
    let current=mode,limit=Math.min(artists.length,Math.max(20,Number(url.get('limit'))||20));
    function draw(save=true) {
      const params=new URLSearchParams(new FormData(form));
      for(const k of [...params.keys()])if(!params.get(k))params.delete(k);
      params.set('mode',current);
      if(limit>20)params.set('limit',String(limit));
      if(save)history.replaceState(history.state,'','#awards?'+params.toString());
      const matched=filter(Object.fromEntries(params)),s=stats(matched);
      summary.textContent=count(s.artists,'performer')+' · '+count(s.credits,'credit')+' · '+count(s.visits,'visit');
      results.innerHTML=matched.slice(0,limit).map(artistHtml).join('')||'<p>No matching credits. Try another name or reset the filters.</p>';
      more.hidden=matched.length<=limit;
      for(const btn of form.querySelectorAll('[data-mode]'))btn.setAttribute('aria-pressed',String(btn.dataset.mode===current));
    }
    form.onsubmit=e=>e.preventDefault();
    form.oninput=()=>{limit=20;draw();};
    form.onclick=e=>{
      const b=e.target.closest('button');
      if(!b)return;
      if(b.hasAttribute('data-clear')){
        for(const input of form.querySelectorAll('input,select'))input.value='';
        current='won';
      }else current=b.dataset.mode;
      limit=20;draw();
    };
    more.onclick=()=>{limit+=20;draw();};
    draw(false);
  }
  return {rebuild,badges,profile,page,filter,stats};
};

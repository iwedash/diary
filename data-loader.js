(function(global){
'use strict';
const DEFAULT_MANIFEST='manifest.json';
const BUILD_TOKEN='json-b471';
const ESSENTIAL_PATHS=new Set(['core.json','cast.json','credits.json','sources.json','attendance-overrides.json']);
function cuePath(path){return String(path||'').split('?')[0].split('#')[0];}
function isJsonFile(file){const path=String(file.path||'');return file.kind==='data'||file.kind==='sources'||/\.json(?:$|[?#])/i.test(path);}
function isSourceFile(file,data){const path=cuePath(file.path);return file.kind==='sources'||path==='sources.json'||(Array.isArray(file.collections)&&file.collections.includes('values')&&Array.isArray(data&&data.values));}
async function cueFetchJson(path,cache,timeoutMs){
  const join=path.includes('?')?'&':'?';
  const url=path+join+'v='+BUILD_TOKEN;
  const timeout=Number(timeoutMs||45000);
  const controller=(typeof AbortController!=='undefined')?new AbortController():null;
  const timer=controller?setTimeout(()=>controller.abort(),timeout):null;
  try{
    const res=await fetch(url,{cache:cache||'default',signal:controller?controller.signal:undefined});
    if(!res.ok)throw new Error(`HTTP ${res.status} loading ${path}`);
    return await res.json();
  }catch(err){
    if(err&&err.name==='AbortError')throw new Error(`Timed out loading ${path}`);
    throw err;
  }finally{if(timer)clearTimeout(timer);}
}
function reviveSources(node,sources){
  const pending=[node],seen=new WeakSet();
  while(pending.length){
    const value=pending.pop();
    if(!value||typeof value!=='object'||seen.has(value))continue;
    seen.add(value);
    if(Object.prototype.hasOwnProperty.call(value,'sourceRef')){
      const ref=value.sourceRef;
      if(Number.isInteger(ref)&&ref>=0&&ref<sources.length)value.source=sources[ref];
      delete value.sourceRef;
    }
    // Source records are provenance snapshots. Do not recursively hydrate their
    // embedded citations: a snapshot can cite its own containing source record.
    for(const [key,child]of Object.entries(value)){
      if(key!=='source'&&child&&typeof child==='object')pending.push(child);
    }
  }
  return node;
}
function restoreCompanions(db){
  const links=Array.isArray(db.companionLinks)?db.companionLinks:[];
  links.forEach(link=>{
    const perf=db.performances&&db.performances[String(link.performanceId)];
    const person=db.people&&db.people[String(link.personId)];
    if(!perf||!person)return;
    if(!Array.isArray(perf.attendedWith))perf.attendedWith=[];
    const name=link.displayName||person.name||person.displayName||`Person ${link.personId}`;
    if(!perf.attendedWith.includes(name))perf.attendedWith.push(name);
  });
}

function mergeOptionalPart(db,data,file){
  const path=cuePath(file&&file.path||'');
  if(/pruned-records/i.test(path)){
    if(!Array.isArray(db.prunedRecords))db.prunedRecords=[];
    db.prunedRecords.push({path,data});
    return db;
  }
  const safe={...(data||{})};
  // Optional sidecar files must never replace canonical core dictionaries.
  ['people','roles','performances','shows','venues','organizations','appearances','meta','entities','entityCreditLinks','creativeCredits','companionLinks'].forEach(k=>{delete safe[k];});
  Object.assign(db,safe);
  // Keep the existing summary counters in sync with the program rows actually loaded.
  if(db.meta){
    for(const [key,items] of Object.entries(safe)){
      if(!Array.isArray(items))continue;
      for(const field of [key+'Count',key.replace(/s$/,'')+'Count']){
        if(Object.prototype.hasOwnProperty.call(db.meta,field))db.meta[field]=items.length;
      }
    }
  }
  return db;
}
async function loadFiles(files,base,cache,onProgress,phase,totalOffset,totalCount){
  let done=0;
  return Promise.all(files.map(async file=>{
    const data=await cueFetchJson(base+file.path,cache,file.timeoutMs||60000);
    done++;
    if(typeof onProgress==='function')onProgress({phase,file:file.path,loaded:totalOffset+done,total:totalCount});
    return {file,data};
  }));
}
// Merge visit files in manifest order before resolving source references.
// On consolidation, remove the folded visit files from the manifest.
function appendVisitRows(parts,visits){
  for(const visit of visits){
    for(const {file,data} of parts){
      const path=cuePath(file.path);
      // Match program corrections by visit and row, retaining the base archive on disk.
      for(const [key,changes] of Object.entries(visit.updates || {})){
        if(!Array.isArray(data[key]))continue;
        for(const change of changes){
          const row=data[key].find(r=>r.id===change.id && r.performanceId===visit.id);
          if(!row)throw Error('Missing '+key+' row '+change.id+' for visit '+visit.id);
          // Suppress redundant program rows only after matching both visit and row ID.
          if(change.omit===true){
            if(!['coverPools','expandedCredits','orchestraCredits'].includes(key))throw Error('Invalid program collection '+key);
            data[key].splice(data[key].indexOf(row),1);
            continue;
          }
          delete row.sourceRef;
          for(const field of ['personId','personIds','organizationIds','source','sections','performers','listedOnly','countsAsSeen','evidenceStatus','credit','asPrinted','label','summary','roleId','roleRaw','roleNormalized','billingRole','coverType','coverLabel','onFor','roleNote','raw']){
            if(Object.prototype.hasOwnProperty.call(change,field))row[field]=change[field];
          }
        }
      }
      if(path==='core.json'){
        // A program edit can replace a prior import note only if its text is unchanged.
        if(visit.seatLocation && data.performances[visit.id]){
          data.performances[visit.id].seatLocation=visit.seatLocation;
        }
        if(visit.ticketDetails){
          const p=data.performances[visit.id], details=visit.ticketDetails;
          if(!p)throw Error('Missing ticket visit '+visit.id);
          for(const key of ['ticketType','ticketSource','ticketCode','startTime','curtainTime']){
            if(details[key]!=null)p[key]=details[key];
          }
          p.performanceMetadata={...p.performanceMetadata,...details.metadata};
        }
        if(visit.programNote){
          const p=data.performances[visit.id];
          if(p && p.notes===visit.programNote.previous)p.notes=visit.programNote.text;
        }
        for(const key of ['people','organizations']){
          for(const {id,previous,name} of visit.spelling?.[key]||[]){
            const item=data[key][id];
            if(!item || item.name!==previous)throw Error('Unexpected name for '+key+' '+id);
            item.aliases=[...new Set([...(item.aliases||[]),previous])];
            item.name=item.sortName=name;
          }
        }
      }
      const addition=visit.parts[path];
      if(!addition)continue;
      for(const [name,rows] of Object.entries(addition)){
        const existing=data[name];
        if(Array.isArray(existing)){
          if(name==='values'){
            if(existing.length!==visit.sourceIndex)throw Error('Unexpected source index for visit '+visit.id);
          }else{
            const ids=new Set(existing.map(row=>row.id));
            if(rows.some(row=>ids.has(row.id)))throw Error('Duplicate '+name+' ID in visit '+visit.id);
          }
          existing.push(...rows);
        }else{
          for(const [id,row] of Object.entries(rows)){
            if(Object.prototype.hasOwnProperty.call(existing,id))throw Error('Duplicate '+name+' ID '+id);
            existing[id]=row;
          }
        }
      }
      if(path==='core.json'){
        for(const [key,n] of Object.entries(visit.countChanges))data.meta[key]+=n;
        if(visit.updatedAt>data.meta.updatedAt)data.meta.updatedAt=visit.updatedAt;
      }
    }
  }
}
// Apply shared categories after all visit files load. Individual productions of
// the same show can be different types (e.g. a concert and a national tour).
function applyVisitTypes(db, rules){
  if(!rules || !db.performances)return;
  const {aliases={},overrides=[]}=rules;
  for(const p of Object.values(db.performances)){
    if(Object.hasOwn(aliases,p.type))p.type=aliases[p.type];
  }
  for(const {performanceId,showId,type} of overrides){
    const p=db.performances[performanceId];
    if(p && p.showId===showId)p.type=type;
  }
}
// Apply canonical role names before building indexes. Keep the original program text.
function applyRoleCorrections(db, corrections){
  if(!corrections || !db.roles)return;
  const redirects=db.meta.roleRedirects ||= {};
  for(const {showId,id,name,merge=[],ensembleBilling,classification} of corrections){
    const role=db.roles[id];
    if(!role||role.showId!==showId)throw Error('Invalid role correction: '+id);
    const aliases=new Set(role.aliases||[]);
    if(role.name!==name)aliases.add(role.name);
    role.name=name;
    for(const previous of merge){
      const old=db.roles[previous];
      if(!old && redirects[previous]===id)continue;
      if(!old||old.showId!==showId||previous===id)throw Error('Invalid role merge: '+previous);
      aliases.add(old.name);
      for(const alias of old.aliases||[])aliases.add(alias);
      redirects[previous]=id;
      delete db.roles[previous];
      db.meta.roleMergeCount++;
    }
    role.aliases=[...aliases];
    for(const a of db.appearances||[]){
      if(a.roleId===id||merge.includes(a.roleId)){
        a.roleId=id;
        a.roleNormalized=name;
        if(classification)a.appearanceType=classification;
        // A shared role history can have different printed billing by visit or performer.
        if(ensembleBilling){
          const {includePeople,excludeVisits=[]}=ensembleBilling;
          a.alsoEnsemble=(!includePeople || includePeople.includes(a.personId)) && !excludeVisits.includes(a.performanceId);
          a.billingRole=name.replace(/\s*\/\s*Ensemble$/i,'')+(a.alsoEnsemble?' / Ensemble':'');
          a.roleNormalized=a.billingRole;
        }
      }
    }
  }
  db.meta.rolesCount=db.meta.roleCount=Object.keys(db.roles).length;
}
// Apply reviewed edits by stable ID before any page builds its cast indexes.
// Unedited source text remains in raw and in the archived input files.
function applyCastCorrections(db, edits){
  if(!edits)return;
  const redirects=edits.mergePeople || {};
  for(const [key,name] of Object.entries(edits.addPeople || {})){
    const id=Number(key);
    if(db.people[id] && db.people[id].name!==name)throw Error('Conflicting person '+id);
    db.people[id] ||= {id,name,sortName:name,kinds:['performer']};
  }
  for(const [oldId,id] of Object.entries(redirects)){
    const previous=db.people[oldId],person=db.people[id];
    if(!person)throw Error('Missing merged performer '+id);
    if(previous){
      person.aliases=[...new Set([...(person.aliases||[]),previous.name,...(previous.aliases||[])])];
      delete db.people[oldId];
    }
    (db.personRedirects ||= {})[oldId]=id;
    if(db.entityMigrationMap?.people)db.entityMigrationMap.people[oldId]='person:'+id;
  }
  for(const id of edits.removePeople){
    if(db.people[id]){
      delete db.people[id];

    }
  }
  db.meta.peopleCount=Object.keys(db.people).length;
  if(!db.appearances)return;
  const removed=new Set(edits.removeAppearances);
  db.appearances=db.appearances.filter(a=>!removed.has(a.id));
  for(const row of db.appearances){
    if(redirects[row.personId])row.personId=redirects[row.personId];
    const change=edits.updates[row.id];
    if(!change)continue;
    if(change.roleId && db.roles[change.roleId]?.showId!==db.performances[row.performanceId].showId)
      throw Error('Role does not belong to this performance: '+row.id);
    Object.assign(row,change);
    if(change.personId && !db.people[row.personId])throw Error("Missing corrected performer "+row.personId);
  }
  db.meta.appearanceCount=db.appearances.length;
}
// Keep archived transcriptions intact while correcting the indexed team credits.
function applyCreativeCorrections(db, edits){
  if(!edits)return;
  for(const [key,name] of Object.entries(edits.people)){
    const id=Number(key);
    if(db.people[id] && db.people[id].name!==name)throw Error('Conflicting creative ID '+id);
    db.people[id] ||= {id,name,sortName:name,kinds:['creative']};
  }
  db.meta.peopleCount=Object.keys(db.people).length;
  if(!db.creativeCredits)return;
  const removed=new Set(edits.deleted);
  const rows=db.creativeCredits.filter(r=>!removed.has(r.id)).map(r=>{
    const replacement=edits.revisions[r.id];
    if(!replacement)return r;
    if(r.performanceId!==replacement.performanceId)throw Error('Creative credit mismatch '+r.id);
    return {...replacement,originalCredit:r.credit,originalText:r.raw};
  });
  const ids=new Set(rows.map(r=>r.id));
  for(const r of edits.adds){
    if(ids.has(r.id))throw Error('Duplicate creative credit '+r.id);
    ids.add(r.id);
    rows.push(r);
  }
  db.creativeCredits=rows;
  db.meta.creativeCreditCount=rows.length;
}
// Apply only the numbered report matching the visit. Keep the printed roster
// in the source files and retain each chair's ID for links and exports.
function applyBandReports(db, reports, part){
  if(!reports)return;
  if(!part){
    for(const [id,name] of Object.entries(reports.people)){
      if(db.people[id] && db.people[id].name!==name)throw Error('Musician ID conflict '+id);
      db.people[id] ||= {id:Number(id),name,sortName:name,kinds:['musician','orchestra']};
    }
    db.meta.peopleCount=Object.keys(db.people).length;
  }
  const rows=part?.orchestraCredits;
  const byId=rows && new Map(rows.map(row=>[row.id,row]));
  for(const r of reports.visits){
    const p=db.performances[r.id];
    if(!p || p.showId!==r.showId || p.venueId!==r.venueId || p.date!==r.date || p.time!==r.time)
      throw Error('Band report does not match visit '+r.id);
    const source='Performance report #'+r.number+' · '+r.date+' · '+r.curtain;
    if(!part){
      if(r.players.some(c=>!db.people[c.personId]))throw Error('Unknown musician on visit '+r.id);
      p.conductor=db.people[r.players.find(c=>c.chair==='Conductor').personId].name;
      p.conductorVerified=true;
      const md=p.performanceMetadata ||= {};
      delete md.orchestraGuardrail;
      md.orchestraStatus='Verified from the performance report';
      md.bandSource=source;
      md.bandReportNumber=r.number;
      md.bandChanges=r.players.filter(c=>c.change).length;
    }else if(byId){
      for(const c of r.players){
        const row=byId.get(c.rowId);
        if(!row || row.performanceId!==r.id)throw Error('Mismatched band credit '+c.rowId);
        const name=c.asReported || db.people[c.personId].name;
        delete row.sourceRef; // An archived program reference must not overwrite the dated report.
        Object.assign(row,{chair:c.chair,personIds:[c.personId],raw:name,asReported:name,
          listedOnly:false,countsAsSeen:true,performanceVerified:true,
          source,provenanceNote:source,evidenceStatus:'performance-report'});
        if(c.change)row.bandChange=c.change;
        if(c.change==='sub' && !row.note)row.note='sub';
      }
    }else if(part.programArchive){
      const sections=part.programArchive.find(a=>a.performanceId===r.id)?.sections;
      if(!sections)continue;
      if(r.archivedNote)sections.sourceGuardrail=r.archivedNote;
      sections.orchestra=source+'\n'+r.players.map(c=>c.chair+' — '+(c.asReported || db.people[c.personId].name)).join('\n');
    }
  }
}
async function loadCuebookData(options={}){
  if(global.cueUnlocked)await global.cueUnlocked;
  const cache=options.cache||'default';
  const onProgress=options.onProgress;
  const manifestPath=options.manifest||DEFAULT_MANIFEST;
  if(typeof onProgress==='function')onProgress({phase:'manifest',file:manifestPath,loaded:0,total:1});
  const manifest=await cueFetchJson(manifestPath,cache,30000);
  if(manifest.schemaVersion!==13)throw new Error(`Unsupported Cuebook schema ${manifest.schemaVersion}`);
  const base=manifestPath.slice(0,manifestPath.lastIndexOf('/')+1);
  const programVisits=['visits/890.json','visits/900.json','visits/1039.json','visits/1053.json','visits/342.json','visits/594.json','visits/795.json','visits/784.json'];
  const filesInBuild=manifest.files||[];
  for(const path of programVisits){
    if(!filesInBuild.some(file=>file.path===path))filesInBuild.push({path,kind:'visit'});
  }
  const jsonFiles=filesInBuild.filter(f=>f.kind!=='visit'&&isJsonFile(f));
  const visits=await Promise.all(filesInBuild.filter(f=>f.kind==='visit').map(f=>cueFetchJson(base+f.path,cache)));
  // Spending reports need the attendance fields and corrections, without any cast or archive dictionaries from sidecar files.
  if(options.attendanceOnly){
    const files=jsonFiles.filter(f=>['core.json','attendance-overrides.json'].includes(cuePath(f.path)));
    if(!files.some(f=>cuePath(f.path)==='core.json'))throw new Error('Cuebook manifest is missing core.json');
    const parts=await loadFiles(files,base,cache,onProgress,'attendance',0,files.length);
    appendVisitRows(parts,visits);
    const attendance=Object.assign({},...parts.map(part=>part.data));
    applyVisitTypes(attendance,manifest.visitTypes);
    applyRoleCorrections(attendance,manifest.roleCorrections);
    applyCastCorrections(attendance,manifest.castCorrections);
    applyCreativeCorrections(attendance,manifest.creativeCorrections);
    applyBandReports(attendance,manifest.bandReports);
    return global.CueAttendance ? global.CueAttendance.apply(attendance) : attendance;
  }
  const sourceMeta=jsonFiles.find(f=>f.kind==='sources'||cuePath(f.path)==='sources.json');
  if(!sourceMeta)throw new Error('Cuebook manifest is missing sources.json');
  const essential=jsonFiles.filter(f=>ESSENTIAL_PATHS.has(cuePath(f.path))||f===sourceMeta);
  const optional=jsonFiles.filter(f=>!essential.includes(f));
  const loaded=await loadFiles(essential,base,cache,onProgress,'essential',0,essential.length);
  appendVisitRows(loaded,visits);
  const sourcePart=loaded.find(x=>isSourceFile(x.file,x.data));
  if(!sourcePart)throw new Error('Cuebook manifest is missing the source dictionary');
  const sources=Array.isArray(sourcePart.data)?sourcePart.data:(sourcePart.data.values||sourcePart.data.sources||[]);
  if(!Array.isArray(sources))throw new Error('Cuebook source dictionary has an invalid format');
  const db={};
  loaded.filter(x=>x!==sourcePart).forEach(({data})=>Object.assign(db,reviveSources(data,sources)));
  // Visit data can arrive before the matching artwork script on an older tab.
  // Use only bundled, show-numbered files when no curated ID or title matches.
  const artwork=global.CUE_ARTWORK ||= {};
  for(const file of filesInBuild){
    const match=/^artwork\/(\d+)(?:-wide)?\.(?:webp|jpe?g|png)$/i.exec(file.path);
    if(!match || file.kind!=='asset')continue;
    const id=match[1], show=db.shows?.[id];
    if(show && !artwork[id] && !global.CueArtwork?.get(id,show.title))
      artwork[id]={path:base+file.path};
  }
  applyVisitTypes(db,manifest.visitTypes);
  applyRoleCorrections(db,manifest.roleCorrections);
  applyCastCorrections(db,manifest.castCorrections);
  applyCreativeCorrections(db,manifest.creativeCorrections);
  applyBandReports(db,manifest.bandReports);
  restoreCompanions(db);
  if(global.CueAttendance)global.CueAttendance.apply(db);
  if(!db.entities)db.entities={};
  if(db.meta){db.meta.loadedFromManifest=manifestPath;db.meta.splitFileCount=manifest.files.length;db.meta.optionalFilesPending=optional.length;}
  // Do not block first paint on large archive/program JSON files. They are merged in the background.
  if(optional.length&&options.loadOptional!==false){
    db.__optionalLoadPromise=Promise.allSettled(optional.map(async file=>{
      const data=await cueFetchJson(base+file.path,cache,file.timeoutMs||90000);
      if(typeof onProgress==='function')onProgress({phase:'optional',file:file.path,loaded:null,total:optional.length});
      appendVisitRows([{file,data}],visits);
      if(data.orchestraCredits || data.programArchive)applyBandReports(db,manifest.bandReports,data);
      if(data.productionAlternates && manifest.castCorrections){
        for(const alt of manifest.castCorrections.alternates){
          if(data.productionAlternates.some(r=>r.id===alt.id))throw Error('Duplicate alternate ID '+alt.id);
          data.productionAlternates.push(alt);
        }
      }
      return {file,data:reviveSources(data,sources)};
    })).then(results=>{
      const failed=[];
      results.forEach(r=>{if(r.status==='fulfilled')mergeOptionalPart(db,r.value.data,r.value.file);else failed.push(String(r.reason&&r.reason.message||r.reason));});
      if(db.meta){db.meta.optionalFilesPending=0;db.meta.optionalFilesFailed=failed;}
      if(global.CueAttendance)global.CueAttendance.apply(db);
      return {failed};
    });
  }
  return db;
}
global.loadCuebookData=loadCuebookData;
global.CuebookDataLoader={load:loadCuebookData,reviveSources,restoreCompanions,mergeOptionalPart};
try{globalThis.loadCuebookData=loadCuebookData;globalThis.CuebookDataLoader=global.CuebookDataLoader;}catch(_){}
})(window);

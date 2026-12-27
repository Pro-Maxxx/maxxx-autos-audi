'use strict';
let pending=[],lastWrite=Promise.resolve(true),saveTimer,revision=0;
function section(r){return r.used?(fleetOf(r)==='new'?'Neuf':'Occasion'):r.road?'Mise à la route':'Préparation'}
function summary(r){return [section(r),r.model,r.plate||r.vin].filter(Boolean).join(' · ')}
function resumeBanner(){
 const x=pending[0];
 return x?`<button id="resume">${icon('history')}<span class="grow">Reprendre ma fiche<small>${esc(summary(x.data))}</small></span>${icon('next')}</button>`:''
}
function fields(){
 return {...fleetFields(),model:selectedModel(),notes:$('#notes')?.value||'',other:$('#other').value,level:$('input[name=level]:checked')?.value||'',tools:[...document.querySelectorAll('.check input:checked:not(.task):not([name=defect])')].map(e=>e.value)}
}
function snapshot(){
 const {focusIssue,...base}=draft;
 const data={...base,...fields(),plate:$('#plate').value,vin:$('#vin').value};
 if(hasRoad())Object.assign(data,roadData());
 if($('#orders'))data.client=readClient();
 return {id:data.id,at:Date.now(),data,dossier,roadOpen:!!$('#roadPanel:not([hidden])'),view,scroll:window.scrollY,client:$('.client')?.open,vehicle:$('.vehicleDetail')?.open,
 brand:$('input[name=brand]:checked').value,option:$('#model').value,custom:$('#custom').value,
 wash:$('#readings')?.hidden,reading:$('#readings .logBody')?.dataset.index,cleaning:$('#washes .logBody')?.dataset.index}
}
function scheduleDraft(){
 if(!draft||busy)return;
 dirty=true;
 const status=$('#draftState');
 if(status)status.textContent='Sauvegarde en cours…';
 clearTimeout(saveTimer);saveTimer=setTimeout(writeDraft,180)
}
function writeDraft(){
 clearTimeout(saveTimer);saveTimer=null;
 if(!draft||!dirty||busy)return lastWrite;
 const version=++revision,active=draft;
 const status=$('#draftState');
 lastWrite=(async()=>{
  try{
   const x=structuredClone(snapshot());
   await store('readwrite',s=>s.put(x),'drafts');
   pending=[x,...pending.filter(p=>p.id!==x.id)];
   if(version===revision&&!saveTimer&&active===draft){status.textContent='Brouillon enregistré sur cet appareil';$('#timestamps').innerHTML=stamps(x.data,x.at)}
   return true
  }catch{
   if(active===draft)status.textContent='Brouillon non sauvegardé · Vérifie l’espace libre';
   return false
  }
 })();
 return lastWrite
}
async function keepDraft(){
 if(busy)return false;
 if(!draft||!dirty)return true;
 return await writeDraft()&& !saveTimer
}
function finishRecord(record,remove=false){
 clearTimeout(saveTimer);saveTimer=null;
 return new Promise((resolve,reject)=>{
  const tx=db.transaction(['visits','drafts'],'readwrite');
  const visits=tx.objectStore('visits');
  if(remove)visits.delete(record.id);else visits.put(record);
  tx.objectStore('drafts').delete(record.id);
  tx.oncomplete=()=>{pending=pending.filter(p=>p.id!==record.id);resolve()};
  tx.onabort=()=>reject(tx.error)
 })
}
function restoreDraft(x){
 const r=records.find(r=>r.id===x.id);
 setView(recordView(x.data,['careNew','careUsed'].includes(x.view)));
 edit(r,null,x.brand,x)
}
function restoreView(x){
 const brand=[...document.querySelectorAll('#brands input')].find(el=>el.value===x.brand);
 if(brand&&!brand.checked){brand.checked=true;brand.dispatchEvent(new Event('change'))}
 $('#model').value=x.option;$('#custom').value=x.custom;$('#custom').hidden=x.option!=='other';modelButton();
 $('#plate').value=x.data.plate;$('#vin').value=x.data.vin;updateVinCount();
 if($('.client'))$('.client').open=x.client;
 if($('.vehicleDetail'))$('.vehicleDetail').open=x.vehicle;
 if(x.wash)document.querySelectorAll('.switcher button')[1].click();
 dirty=true;$('#draftState').textContent='Brouillon enregistré sur cet appareil';
 requestAnimationFrame(()=>{if(draft?.id===x.id)window.scrollTo(0,x.scroll)})
}
async function openHistory(){
 if(modal.open||!await keepDraft())return;
 show(`<h2 tabindex="-1" autofocus>Historique</h2><input id="historyQuery" type="search" placeholder="Plaque, VIN, modèle, client ou OR…" aria-label="Rechercher dans l’historique">
 <div class="dateTools"><button id="calendarToggle" aria-controls="calendar">Calendrier</button><button id="allDates" hidden>Toutes les dates</button></div><section id="calendar" hidden></section>
 <select id="historyType" aria-label="Filtrer l’historique"><option value="">Toutes les fiches</option><option>Préparation</option><option>Mise à la route</option><option>Occasion</option><option>Neuf</option><option>Entretien parc neuf</option><option>Entretien parc occasion</option></select><div id="voFilters" hidden></div><div id="historyRows"></div>`);
 const box=$('#historyRows'),calendar=journalCalendar(draw);
 let severity='all';
 $('#voFilters').innerHTML=parkHead().replace('id="parkFilters"','class="faultFilters"');

 modal.querySelectorAll('.faultFilters button').forEach(b=>b.onclick=()=>{severity=b.dataset.filter;draw()});
 function draw(){
  const q=key($('#historyQuery').value),type=$('#historyType').value;
  const maintenance=type.startsWith('Entretien');
  const filter=r=>(!type||type==='Mise à la route'&&r.received||section(r)===type||maintenance&&r.used&&type.endsWith(section(r).toLowerCase())&&r.washes.length)&&[r.plate,r.vin,r.model,r.client?.clientName,r.client?.orderNumber].some(s=>key(s||'').includes(q));
  $('#voFilters').hidden=type!=='Occasion';
  modal.querySelectorAll('.faultFilters button').forEach(b=>b.setAttribute('aria-pressed',String(severity===b.dataset.filter)));
  const days=new Set(),logs=new Map();
  function match(r,at){
   if(!filter(r)||type==='Occasion'&&severity!=='all'&&!hasLevel(latest(r.readings),+severity))return false;
   const events=activities(r,at);
   if(maintenance){for(const day of events.keys())if(!r.washes.some(w=>w.at.slice(0,10)===day))events.delete(day)}
   for(const day of events.keys())days.add(day);
   logs.set(r,events.get(calendar.day));
   return !calendar.day||events.has(calendar.day)
  }
  box.replaceChildren();box.scrollTop=0;
  for(const [title,rows] of [['Brouillons',pending.filter(x=>match(x.data,x.at))],['Fiches enregistrées',records.filter(r=>match(r))]]){
   if(!rows.length)continue;
   const h=document.createElement('h3');h.textContent=title;box.append(h);
   for(const row of rows){
    const isDraft=title==='Brouillons',r=isDraft?row.data:row;
    const line=document.createElement('div');line.className='historyLine';
    const btn=document.createElement('button');
    btn.innerHTML='<span class="grow">'+esc(r.plate||r.vin||'Sans plaque')+' · '+esc(r.model)+'<small>'+section(r)+'</small>'+stamps(r,isDraft?row.at:modifiedAt(r))+
      (calendar.day?'<span class="events">'+[...logs.get(r)].map(esc).join('<br>')+'</span>':'')+
      (r.used?parkSummary(r,calendar.day):'')+'</span>'+icon('next');
    btn.onclick=()=>{
     modal.close();
     if(isDraft)return restoreDraft(row);
     const savedDraft=pending.find(x=>x.id===r.id);
     if(savedDraft)return restoreDraft(savedDraft);
     setView(recordView(r,maintenance));edit(r);if(maintenance&&!calendar.day){document.querySelectorAll('.switcher button')[1].click();$('#usedPanel').scrollIntoView()};
     if(r.used&&calendar.day){
      const matchDay=x=>x.at.slice(0,10)===calendar.day;
      const wash=draft.washes.find(matchDay),entry=wash||draft.readings.find(matchDay);
      if(entry)draft.focusIssue(!!wash,entry)
     }
    };
    line.append(btn);
    if(isDraft){
     const del=document.createElement('button');del.className='danger';del.setAttribute('aria-label','Supprimer le brouillon');del.innerHTML=icon('trash');
     del.onclick=async()=>{
      if(!confirm('Mettre ce brouillon dans la corbeille pendant 15 jours ? La fiche enregistrée reste intacte.'))return;
      await recycle([], [row]);
      pending=pending.filter(x=>x.id!==r.id);
      if(draft?.id===r.id){modal.close();home();return}
      if($('main>nav'))home();
      draw()
     };line.append(del)
    }
    box.append(line)
   }
  }
  calendar.update(days);if(!box.children.length)box.textContent=calendar.day?'Aucune activité ce jour.':'Aucune fiche trouvée.'
 }
 $('#historyQuery').oninput=draw;$('#historyType').onchange=draw;draw()
}
function setupResume(){
 $('#history').innerHTML=icon('history');$('#history').onclick=openHistory;
 for(const type of ['input','change'])app.addEventListener(type,e=>{
  if(draft&&e.target.type!=='file')scheduleDraft()
 });
 app.addEventListener('click',e=>{
  if(!draft||busy)return;
  if(e.target.closest('#addCheck,.battery button,.removeLog,.addLog,#addFault,#clearFaults,.removeFault,.severity button,.photo .bar button,.dial input[type=range]')||
    dirty&&e.target.closest('.switcher button,.timeline button'))scheduleDraft()
 });
 const flush=()=>{if(draft&&dirty&&!busy)writeDraft()};
 window.addEventListener('pagehide',flush);
 document.addEventListener('visibilitychange',()=>{if(document.hidden)flush()})
}

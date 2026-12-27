'use strict';
function localDay(t){
 if(!Number.isFinite(t))return '';
 const d=new Date(t);
 return Number.isFinite(+d)?new Date(+d-d.getTimezoneOffset()*60000).toISOString().slice(0,10):''
}
function createdAt(r){
 return Number.isFinite(r.createdAt)?r.createdAt:r.used&&records.some(x=>x.id===r.id)?null:r.time
}
function modifiedAt(r){return Number.isFinite(r.modifiedAt)?r.modifiedAt:r.time}
function stamps(r,modified=modifiedAt(r)){
 const t=createdAt(r);
 const unknown=!r.used&&!r.modifiedAt&&records.some(x=>x.id===r.id)&&modified===r.time;
 return '<small class="stamps">'+(t?'Créé le '+date(t):'Création inconnue')+'<br>'+(unknown?'Modification inconnue':'Modifié le '+date(modified))+'</small>'
}
function activities(r,at){
 const map=new Map();
 function add(day,what){
  if(!day)return;
  if(!map.has(day))map.set(day,new Set());
  map.get(day).add(what)
 }
 const first=localDay(createdAt(r));
 add(first,'Création');
 const saved=localDay(modifiedAt(r));
 if(saved!==first)add(saved,'Modification');
 if(!r.used&&!r.road&&r.tools.length)add(saved,'Matériel · '+r.tools.join(', '));
 if(at)add(localDay(at),'Brouillon');
 if(Array.isArray(r.editDays))for(const day of r.editDays)if(day!==first)add(day,'Modification');
 if(r.received){
  add(r.received,'Réception');
  for(const c of r.checks)add(c.date,'Batterie · '+c.result+(c.detail?' · '+c.detail:''))
 }
 if(r.used){
  add(r.entryDate,'Entrée en stock');
  for(const x of r.readings)if(hasData(x,false))add(x.at.slice(0,10),'Relevé'+(x.km==null?'':' · '+distance(x.km)+' km')+(activeFaults(x).length?' · '+activeFaults(x).map(f=>f.area||f.detail).join(', '):''));
  for(const x of r.washes)if(hasData(x,true))add(x.at.slice(0,10),'Entretien · '+(x.tasks.join(', ')||x.notes))
 }
 for(const p of r.photos)add(localDay(p.time),'Photo · '+p.kind);
 return map
}
function journalCalendar(redraw){
 let selected='',month=new Date();
 month.setDate(1);
 const area=$('#calendar'),toggle=$('#calendarToggle'),clear=$('#allDates');
 function update(days){
  toggle.textContent=selected?new Date(selected+'T12:00').toLocaleDateString('fr-FR',{dateStyle:'long'}):'Calendrier';
  clear.hidden=!selected;
  toggle.setAttribute('aria-expanded',String(!area.hidden));
  if(area.hidden)return;
  const title=month.toLocaleDateString('fr-FR',{month:'long',year:'numeric'});
  area.innerHTML='<div class="monthNav"><button aria-label="Mois précédent">'+icon('back')+'</button><b>'+title+'</b><button aria-label="Mois suivant">'+icon('next')+'</button></div><div class="days">'+['L','M','M','J','V','S','D'].map(x=>'<span>'+x+'</span>').join('')+'</div>';
  area.querySelectorAll('.monthNav button').forEach((btn,i)=>btn.onclick=()=>{month.setMonth(month.getMonth()+(i?1:-1));update(days)});
  const grid=area.querySelector('.days');
  for(let i=0;i<(month.getDay()+6)%7;i++)grid.append(document.createElement('span'));
  for(let d=new Date(month);d.getMonth()===month.getMonth();d.setDate(d.getDate()+1)){
   const day=localDay(+d),btn=document.createElement('button');
   btn.dataset.day=day;btn.textContent=d.getDate();
   btn.classList.toggle('hasWork',days.has(day));
   btn.setAttribute('aria-pressed',String(day===selected));
   if(day===today())btn.setAttribute('aria-current','date');
   btn.setAttribute('aria-label',d.toLocaleDateString('fr-FR',{dateStyle:'long'})+(days.has(day)?', activité':''));
   btn.onclick=()=>{selected=day;area.hidden=true;redraw()};
   grid.append(btn)
  }
 }
 toggle.onclick=()=>{area.hidden=!area.hidden;redraw()};
 clear.onclick=()=>{selected='';area.hidden=true;redraw()};
 return {update,get day(){return selected}}
}
function relatedTo(base){
 const plate=key(base.plate),vin=vehicleVin(base);
 const rows=[...records,...pending.map(x=>x.data)];
 const known=new Set(rows.filter(r=>key(r.plate)===plate).map(vehicleVin).filter(Boolean));
 return r=>{
  if(r.id===base.id)return true;
  const other=vehicleVin(r);
  if(vin&&other)return vin===other;
  return !!plate&&key(r.plate)===plate&&known.size<=1
 }
}
async function removeVehicle(base){
 if(busy||modal.open)return;
 const match=relatedTo(base),visits=records.filter(match);
 const ids=new Set(visits.map(r=>r.id));
 const drafts=pending.filter(x=>ids.has(x.id)||(!records.some(r=>r.id===x.id)&&match(x.data)));
 const desc=r=>esc(summary(r))+' · '+date(r.time);
 const number=(n,label)=>n+' '+label+(n>1?'s':'');
 show(`<h2>Supprimer le dossier du véhicule ?</h2><p><b>${esc(base.plate)}</b> ${esc(vehicleVin(base))}</p>
 <p>Conservation pendant 15 jours dans la corbeille de ${number(visits.length,"fiche")}${drafts.length?" et de "+number(drafts.length,"brouillon"):""}, photos comprises, sur cet appareil.</p>
 <ul class="removeList">${visits.map(r=>'<li>'+desc(r)+'</li>').join('')}${drafts.map(x=>'<li>Brouillon · '+desc(x.data)+'</li>').join('')}</ul>
 <p class="hint">Les copies dans les dossiers externes et les sauvegardes ZIP resteront intactes.</p>
 <button class="primary" id="confirmVehicle">Mettre à la corbeille</button>`);
 $('#close').textContent='Annuler';$('#close').focus();
 $('#confirmVehicle').onclick=async()=>{
  if(busy)return;
  busy=true;clearTimeout(saveTimer);saveTimer=null;
  try{
   await recycle(visits,drafts);
   pending=pending.filter(x=>!ids.has(x.id)&&!drafts.some(d=>d.id===x.id));
   records=records.filter(r=>!ids.has(r.id));modal.close();home();toast('Dossier dans la corbeille')
  }catch{toast('Suppression impossible. Réessaie.')}finally{busy=false}
 }
}

function parkSummary(r,day){
 if(day)return '';
 const a=latest(r.readings),wash=latest(r.washes);
 const info=[a?.km!=null?distance(a.km)+' km':'',a?.fuel!=null?'Carburant '+a.fuel+' %':'',a?.charge!=null?'Batterie '+a.charge+' %':''].filter(Boolean);
 return '<small>'+info.join(' · ')+'</small>'+faultSummary(a,true)+(wash?'<small>Nettoyé le '+when(wash.at)+'</small>':'')
}

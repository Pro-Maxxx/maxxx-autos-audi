'use strict';
function pickInventory(start){
 const rows=records.filter(r=>r.used&&!r.outOfStock);
 show('<h2>Choisir dans le stock</h2><div class="stockSwitch"><button>Neuf</button><button>Occasion</button></div><input id="carSearch" type="search" aria-label="Recherche" placeholder="Plaque, VIN, modèle ou place…"><div id="carChoices"></div>');
 const buttons=modal.querySelectorAll('.stockSwitch button'), box=$('#carChoices'),input=$('#carSearch');
 let fleet=rows.some(r=>fleetOf(r)==='new')||!rows.length?'new':'used';
 function draw(){
  buttons.forEach((b,i)=>{const type=i?'used':'new';b.setAttribute('aria-pressed',String(fleet===type));b.onclick=()=>{fleet=type;draw()}});
  const q=key(input.value);box.replaceChildren();
  for(const r of rows.filter(r=>fleetOf(r)===fleet&&[r.plate,vehicleVin(r),r.model,r.spot].some(v=>key(v||'').includes(q)))){
   const btn=document.createElement('button');
   btn.innerHTML='<span class="grow">'+esc(r.plate)+' · '+esc(r.model)+'<small>'+esc([vehicleVin(r),r.spot].filter(Boolean).join(' · '))+'</small></span>'+icon('next');
   btn.onclick=()=>{modal.close();start(r)};box.append(btn)
  }
  if(!box.children.length)box.textContent=q?'Aucun résultat.':'Aucun véhicule dans ce stock.'
 }
 input.oninput=draw;draw()
}
function prepPanels(d){
 return '<div class="stockSwitch" id="prepTabs"><button id="clientTab">Préparation</button><button id="roadTab">Mise à la route</button></div><div id="clientPanel">'+clientForm(d)+'</div><div id="roadPanel" hidden>'+roadForm(d)+'</div>'
}
function hasRoad(){return !!$('#roadPanel')?.dataset.active}
function bindPrep(open){
 const panel=$('#roadPanel');
 function switchTo(on){
  panel.hidden=!on;$('#clientPanel').hidden=on;
  $('#clientTab').setAttribute('aria-pressed',String(!on));$('#roadTab').setAttribute('aria-pressed',String(on))
 }
 if(draft.received)panel.dataset.active='1';
 panel.oninput=panel.onchange=()=>panel.dataset.active='1';
 $('#roadTab').onclick=()=>{switchTo(true);if(!hasRoad()){panel.dataset.active='1';scheduleDraft()}};
 $('#clientTab').onclick=()=>switchTo(false);
 switchTo(!!open);
 $('#pickCar').onclick=()=>pickInventory(r=>{
  if(($('#plate').value||$('#vin').value)&&!confirm('Remplacer les informations du véhicule par celles du stock ?'))return;
  $('#plate').value=r.plate;$('#vin').value=vehicleVin(r);updateVinCount();vehiclePicker(r.model);$('#known').textContent='Véhicule du stock';scheduleDraft()
 })
}
const retention=15*86400000;
function binTransaction(action){
 return new Promise((resolve,reject)=>{
  const tx=db.transaction(['visits','drafts','trash'],'readwrite');
  tx.oncomplete=resolve;tx.onabort=()=>reject(tx.error);
  action(tx.objectStore('visits'),tx.objectStore('drafts'),tx.objectStore('trash'))
 })
}
async function recycle(visits,drafts){
 await lastWrite;
 const at=Date.now();
 await binTransaction((v,d,t)=>{
  t.add({id:crypto.randomUUID(),at,expires:at+retention,visits,drafts});
  visits.forEach(r=>v.delete(r.id));drafts.forEach(x=>d.delete(x.id))
 });
 planExpiry()
}
async function trashOne(r){
 if(busy||!confirm('Placer cette fiche et ses photos dans la corbeille pendant 15 jours ?'))return;
 busy=true;clearTimeout(saveTimer);saveTimer=null;
 try{
  await lastWrite;
  await recycle([r],pending.filter(x=>x.id===r.id));
  pending=pending.filter(x=>x.id!==r.id);await load();home();toast('Fiche dans la corbeille')
 }catch{toast('Suppression impossible')}finally{busy=false}
}
let expiryTimer;
async function planExpiry(){
 clearTimeout(expiryTimer);
 let next=Infinity;
 await store('readwrite',s=>{
  const cursor=s.openCursor();
  cursor.onsuccess=()=>{
   const c=cursor.result;if(!c)return;
   if(c.value.expires<=Date.now())c.delete();else next=Math.min(next,c.value.expires);
   c.continue()
  }
 },'trash');
 if(isFinite(next))expiryTimer=setTimeout(()=>$('#trashRows')&&modal.open?openBin():planExpiry(),Math.max(1,next-Date.now()+1))
}
function updateGauges(){
 const now=Date.now();
 for(const el of document.querySelectorAll('#trashRows .remaining')){
  const ms=Math.max(0,+el.dataset.until-now);
  const fraction=Math.min(1,ms/retention);
  const mins=Math.ceil(ms/60000),days=Math.floor(mins/1440),hours=Math.floor(mins/60)%24;
  const label=days?days+' j '+hours+' h':hours?hours+' h '+mins%60+' min':mins+' min';
  el.querySelector('b').textContent=ms?'Encore '+label:'Expiré';
  const bar=el.querySelector('progress');bar.value=fraction;
  bar.setAttribute('aria-valuetext',label);
  bar.style.setProperty('--tone',fraction<=.2?'#f33152':fraction<=.5?'#ed9a16':'#19af89')
 }
}
function startExpiry(){
 setInterval(()=>{if(modal.open)updateGauges()},30000);
 planExpiry();
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)modal.open&&$('#trashRows')?openBin():planExpiry()})
}
async function openBin(){
 await planExpiry();
 const rows=(await store('readonly',s=>s.getAll(),'trash')).sort((a,b)=>b.at-a.at);
 show('<h2>Corbeille</h2><p>Restauration possible pendant 15 jours. Les copies externes restent intactes.</p><div id="trashRows"></div>');
 const box=$('#trashRows');
 if(!rows.length)box.textContent='La corbeille est vide.';
 for(const entry of rows){
  const card=document.createElement('section');card.className='card';
  card.innerHTML='<b>'+esc(summary(entry.visits[0]||entry.drafts[0].data))+'</b><p>'+entry.visits.length+' fiche(s) · '+entry.drafts.length+' brouillon(s)</p><div class="remaining" data-until="'+entry.expires+'"><b></b><span>15 jours</span><progress max="1" aria-label="Temps restant"></progress></div><small>Suppression définitive le '+date(entry.expires)+'</small><button class="secondary">Restaurer</button>';
  card.querySelector('button').onclick=async()=>{
   let restored=false;
   try{
    await binTransaction((v,d,t)=>{
     const req=t.get(entry.id);
     req.onsuccess=()=>{
      const x=req.result;if(!x||x.expires<=Date.now())return;
      x.visits.forEach(r=>v.add(r));x.drafts.forEach(r=>d.add(r));t.delete(x.id);restored=true
     }
    });
    if(!restored)return openBin();
    await load();pending=(await store('readonly',s=>s.getAll(),'drafts')).sort((a,b)=>b.at-a.at);
    modal.close();setView(recordView(entry.visits[0]||entry.drafts[0].data));home();toast('Restauration effectuée')
   }catch{toast('Restauration impossible. Vérifie les doublons et l’espace disponible.')}
  };
  box.append(card)
 }
 updateGauges()
}

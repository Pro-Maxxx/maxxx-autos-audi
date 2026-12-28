'use strict';
// "used" is the original storage flag for records containing readings and washes.
// Existing records without a fleet field belong to the used inventory.
const tabs=[
 ['new','Stock','Neuf','Stock véhicules neufs'],
 ['used','Stock','Occasion','Stock véhicules d’occasion'],
 ['prep','Dossier','Prépa','Dossier Prépa'],
 ['careNew','Entretien parc','Neuf','Entretien parc véhicules neufs'],
 ['careUsed','Entretien parc','Occasion','Entretien parc véhicules d’occasion']
];
let view='prep',archived=false;
const careMode=()=>view==='careNew'||view==='careUsed';
const newFleet=()=>view==='new'||view==='careNew';
const fleetOf=r=>r.fleet==='new'?'new':'used';
function setView(id){
 view=id;used=['used','new','careUsed','careNew'].includes(id);road=id==='road';dossier=id==='prep';
 query='';parkFilter='all';archived=false;group=''
}
function recordView(r,care=false){
 if(!r.used)return 'prep';
 return care?(fleetOf(r)==='new'?'careNew':'careUsed'):fleetOf(r)
}
function fleetRows(){
 return records.filter(r=>r.used&&fleetOf(r)===(newFleet()?'new':'used')&&!!r.outOfStock===archived)
}
function fleetForm(d){
 return `<section class="card stockInfo"><h2>${fleetOf(d)==='new'?'Stock neuf':'Stock occasion'}</h2>
 <label class="field" for="entryDate">Entrée en stock</label><input id="entryDate" type="date" value="${esc(d.entryDate??(records.some(x=>x.id===d.id)?'':today()))}">
 <label class="field" for="spot">Emplacement</label><input id="spot" placeholder="Ex. Parc B, place 12" value="${esc(d.spot)}">
 <label class="field" for="availability">Présence sur le parc</label><select id="availability"><option>En stock</option><option ${d.outOfStock?'selected':''}>Sorti du stock</option></select></section>`
}
function fleetFields(){
 if(!$('#spot'))return {};
 return {entryDate:$('#entryDate').value,spot:$('#spot').value.trim(),outOfStock:$('#availability').selectedIndex===1}
}
function selectExisting(rows,title,start){
 show('<h2>'+esc(title)+'</h2><input id="carSearch" type="search" placeholder="Plaque, VIN ou modèle…" aria-label="Véhicule"><div id="carChoices"></div>');
 const box=$('#carChoices'),input=$('#carSearch');
 function draw(){
  box.replaceChildren();
  const q=key(input.value);
  for(const r of rows.filter(r=>[r.model,r.plate,vehicleVin(r)].some(v=>key(v).includes(q)))){
   const btn=document.createElement('button');
   btn.innerHTML='<span class="grow">'+esc(r.plate)+' · '+esc(r.model)+'<small>'+esc(r.received?'Réception · '+r.received.split('-').reverse().join('/'):r.spot||vehicleVin(r))+'</small></span>'+icon('next');
   btn.onclick=()=>{modal.close();start(r)};box.append(btn)
  }
  if(!box.children.length)box.textContent='Aucun véhicule trouvé.'
 }
 input.oninput=draw;draw()
}
function fleetHead(){
 const rows=fleetRows(),label=newFleet()?'véhicules neufs':'véhicules d’occasion';
 return `<div class="fleetHeading"><h1>${careMode()?'Entretien du parc':'Stock'}<small>${label}</small></h1><b>${rows.length}</b></div>
 ${careMode()?'<p class="hint">Choisis un véhicule en stock pour noter un entretien.</p>':
 '<button id="addStock" class="hero"><strong>Ajouter un véhicule</strong><span class="plus">'+icon('plus')+'</span></button>'+
 (newFleet()&&records.some(r=>r.received)?'<button id="fromRoad" class="secondary">Depuis une mise à la route</button>':'')+
 '<div class="stockSwitch"><button aria-pressed="'+(!archived)+'">En stock</button><button aria-pressed="'+archived+'">Sortis du stock</button></div>'}
 ${careMode()?'':parkHead(rows)}`
}
function bindStock(){
 if($('#addStock'))$('#addStock').onclick=()=>{
  edit();$('#visual').click()
 };
 if($('#fromRoad'))$('#fromRoad').onclick=()=>selectExisting(records.filter(r=>r.received),'Depuis une mise à la route',r=>{
  const matches=relatedTo(r);
  const found=records.find(x=>x.used&&fleetOf(x)==='new'&&matches(x));
  if(found){edit(found);toast('Fiche déjà présente dans le stock neuf');return}
  edit(null,r);$('#entryDate').value=r.received
 });
 document.querySelectorAll('.stockSwitch button').forEach((btn,i)=>btn.onclick=()=>{archived=!!i;parkFilter='all';query='';home()});
 document.querySelectorAll('main #parkFilters button').forEach(btn=>btn.onclick=()=>{parkFilter=btn.dataset.filter;home()})
}
function openStock(r){
 const savedDraft=pending.find(x=>x.id===r.id);
 if(savedDraft){restoreDraft(savedDraft);toast('Brouillon en cours repris');return}
 edit(r,null,'Audi',null,careMode());
 if(careMode()){
  document.querySelectorAll('.switcher button')[1].click();

  $('#usedPanel').scrollIntoView({block:'start'})
 }
}
function home(){
 reset();draft=null;dirty=false;group='';
 app.innerHTML=`<nav class="fleetNav" aria-label="Rubriques">${tabs.map(([id,a,b,label])=>`<button data-view="${id}" aria-label="${label}" aria-pressed="${view===id}"><span>${a}</span><b>${b}</b></button>`).join('')}</nav>
 ${resumeBanner()}
 ${used?fleetHead():showcase()+'<h1 class="startTitle">Nouveau dossier Prépa</h1><button id="fromStock" class="hero"><strong>Choisir dans le stock</strong><small>Neuf ou occasion</small>'+icon('next')+'</button><button class="secondary" id="manual">'+icon('plus')+' Choisir un modèle Audi</button><div class="row"><label class="pick">'+icon('scan')+' Scanner un OR<input id="quickOR" type="file" accept="image/*" capture="environment"></label><label class="pick">Galerie OR<input id="uploadOR" type="file" accept="image/*"></label></div><details class="prepList" open><summary>Mes dossiers ('+records.filter(r=>!r.used).length+')</summary>'}
  ${road?'':`<div class="row findCar"><label class="search">${icon('search')}<input type="search" placeholder="${dossier?'Client, n° OR, plaque ou VIN…':'Plaque, VIN, modèle ou place…'}" value="${esc(query)}" aria-label="Rechercher"></label><button id="findScan" aria-label="Scanner une plaque ou un VIN">${icon("scan")}</button></div><div id="list"></div>`}
 ${dossier?'</details>':''}
 <button id="bin" class="secondary">${icon("trash")} Corbeille · 15 jours</button><div class="local">${icon('lock')} Données sur cet appareil uniquement</div><button id="manage" class="secondary">Dossier photos et sauvegarde</button><button id="credits">Crédits photos</button>`;
 if($('#resume'))$('#resume').onclick=()=>restoreDraft(pending[0]);
 $('#manage').onclick=backup;$('#credits').onclick=creditPage;
 document.querySelectorAll('nav button').forEach(b=>b.onclick=()=>{setView(b.dataset.view);home()});
 if(!used)slides();else bindStock();
 $('#bin').onclick=openBin;
 if(!used){
  for(const id of ['quickOR','uploadOR'])$('#'+id).onchange=e=>{
   const files=e.target.files;if(!files.length)return;
   edit();const input=$('#orderAlbum');input.files=files;input.dispatchEvent(new Event('change'))
  };
  $('#manual').onclick=()=>{edit();$('#visual').click()};
  $('#fromStock').onclick=()=>pickInventory(r=>{edit(null,r);scheduleDraft()})
 }
 $('#findScan').onclick=()=>openScanner($('.search input'),false);
 $('.search input').oninput=e=>{query=e.target.value;list()};list()
}

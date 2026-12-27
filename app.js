'use strict';
const $=s=>document.querySelector(s), app=$('#app'), modal=$('#modal');
let road=false;
const paths={
history:'M3 4v6h6M3 10a9 9 0 1 1 1 7M12 7v5l3 2',
scan:'M3 9V4h5m8 0h5v5M3 15v5h5m8 0h5v-5M2 12h20',
backup:'M4 3h13l4 4v14H3V3z M8 3v6h8V3 M7 21v-8h10v8',
car:'M3 11l3-6h12l3 6M2 12l1-1h18l1 1v6H2zM5 18v2m14-2v2M5 14h2m10 0h2',
camera:'M3 7h4l2-3h6l2 3h4v13H3z M16 13a4 4 0 1 1-8 0 4 4 0 1 1 8 0',
plus:'M12 4v16M4 12h16',back:'M20 12H4m7-7-7 7 7 7',next:'M9 5l7 7-7 7',
search:'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0M15 15l6 6',
trash:'M3 6h18M6 6l1 15h10l1-15M9 6V3h6v3m-5 4v7m4-7v7',
lock:'M5 10h14v11H5zM8 10V7a4 4 0 0 1 8 0v3M12 14v3'
};
const icon=k=>'<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="'+paths[k]+'"/></svg>';
const esc=s=>String(s??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const key=s=>s.normalize('NFD').toUpperCase().replace(/[^A-Z0-9]/g,'');
const date=t=>new Date(t).toLocaleString('fr-FR',{dateStyle:'medium',timeStyle:'short'});
const levels=['Propre','Sale','Très sale'], gear=['Injecteur-extracteur','Aspirateur','Produit vitres','Produit tissu','Nettoyant jantes','Microfibres'], kinds=['Plaque','Avant','Après','Détail','Logiciel','Batterie','Anomalie','Réception','Véhicule','Compteur','Défaut',orderKind];
let db,records=[],draft,dirty=false,urls=[],timer,query='',group='',busy=false;
function toast(message){clearTimeout(timer);$('#toast').textContent=message;$('#toast').hidden=false;timer=setTimeout(()=>$('#toast').hidden=true,3000)}
function url(blob){let u=URL.createObjectURL(blob);urls.push(u);return u}
function reset(){stopSlides();urls.forEach(u=>URL.revokeObjectURL(u));urls=[];window.scrollTo(0,0)}
function store(mode,action,name='visits'){
 return new Promise((resolve,reject)=>{
 const tx=db.transaction(name,mode), req=action(tx.objectStore(name));
 tx.oncomplete=()=>resolve(req?.result);tx.onabort=()=>reject(tx.error)
 })
}
async function load(){records=(await store('readonly',s=>s.getAll())).sort((a,b)=>modifiedAt(b)-modifiedAt(a))}
async function init(){
 $('#backup').innerHTML=icon('backup');
 const req=indexedDB.open('maxxx-audi-v1',1);
 req.onupgradeneeded=()=>{
  for(const name of ['visits','drafts','trash'])if(!req.result.objectStoreNames.contains(name))req.result.createObjectStore(name,{keyPath:'id'})
 };
 req.onblocked=()=>app.textContent='Ferme les autres onglets Maxxx-Autos pour terminer la mise à jour.';
 req.onerror=()=>app.textContent='Stockage indisponible. Ouvre le site dans Chrome hors navigation privée.';
 req.onsuccess=async()=>{db=req.result;db.onversionchange=()=>db.close();await load();pending=(await store('readonly',s=>s.getAll(),'drafts')).sort((a,b)=>b.at-a.at);setupResume();startExpiry();home();$('#backup').onclick=backup}
}
function list(){
 urls.forEach(u=>URL.revokeObjectURL(u));urls=[];
 if(used)parkList();else dossierList()
}
function item(parent,r,title,detail,click,vehicle=false){
 const el=document.createElement('button');el.className='item';
 const pic=r.photos.find(p=>p.kind==='Plaque')||r.photos.find(p=>p.kind!==orderKind);
 el.innerHTML=(pic?`<img class="thumb" alt="" loading="lazy" src="${url(pic.blob)}">`:'<span class="placeholder">'+icon('car')+'</span>')+`<span class="grow"><b>${esc(title)}</b><small>${vehicle?esc(detail).replace('&lt;br&gt;','<br>'):esc(detail)}</small></span>${icon('next')}`;
 el.onclick=click;parent.append(el)
}
function pageHeading(title){return `<div class="bar"><button id="back" aria-label="Retour">${icon('back')}</button><h2 class="grow">${esc(title)}</h2></div>`}
function historyPage(k){
 const g=records.filter(r=>!r.used&&key(r.plate)===k);if(!g.length)return home();
 reset();draft=null;dirty=false;group=k;
 app.innerHTML=pageHeading('Historique')+`<h1>${esc(g[0].plate)}</h1><p>${esc(g[0].model)}</p><button class="primary">${icon('plus')} ${road?'Nouvelle mise à la route':'Nouvelle préparation'}</button>`;
 $('#back').onclick=home;$('.primary').onclick=()=>edit(null,g[0]);
 for(const r of g)item(app,r,r.road?'Réception · '+r.received.split('-').reverse().join('/'):date(r.time),[r.road?'Mise à la route · '+r.stage+' · '+r.checks.length+' contrôle(s)':'Préparation · '+(r.level||'État non renseigné'),r.photos.length+' photo'+(r.photos.length===1?'':'s'),r.modifiedAt?'Modifié le '+date(modifiedAt(r)):'Modification inconnue'].join(' · '),()=>edit(r))
}
async function back(){
 if(!await keepDraft())return;
 group?historyPage(group):home()
}
function edit(r,prev,brand='Audi',resume=null,startCare=false){
 if(r&&!resume){
  const found=pending.find(x=>x.id===r.id);
  if(found)return restoreDraft(found)
 }
 reset();dirty=false;
 draft=resume?structuredClone(resume.data):r?structuredClone(r):{id:crypto.randomUUID(),time:Date.now(),plate:prev?.plate||'',vin:prev?vehicleVin(prev):'',road,used,model:prev?.model||brand,level:'',tools:[],notes:'',photos:[]};
 const d=draft;const isRoad=false;const legacy=d.road;d.road=false;if(d.used){if(!r&&!resume)d.fleet=newFleet()?'new':'used';d.readings??=[];d.washes??=[]}
 app.innerHTML=pageHeading(d.used?(careMode()?'Entretien du parc':fleetOf(d)==='new'?'Véhicule neuf':'Véhicule d’occasion'):isRoad?'Mise à la route':dossier?'Dossier Prépa':r?'Modifier la préparation':'Nouvelle préparation')+`${d.used&&r?`<div class="voTitle"><h1>${esc(d.plate)}</h1><p>${esc(d.model)}</p></div>`:''}<div id="timestamps">${stamps(d,resume?.at)}</div>
 ${d.used&&r?'<details class="vehicleDetail"><summary>Modifier le véhicule</summary>':""}<section class="card"><h2>Véhicule</h2>${d.used?"":'<button id="pickCar" class="secondary">Choisir dans le stock</button>'}${identifiers(d)}<small id="known"></small><div class="field">Marque</div><div id="brands" class="options"></div><label class="field" for="visual">Modèle</label><button id="visual"></button><select id="model" style="display:none"></select><input id="custom" maxlength="70" placeholder="Marque et modèle" hidden>
 <label class="pick">${icon('camera')} Photographier la plaque<input id="plateCam" type="file" accept="image/*" capture="environment"></label><div id="plates"></div></section>${d.used&&r?"</details>":""}
 ${d.used?"":prepPanels(d)}
 ${d.used?fleetForm(d)+parkForm(d):isRoad?roadForm(d):`<section class="card"><h2>État à l’arrivée</h2><div class="options">${levels.map(l=>`<label><input type="radio" name="level" value="${l}" ${d.level===l?'checked':''}><span>${l}</span></label>`).join('')}</div>
 <label class="field" for="notes">Observations</label><textarea id="notes" placeholder="Taches, rayures, zones à traiter…">${esc(d.notes)}</textarea></section>`}
 <section class="card"><h2>Photos de l’intervention</h2>${!d.used?`<div class="row"><img alt="" width="44" src="logos/odis.svg"><strong>Diagnostic ODIS</strong></div><label class="pick">${icon("camera")} Photographier ODIS ou un autre logiciel<input id="screenCam" type="file" accept="image/*" capture="environment"></label><p class="hint">Indique le contrôle et sa date dans la légende.</p>`:""}<div class="stages">${[['arrival','À l’arrivée'],['finish','Fin de préparation']].map(([id,title])=>`<div><h3>${title}</h3><div class="row"><label class="pick">${icon('camera')} Photo<input id="${id}Cam" type="file" accept="image/*" capture="environment"></label><label class="pick">Galerie<input id="${id}Album" type="file" accept="image/*" multiple></label></div><div id="${id}Pics"></div></div>`).join('')}</div>
 <h3>Autres photos</h3><div class="row"><label class="pick">${icon('camera')} Photo<input id="cam" type="file" accept="image/*" capture="environment"></label><label class="pick">Galerie<input id="album" type="file" accept="image/*" multiple></label></div><div id="pics"></div></section>
 <section class="card" ${isRoad||d.used?"hidden":""}><h2>Matériel et produits</h2>${gear.map(g=>`<label class="check"><input type="checkbox" value="${g}" ${d.tools.includes(g)?'checked':''}>${g}</label>`).join('')}
 <label class="field" for="other">Autres produits ou outils</label><input id="other" value="${esc(d.other)}"></section>
 <div class="dock"><small id="draftState" role="status"></small><button class="primary" id="save">Enregistrer la fiche</button></div>${r?'<button class="danger" id="del">Supprimer cette fiche</button><button class="danger" id="removeVehicle">Supprimer le dossier du véhicule</button>':''}`;
 $('#back').onclick=back;
 if(dossier&&r&&!group){
  const history=document.createElement('button');history.className='secondary';history.textContent='Historique du véhicule';
  history.onclick=async()=>{if(await keepDraft())historyPage(key(r.plate))};
  $('#del').before(history)
 }
 bindIdentifiers();vehiclePicker(d.model);
 if(d.used)parkSetup(d,!r&&!resume,resume,startCare);if(!d.used){bindPrep(legacy||resume?.roadOpen);(d.checks||[]).forEach(addCheck);$("#addCheck").onclick=()=>{dirty=true;addCheck()}}
 app.oninput=()=>{if(draft)dirty=true};
 $('#save').onclick=save;
 if(r)$('#removeVehicle').onclick=()=>removeVehicle(r);
 if(r)$('#del').onclick=()=>trashOne(r);
 for(const id of ['plateCam','cam','album','arrivalCam','arrivalAlbum','finishCam','finishAlbum',...($('#orders')?['orderCam','orderAlbum']:[]),...(!d.used?['screenCam']:[])])$('#'+id).onchange=async e=>{
 const input=e.target,start=d.photos.length;dirty=true;busy=true;$('#save').disabled=true;
 try{for(const f of input.files){if(!f.type.startsWith('image/')||f.type.includes('svg'))continue;
 const bitmap=await createImageBitmap(f);bitmap.close();
 d.photos.push({time:Date.now(),kind:id.startsWith('arrival')?'Avant':id.startsWith('finish')?'Après':id.startsWith('order')?orderKind:id==='plateCam'?'Plaque':id==='screenCam'?'Logiciel':isRoad?'Réception':d.used?'Véhicule':'Détail',blob:f,note:''})}}
 catch{alert('Photo illisible. Essaie une image JPEG ou PNG.')}
 finally{busy=false;$('#save').disabled=false;input.value='';photos();writeDraft();if(id.startsWith('order')&&d.photos[start])scanOrder(d.photos[start])}
 };
 photos();if(resume)restoreView(resume)
}
function photos(){
 urls.forEach(u=>URL.revokeObjectURL(u));urls=[];$('#plates').replaceChildren();$('#pics').replaceChildren();$('#arrivalPics').replaceChildren();$('#finishPics').replaceChildren();$('#orders')?.replaceChildren();
 for(const p of draft.photos){
 const el=document.createElement('div'),u=url(p.blob);el.className='photo';
 el.innerHTML=`<button style="width:100%" aria-label="Agrandir"><img src="${u}" alt="${p.kind}"></button><div class="bar"><small>Ajoutée le ${date(p.time)}</small><button aria-label="Retirer">${icon('trash')}</button></div>
 <select aria-label="Catégorie">${kinds.filter(k=>k!==orderKind||$('#orders')).map(k=>'<option '+(p.kind===k?'selected':'')+'>'+k+'</option>').join('')}</select><input style="margin-top:8px" placeholder="Légende de la photo" value="${esc(p.note)}">`;
 el.querySelector('input').oninput=e=>p.note=e.target.value;
 el.querySelector('select').onchange=e=>{p.kind=e.target.value;if(p.kind===orderKind)$('.client').open=true;dirty=true;photos()};
 el.querySelector('.bar button').onclick=()=>{if(confirm('Retirer cette photo ?')){dirty=true;draft.photos=draft.photos.filter(x=>x!==p);photos()}};
 el.querySelector('button').onclick=()=>show(`<img src="${u}" alt=""><p>${esc(p.note)}</p>`);
 if(p.kind===orderKind&&$('#orders')){
  const btn=document.createElement('button');btn.className='secondary reread';btn.innerHTML=icon('scan')+' Relire cette page';btn.onclick=()=>scanOrder(p);el.append(btn)
 }
 $(p.kind===orderKind&&$('#orders')?'#orders':p.kind==='Plaque'?'#plates':p.kind==='Avant'?'#arrivalPics':p.kind==='Après'?'#finishPics':'#pics').append(el)
 }
}
async function save(){
 if(busy)return;
 const vin=key($('#vin').value);
 if($('#vin').value.trim()&&!validVin(vin)){
  if($('.vehicleDetail'))$('.vehicleDetail').open=true;
  toast('VIN attendu · 17 caractères sans I, O ni Q');$('#vin').focus();return
 }
 const plate=$('#plate').value.trim().toUpperCase()||vin;
 if($('#orders'))draft.client=readClient();
 if(!key(plate)){if($('.vehicleDetail'))$('.vehicleDetail').open=true;toast('Indique la plaque ou le VIN');$('#plate').focus();return}
 if(draft.used){
  if(records.some(r=>r.used&&fleetOf(r)===fleetOf(draft)&&r.id!==draft.id&&(key(r.plate)===key(plate)||vin&&vehicleVin(r)===vin))){
   if($('.vehicleDetail'))$('.vehicleDetail').open=true;
   toast('Véhicule déjà présent. Vérifie aussi les sorties de stock.');$('#plate').focus();return
  }
  if(!validatePark(draft))return
 }
 if(!draft.used&&hasRoad()){
 const data=roadData();
 if(!data.received||data.checks.some(c=>!c.date)){$('#roadTab').click();toast('Complète les dates de réception et de contrôle');return}
 Object.assign(draft,data)
 }
 Object.assign(draft,{plate,vin,...fields()});
 busy=true;
 const at=Date.now(),created=createdAt(draft);
 const saved={...(draft.used?parkRecord(draft):draft),createdAt:created,modifiedAt:at,editDays:[...new Set([...(Array.isArray(draft.editDays)?draft.editDays:[]),localDay(modifiedAt(draft)),localDay(at)])]};try{await finishRecord(saved);await load();query='';if(saved.used||dossier||!group){parkFilter='all';if(saved.used&&!careMode())archived=!!saved.outOfStock;home()}else historyPage(key(plate));toast('Fiche enregistrée');autoCopy([saved]);navigator.storage?.persist?.().catch(()=>{})}
 catch{alert('Enregistrement impossible. Vérifie l’espace libre avant de réessayer.')}finally{busy=false}
}
function show(html){modal.innerHTML=html+'<button class="secondary" id="close">Fermer</button>';$('#close').onclick=()=>modal.close();modal.showModal()}
function backup(){
 if(busy||dirty){toast('Enregistre d’abord la fiche');return}
 show(`<section id="folder"></section><h2>Sauvegarde locale</h2><p>${records.length} fiche(s) sur cet appareil. La corbeille et les brouillons restent locaux et ne sont pas inclus dans le ZIP.</p><p class="hint">Effacer les données du site efface aussi les dossiers. Télécharge régulièrement une copie ZIP. Elle contient les coordonnées clients, ordres de réparation, photos, VIN et plaques en clair. Conserve-la dans un dossier privé du téléphone.</p>
 <button class="primary" id="export" ${records.length?'':'disabled'}>Télécharger la sauvegarde</button>
 <label class="pick">Restaurer un fichier ZIP<input type="file" id="import" accept=".zip"></label><p class="hint">Seules les fiches Audi sont importées. Les fiches déjà présentes seront conservées.</p><p id="result"></p>`);
 folderUI();
 $('#export').onclick=async e=>{
 const btn=e.target;btn.disabled=true;const result=$('#result');result.textContent='Création du fichier…';
 try{
 const files={},meta=[];let i=0;
 for(const r of records){
 const photos=[];
 for(const p of r.photos){const file='Maxxx-Autos/'+key(r.plate)+'_photos/'+(++i)+'.'+(p.blob.type.split('/')[1].replace(/[^a-z0-9]/gi,'')||'jpg');files[file]=new Uint8Array(await p.blob.arrayBuffer());photos.push({kind:p.kind,time:p.time,note:p.note,file,type:p.blob.type})}
 meta.push({...r,photos})
 }
 files['atelier.json']=fflate.strToU8(JSON.stringify(meta,null,2));
 const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([fflate.zipSync(files,{level:0})],{type:'application/zip'}));a.download='Maxxx-Autos-'+new Date().toISOString().slice(0,10)+'.zip';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),60000);result.textContent='Téléchargement demandé. Vérifie le fichier dans Téléchargements.'
 }catch{result.textContent='Export impossible. Vérifie l’espace disponible.'}finally{btn.disabled=false}
 };
 $('#import').onchange=async e=>{
 const f=e.target.files[0];if(!f)return;
 try{
 const files=fflate.unzipSync(new Uint8Array(await f.arrayBuffer()));
 const data=JSON.parse(fflate.strFromU8(files['atelier.json']));
 const add=data.filter(r=>/^Audi(?: |$)/i.test(r.model)&&!records.some(x=>x.id===r.id)).map(r=>{
 if(r.vin&&!validVin(r.vin)||r.client&&Object.values(r.client).some(v=>typeof v!=='string'))throw Error();
 if(r.used&&(!Array.isArray(r.readings)||!Array.isArray(r.washes)||r.readings.some(x=>!validFaults(x)||typeof x.at!=='string'||typeof x.notes!=='string'||![0,1,2].includes(x.drive))||r.washes.some(x=>!Array.isArray(x.tasks)||typeof x.at!=='string'||typeof x.notes!=='string')))throw Error();
 if((r.road||r.received)&&(!Array.isArray(r.checks)||!Array.isArray(r.defects)||typeof r.received!=='string'))throw Error();
 if(!/^[a-f0-9-]{36}$/.test(r.id)||!key(r.plate)||typeof r.model!=='string'||!Number.isFinite(r.time)||!Array.isArray(r.tools))throw Error();
 return {...r,photos:r.photos.map(p=>{
 if(!Number.isFinite(p.time)||!files[p.file]||!kinds.includes(p.kind)||!/^image\/[a-z0-9.+-]+$/i.test(p.type)||p.type.includes('svg'))throw Error();
 return {...p,blob:new Blob([files[p.file]],{type:p.type})}
 })}
 });
 if(!add.length){$('#result').textContent='Aucune nouvelle fiche.';return}
 if(!confirm('Ajouter '+add.length+' fiche(s) au garage ?'))return;
 await store('readwrite',s=>{for(const r of add)s.add(r)});await load();modal.close();home();toast('Sauvegarde restaurée');autoCopy(add)
 }catch{$('#result').textContent='Restauration impossible. Vérifie le ZIP et l’espace disponible.'}
 }
}
window.addEventListener('beforeunload',e=>{if(dirty&&(busy||saveTimer||!pending.some(x=>x.id===draft?.id))){writeDraft();e.preventDefault();e.returnValue=true}});
setTimeout(()=>$('#intro')?.remove(),2200);
init();
if(location.protocol!=='file:'&&'serviceWorker' in navigator)navigator.serviceWorker.register('./sw.js').catch(()=>toast('Mode hors connexion indisponible'));

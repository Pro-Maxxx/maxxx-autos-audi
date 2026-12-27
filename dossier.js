'use strict';
let dossier=true;
const orderKind='Ordre de réparation';
const validVin=v=>/^[A-HJ-NPR-Z0-9]{17}$/.test(v);
function vehicleVin(r){
 return r.vin || (validVin(key(r.plate))?key(r.plate):'')
}
function matchesVehicle(r){
 return [r.plate,vehicleVin(r),r.model].some(v=>key(v).includes(key(query)))
}
function identifiers(r){
 const vin=vehicleVin(r);
 const plate=vin&&key(r.plate)===vin?'':r.plate;
 return `<p class="hint">Renseigne la plaque, le VIN ou les deux.</p>
 <label class="field" for="plate">Immatriculation</label>
 <div class="ident"><input id="plate" autocomplete="off" maxlength="24" autocapitalize="characters" spellcheck="false" placeholder="AB-123-CD" value="${esc(plate)}"><button id="scanPlate" aria-label="Scanner la plaque">${icon('scan')} Plaque</button></div>
 <label class="field" for="vin">Numéro de série (VIN)</label>
 <div class="ident"><input id="vin" autocomplete="off" maxlength="32" autocapitalize="characters" spellcheck="false" placeholder="17 caractères" value="${esc(vin)}"><button id="scanVin" aria-label="Scanner le VIN">${icon('scan')} VIN</button></div>
 <small id="vinCount"></small>`
}
function updateVinCount(){
 const vin=$('#vin');
 const v=key(vin.value);$('#vinCount').textContent=v? v.length+' / 17'+(validVin(v)?' ✓':' · sans I, O ni Q'):'';
}
function bindIdentifiers(){
 const vin=$('#vin');updateVinCount();
 $('#scanPlate').onclick=()=>openScanner($('#plate'),false);
 $('#scanVin').onclick=()=>openScanner(vin,true);
 $('#plate').oninput=knownVehicle;
 vin.oninput=e=>{updateVinCount();knownVehicle(e)};
}
const clientFields=[
 ['clientName','Nom et prénom ou société','text'],
 ['phone','Téléphone','tel'],['email','E-mail','email'],
 ['address','Adresse','text'],['orderNumber','N° d’ordre de réparation','text'],
 ['due','Date de restitution prévue','date']
];
function clientForm(d){
 const c=d.client||{};
 return `<details class="card client" ${dossier?'open':''}><summary>Dossier Prépa</summary>
 <label class="secondary orderShortcut" for="orderCam">${icon("scan")} Scanner l’ordre de réparation</label>
 ${clientFields.map(([id,label,type])=>`<label class="field" for="${id}">${label}</label><input id="${id}" type="${type}" autocomplete="off" value="${esc(c[id])}">`).join('')}
 <label class="field" for="requests">Demandes du client</label><textarea id="requests" placeholder="Travaux demandés, consignes…">${esc(c.requests)}</textarea>
 <h3>Ordre de réparation</h3><p class="hint">Photographie la première page de face pour préremplir le dossier sur cet appareil.</p>
 <div class="row"><label class="pick">${icon('camera')} Photo OR<input id="orderCam" type="file" accept="image/*" capture="environment"></label><label class="pick">Galerie<input id="orderAlbum" type="file" accept="image/*" multiple></label></div>
 <small>Lecture automatique de la première photo ajoutée. Utilise « Relire cette page » pour les autres. Ces photos restent dans la fiche et sa sauvegarde ZIP.</small><div id="orders"></div></details>`
}
function readClient(){
 return Object.fromEntries([...clientFields.map(f=>f[0]),'requests'].map(id=>[id,$('#'+id).value.trim()]))
}
function dossierList(){
 const rows=records.filter(r=>!r.used&&(matchesVehicle(r)||['clientName','phone','orderNumber'].some(k=>key(r.client?.[k]||'').includes(key(query)))));
 $('#list').innerHTML=rows.length?'':`<div class="empty">${icon('car')}<h2>${query?'Aucun résultat':'Aucun dossier'}</h2><p class="hint">Chaque préparation apparaît ici avec son client et son ordre de réparation.</p></div>`;
 for(const r of rows){
  const c=r.client||{},pages=r.photos.filter(p=>p.kind===orderKind).length;
  item($('#list'),r,c.clientName||r.plate,[c.clientName?r.plate:'',r.model,r.received?r.stage:'','Créé le '+date(r.time)+(r.modifiedAt?' · Modifié le '+date(modifiedAt(r)):' · Modification inconnue')].filter(Boolean).join(' · ')+'<br>'+(c.orderNumber||'Ordre de réparation')+' · '+(pages?pages+(pages===1?' photo':' photos'):'Sans photo'),()=>edit(r),true)
 }
}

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
 ['due','Sortie prévue','date'],['dueTime','Heure de sortie','time'],
 ['issued','OR établi le','date'],['issuedTime','Heure de réception','time'],['advisor','Conseiller réceptionnaire','text'],
 ['customerNo','N° client','text'],['stockNo','N° de cession VO','text'],['former','Ancien client','text'],['nextClient','Nouveau client','text'],
 ['versionOR','Version / motorisation','text'],['modelCode','Code modèle','text'],['kmOR','Kilométrage','text'],['firstReg','Mise en circulation','date'],
 ['paint','Couleur','text'],['engineCode','Code moteur','text'],['inspection','Contrôle technique','date'],['contractOR','Contrat','text'],
 ['transportOR','Solution de transport','text'],['agreementOR','N° d’accord','text'],['dissOR','Dossier DISS','text'],['elsaOR','Dossier Elsa Pro','text'],
 ['fuelOR','Carburant à la réception','text'],['damageOR','Dégâts et emplacement','text'],['estimateOR','Montant estimé','text']
];
function clientForm(d){
 const c=d.client||{};
 return `<details class="card client" ${dossier?'open':''}><summary>Dossier Prépa</summary>
 <label class="secondary orderShortcut" for="orderCam">${icon("scan")} Scanner l’ordre de réparation</label>
 <label class="secondary orderShortcut" for="orderAlbum">Importer une photo ou une capture</label>
 ${orBlocks(c)}
 <h3>Ordre de réparation</h3><p class="hint">Photographie la première page de face pour préremplir le dossier sur cet appareil.</p>
 <div class="row"><label class="pick">${icon('camera')} Photo OR<input id="orderCam" type="file" accept="image/*" capture="environment"></label><label class="pick">Galerie<input id="orderAlbum" type="file" accept="image/*" multiple></label></div>
 <small>Lecture automatique de la première photo ajoutée. Utilise « Relire cette page » pour les autres. Ces photos restent dans la fiche et sa sauvegarde ZIP.</small><div id="orders"></div></details>`
}
function readClient(){
 return Object.fromEntries([...clientFields.map(f=>f[0]),...orChecks.map(f=>f[0]),'requests'].map(id=>[id,$('#'+id).value.trim()]))
}
function dossierList(){
 const rows=records.filter(r=>!r.used&&(matchesVehicle(r)||['clientName','phone','orderNumber'].some(k=>key(r.client?.[k]||'').includes(key(query)))));
 $('#list').innerHTML=rows.length?'':`<div class="empty">${icon('car')}<h2>${query?'Aucun résultat':'Aucun dossier'}</h2><p class="hint">Chaque préparation apparaît ici avec son client et son ordre de réparation.</p></div>`;
 for(const r of rows){
  const c=r.client||{},pages=r.photos.filter(p=>p.kind===orderKind).length;
  item($('#list'),r,c.clientName||r.plate,[c.clientName?r.plate:'',r.model,r.received?r.stage:'','Créé le '+date(r.time)+(r.modifiedAt?' · Modifié le '+date(modifiedAt(r)):' · Modification inconnue')].filter(Boolean).join(' · ')+'<br>'+(c.orderNumber||'Ordre de réparation')+' · '+(pages?pages+(pages===1?' photo':' photos'):'Sans photo'),()=>edit(r),true)
 }
}

function orBlocks(c){
 const [name,phone,email,address,num,due,time,issued,at,advisor,no,stock,old,next,...extra]=clientFields;
 function line([id,label,type]){
  return '<label class="field" for="'+id+'">'+label+'</label><input id="'+id+'" type="'+type+'" autocomplete="off" value="'+esc(c[id])+'">'
 }
 const group=(title,fields,open=false)=>'<details class="orBlock" '+(open?'open':'')+'><summary>'+title+'</summary><div class="orGrid">'+fields.map(line).join('')+'</div></details>';
 return group('Ordre de réparation',[num,advisor,issued,at,due,time],true)+
 group('Coordonnées du client',[name,no,phone,email,address,stock,old,next],true)+
 group('Informations du véhicule',extra.slice(0,8),true)+
 '<label class="field" for="requests">Travaux demandés</label><textarea rows="5" id="requests" placeholder="Une intervention par ligne…">'+esc(c.requests)+'</textarea>'+
 group('Transport et accords',extra.slice(8,12))+
 group('Observations à la réception',extra.slice(12))+
 '<details class="orBlock"><summary>Contrôles à la réception</summary>'+orChecks.map(([id,text])=>'<label class="orCheck">'+text+'<select id="'+id+'">'+['Non vérifié','Bon','Accord client','À prévoir'].map(v=>'<option '+(c[id]===v?'selected':'')+'>'+v+'</option>').join('')+'</select></label>').join('')+'</details>'
}
const orChecks=['Pneus avant','Pneus arrière','Balais avant','Pare-brise','Tapis de sol','Bidon d’huile','Lave-glace','Contrôle technique'].map((v,i)=>['orCheck'+i,v]);

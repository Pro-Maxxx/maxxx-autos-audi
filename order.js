'use strict';
// Preserve spelling and accents in the values, normalize only for label matching.
function parseOrder(text){
 const lines=text.split(/\r?\n/).map(s=>s.trim().replace(/\s+/g,' ')).filter(Boolean);
 const result={},fold=s=>s.normalize('NFD').replace(/\p{M}/gu,'').toUpperCase();
 const labels=/\s+(?:TEL(?:EPHONE)?\.?|MOBILE|PORTABLE|E-?MAIL|COURRIEL|ADRESSE|IMMATRICULATION|VIN|N° CLIENT|DATE|KILOMETRAGE|MARQUE|MODELE|FAX|CONSEILLER)\s*[:=]/;
 const client=/^(?:NOM(?: ET PRENOM)?(?: DU)? CLIENT|CLIENT(?: FINAL)?|PROPRIETAIRE|RAISON SOCIALE|SOCIETE CLIENT|DESTINATAIRE|NOM ET PRENOM|NOM)\b\s*[:=|-]?\s*/;
 const order=/(?:^|\s)(?:N[°ºO.]?\s*(?:D['’ ]?)?)?(?:ORDRE DE REPARATION|O\.?\s*R\b\.?)(?:\s*(?:N[°ºO.]|NUMERO))?\s*[:#=-]?\s*([A-Z0-9][A-Z0-9./-]{1,28})/;
 let inClient=false;
 for(let i=0;i<lines.length;i++){
  const line=lines[i],s=fold(line),next=lines[i+1]||'';
  const or=s.match(order)||(/(?:ORDRE DE REPARATION|O\.?R\.?)(?:\s*N[°ºO.])?\s*[:=-]?$/.test(s)&&fold(next).match(/^([A-Z0-9./-]{3,25})$/));
  if(or&&/\d/.test(or[1]))result.orderNumber??=or[1].replace(/[./-]+$/,'');
  const plate=s.match(/\b([A-Z]{2})[ .-]?(\d{3})[ .-]?([A-Z]{2})\b/);
  if(plate)result.plate??=plate.slice(1).join('-');
  const vin=s.match(/\b[A-Z0-9]{17}\b/g)?.find(v=>/[A-Z]/.test(v)&&/\d/.test(v));
  if(vin&&(/VIN|CHASSIS|SERIE|IDENTIFICATION/.test(s)||validVin(vin)))result.vin??=readIdentifier(vin,true).code;
  if(/^(?:VEHICULE|TRAVAUX|INTERVENTIONS?|ATELIER|FACTURATION|CONCESSION|REPARATEUR|CONSEILLER|GARAGE|IMMATRICULATION)\b/.test(s))inClient=false;
  if(/^(?:M\.|MME|MONSIEUR|MADAME|MLLE)\s+\p{L}/u.test(s)){
   inClient=true;
   result.clientName??=line.split(/\s+(?:Tél|Tel|Mobile|Email|Adresse)\s*:/i)[0]
  }
  const name=s.match(client);
  if(name&&!/^(?:CLIENT\s*(?:N[°O]|CODE)|NOM (?:DU )?(?:CONSEILLER|RECEPTIONNAIRE))/.test(s)){
   inClient=true;
   const val=line.slice(name[0].length)||next;
   if(/\p{L}/u.test(val)&&!/^(\d+$|ADRESSE|TEL|EMAIL|IMMATRICULATION|VEHICULE|NOM|VIN|N°)/.test(fold(val))) {
    const end=fold(val).search(labels);
    result.clientName??=val.slice(0,end<0?undefined:end).trim()
   }
  }
  if(/\b(?:COORDONNEES CLIENT|INFORMATIONS CLIENT|CLIENT N°|CODE CLIENT)\b/.test(s))inClient=true;
  const explicit=/\b(?:TEL(?:EPHONE)?\.?|MOBILE|PORTABLE|E-?MAIL|COURRIEL|ADRESSE)\s+(?:DU )?CLIENT\b/.test(s);
  if(!inClient&&!explicit)continue;
  const phone=s.match(/(?:\+33\s*(?:\(0\))?|0)[1-9](?:[ .-]?\d){8}(?!\d)/);
  if(phone&&(/TEL|PORTABLE|MOBILE|GSM/.test(s)||s.startsWith(phone[0])))result.phone??=phone[0];
  const mail=line.match(/[\w.+-]+@[\w.-]+\.[a-z]{2,}/i);
  if(mail)result.email??=mail[0];
  const addr=s.match(/^ADRESSE(?: (?:DU )?CLIENT)?\s*[:=-]?\s*/);
  if(addr||/^\d{1,4}[ ,]+(?:BIS |TER )?(?:RUE|AVENUE|BD|BOULEVARD|PLACE|ROUTE|IMPASSE|CHEMIN|ALLEE)\b/.test(s)){
   const value=line.slice(addr?.[0].length||0)||next;
   const end=fold(value).search(labels);
   result.address??=value.slice(0,end<0?undefined:end).trim()+(/^\d{5}\s+\p{L}/u.test(next)&&value!==next?' '+next:'')
  }
 }
 return result
}
function reviewOrder(values,text){
 const fields=[['orderNumber','N° d’OR'],['plate','Immatriculation'],['vin','VIN'],...clientFields.slice(0,4)];
 const found=fields.filter(([id])=>values[id]);
 $('#orderStatus').textContent=found.length?'Compare les valeurs avec la photo. Seules les cases cochées seront appliquées.':'Aucun champ reconnu. Essaie une photo nette, prise de face, ou complète la fiche à la main.';
 $('#suggestions').innerHTML=found.map(([id,label])=>{
  const old=$('#'+id).value.trim();
  return '<div class="suggest"><label><input type="checkbox" '+(!old?'checked':'')+'>'+label+'</label><input id="or_'+id+'" aria-label="'+label+'" value="'+esc(values[id])+'" autocomplete="off">'+(old?'<small>Déjà saisi · '+esc(old)+'</small>':'')+'</div>'
 }).join('')+'<details><summary>Texte lu sur la photo</summary><pre>'+esc(text)+'</pre></details>';
 if(!found.length)return;
 const apply=$('#applyOrder');
 apply.hidden=false;
 apply.onclick=()=>{
  const selected=found.filter(([id])=>$('#or_'+id).parentNode.querySelector('[type=checkbox]').checked);
  if(!selected.length){$('#orderStatus').textContent='Coche au moins un champ à utiliser.';modal.scrollTop=0;return}
  for(const [id] of selected){
   const el=$('#or_'+id);
   el.setCustomValidity(!el.value.trim()?'Complète ou décoche ce champ.':id==='vin'&&!validVin(key(el.value))?'Vérifie les 17 caractères du VIN.':'');
   if(!el.reportValidity())return
  }
  for(const [id] of selected){
   const target=$('#'+id),val=$('#or_'+id).value.trim();
   target.value=id==='vin'?key(val):val;
   if(id==='vin')updateVinCount();dirty=true
  }
  scheduleDraft();modal.close();toast('Dossier prérempli · Pense à enregistrer la fiche')
 }
}
async function scanOrder(photo){
 if(modal.open||busy)return;
 const preview=URL.createObjectURL(photo.blob);
 modal.innerHTML='<div id="orderReview"><div class="bar"><h2>Lecture de l’OR</h2><button id="leaveOrder">Fermer</button></div><p id="orderStatus" role="status">Lecture sur cet appareil…</p><details><summary>Voir la photo</summary><div class="orderZoom"><img alt="Ordre de réparation" src="'+preview+'"></div></details><div id="suggestions"></div><button hidden class="primary" id="applyOrder">Remplir le dossier</button></div>';
 let worker,ended=false,timeout;
 function stop(){ended=true;clearTimeout(timeout);worker?.terminate();worker=null}
 modal.addEventListener('close',()=>{stop();URL.revokeObjectURL(preview);modal.replaceChildren()},{once:true});
 $('#leaveOrder').onclick=()=>modal.close();
 modal.showModal();modal.scrollTop=0;
 function fail(){if(!ended){stop();$('#orderStatus').textContent='Lecture impossible. La photo reste dans la fiche. Réessaie ou saisis les informations à la main.'}}
 timeout=setTimeout(fail,60000);
 try{
  const root=new URL('ocr/',document.baseURI).href;
  const engine=await Tesseract.createWorker('fra',1,{workerPath:root+'worker.min.js',corePath:root+'tesseract-core-lstm.wasm.js',langPath:root,gzip:false,workerBlobURL:false,cacheMethod:'none',errorHandler:fail});
  if(ended){engine.terminate();return}
  worker=engine;
  const bitmap=await createImageBitmap(photo.blob);
  const c=document.createElement('canvas'),scale=Math.min(1.5,2600/Math.max(bitmap.width,bitmap.height));
  c.width=Math.round(bitmap.width*scale);c.height=Math.round(bitmap.height*scale);
  c.getContext('2d').drawImage(bitmap,0,0,c.width,c.height);bitmap.close();
  if(ended)return;
  await worker.setParameters({tessedit_pageseg_mode:'6',user_defined_dpi:'300'});
  const {data}=await worker.recognize(c);
  if(!ended){reviewOrder(parseOrder(data.text),data.text);stop()}
 }catch{fail()}
}

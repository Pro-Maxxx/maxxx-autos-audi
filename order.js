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
 const fields=[['orderNumber','N° d’OR'],['plate','Immatriculation'],['vin','VIN'],['model','Modèle Audi'],...clientFields.filter(([id])=>id!=='orderNumber'),['requests','Travaux demandés','textarea']];
 const found=fields.filter(([id])=>values[id]);
 $('#orderStatus').textContent=found.length?'Compare avec la photo. Corrige et coche les champs à vérifier. Les valeurs déjà saisies restent décochées.':'Aucun champ reconnu. Essaie une photo nette, prise de face, ou complète la fiche à la main.';
 const box=$('#suggestions');
 box.innerHTML=found.map(([id,label,type])=>{
  const old=id==='model'?selectedModel().replace(/^Audi\s*/,''):$('#'+id).value.trim();
  const verify=values.uncertain?.has(id);
  const props=' id="or_'+id+'" aria-label="'+label+'" autocomplete="off"';
  const input=type==='textarea'?'<textarea rows="5"'+props+'>'+esc(values[id])+'</textarea>':'<input '+props+' type="'+(type||'text')+'" value="'+esc(values[id])+'">';
  return '<div class="suggest"><label><input type="checkbox" '+(!old&&!verify?'checked':'')+'>'+label+'</label>'+input+(verify?'<small>À vérifier sur l’original</small>':'')+(old?'<small>Déjà saisi · '+esc(old)+'</small>':'')+'</div>'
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
   if(id==='model')vehiclePicker('Audi '+val.replace(/^Audi\s+/i,''));
   else target.value=id==='vin'?key(val):val;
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
  const zone=locateAudiForm(bitmap);
  if(zone){
   const parts=await readAudiForm(bitmap,worker,zone);
   bitmap.close();
   if(!ended){const fields=extractForm(parts);reviewOrder(fields,Object.values(parts).join('\n'));stop()}
   return
  }
  const c=document.createElement('canvas'),scale=Math.min(3,3000/Math.max(bitmap.width,bitmap.height));
  c.width=Math.round(bitmap.width*scale);c.height=Math.round(bitmap.height*scale);
  c.getContext('2d').drawImage(bitmap,0,0,c.width,c.height);bitmap.close();
  if(ended)return;
  await worker.setParameters({tessedit_pageseg_mode:'6',user_defined_dpi:'300'});
  const {data}=await worker.recognize(c);
  if(!ended){
   const fields=parseOrder(data.text);
   for(const line of data.text.split('\n')){
    if(/sortie pr.vue|restitution/i.test(line))fields.due=dateOR(line);
    if(/mod.le|audi/i.test(line))fields.model??=line.toUpperCase().match(/\b(?:RS ?[1-9]|SQ[1-9]|[QASR][1-9]|TT)\b/)?.[0];
    const km=line.match(/\bKMS?\s*[:.]?\s*(\d[\d ]{0,7})\b/i);
    if(km)fields.kmOR=km[1].replaceAll(' ','')
   }
   fields.uncertain=new Set(['vin','clientName','phone','email','address']);
   reviewOrder(fields,data.text);stop()
  }
 }catch{fail()}
}
function locateAudiForm(image){
 const c=document.createElement('canvas'),s=Math.min(1,1000/image.width);
 const w=c.width=Math.round(image.width*s),h=c.height=Math.round(image.height*s);
 const ctx=c.getContext('2d');ctx.drawImage(image,0,0,w,h);
 const a=ctx.getImageData(0,0,w,h).data,lines=[];
 for(let y=4;y<h-4;y++){
  let first=w,last=0,n=0;
  for(let x=0;x<w;x++){
   const k=4*(y*w+x)+1;
   if(a[k]<213&&a[k]+26<Math.max(a[k-12*w],a[k+12*w])){first=Math.min(x,first);last=x;n++}
  }
  if(n>w*.41){
   const prev=lines.at(-1),line={y,n,first,last};
   if(prev&&y-prev.y<5){if(n>prev.n)lines[lines.length-1]=line}else lines.push(line)
  }
 }
 for(const top of lines){
  const width=top.last-top.first;
  const mid=lines.find(l=>Math.abs((l.y-top.y)/width-.153)<.016);
  const end=lines.find(l=>Math.abs((l.y-top.y)/width-.247)<.022);
  if(mid&&end&&top.y>width*.09)return {x:top.first/s,y:top.y/s,w:width/s,h:(mid.y-top.y)/s,bottom:end.y/s}
 }
 return null
}
function formCrop(image,x,y,w,h){
 const c=document.createElement('canvas'),k=Math.min(5,3000/image.width);
 c.width=Math.round(w*k);c.height=Math.round(h*k);
 const ctx=c.getContext('2d');ctx.fillStyle='white';ctx.fillRect(0,0,c.width,c.height);
 ctx.filter='grayscale(1) contrast(142%)';ctx.imageSmoothingQuality='high';
 ctx.drawImage(image,x,y,w,h,0,0,c.width,c.height);
 return c
}
async function readAudiForm(image,engine,zone){
 const {x,y,w,h,bottom}=zone;
 const read=async(a,b,c,d,mode=6)=>{
  await engine.setParameters({tessedit_pageseg_mode:String(mode),user_defined_dpi:'300'});
  return (await engine.recognize(formCrop(image,x+w*a,y+h*b,w*c,h*d))).data.text.trim()
 };
 const header=await read(.25,-.4,.74,.38);
 const client=await read(-.002,.025,.48,.95);
 const vehicle=await read(.49,.025,.50,.95);
 const jobs=await read(.38,(bottom-y)/h+.025,.607,Math.min(3.9,(image.height-bottom)/h),6);
 const registration=await read(.645,.56,.11,.15,7);
 const inspectionDate=await read(.89,.71,.103,.15,7);
 const workLines=[];
 if(image.width<1200){
  for(let i=0;i<4;i++)workLines.push(await read(.38,(bottom-y)/h+.016+i*.141,.606,.142,7))
 }
 const names=await read(.003,.14,.45,.43);
 const modelLine=await read(.694,.14,.245,.14,7);
 const opening=await read(-.005,-.405,1.012,.394);
 const ref=await read(.265,-.395,.412,.23,7);
 await engine.setParameters({tessedit_char_whitelist:'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789'});
 const vinA=await read(.57,.28,.228,.15,7);
 const vinB=await read(.565,.29,.228,.15,7);
 return {header,client,vehicle,jobs,registration,inspectionDate,workLines,names,modelLine,opening,ref,vinA,vinB}
}
function dateOR(text){
 const m=text?.match(/\b(\d{2})[./-]?(\d{2})[./-]?(20\d\d|19\d\d)\b/);
 if(!m)return '';
 const iso=m[3]+'-'+m[2]+'-'+m[1],t=Date.parse(iso);
 return Number.isFinite(t)&&new Date(t).toISOString().startsWith(iso)?iso:''
}
function extractForm({header,client,vehicle,jobs,registration,inspectionDate,workLines,names,modelLine,opening,ref,vinA,vinB}){
 const result=parseOrder('Coordonnées client\n'+client);
 delete result.clientName;delete result.plate;delete result.vin;
 const get=(s,re)=>s.match(re)?.[1]?.trim()||'';
 const head=header.split('\n')[0],due=header.split('\n').at(-1);
 result.orderNumber=get(head,/paration\s*(?:N.?)?\s*[:#-]?\s*(\d[\d ]{3,11})/i).replaceAll(' ','')||parseOrder(ref).orderNumber;
 result.plate=parseOrder(vehicle).plate;
 result.due=dateOR(due);
 result.dueTime=get(due,/\b([01]\d[:h ][0-5]\d|2[0-3][:h ][0-5]\d)\b/).replace(/[h ]/,':');
 result.issued=dateOR(head);
 result.issuedTime=get(head,/\b([0-2]\d[:h][0-5]\d)\b/).replace('h',':');
 result.advisor=get(opening,/accueilli\s*pa?r\s*[:.]?\s*(.+?)(?:sortie|$)/im);
 result.customerNo=get(client.split('\n')[0],/\b(\d{4,12})\b/);
 result.stockNo=get(names,/\bVO[.: ]+([0-9]{3,})/i);
 result.former=get(names,/ANCIEN\s+CL\w*\s*[:.]?\s+(.+)$/im);
 result.nextClient=get(names,/NOUVEAU\s+CL\w*\s*[:.]?\s+(.+)$/im);
 const first=names.split('\n')[0];
 result.clientName=result.nextClient||(/CESS.*VO/i.test(first)?'':parseOrder(first).clientName||(/^[\p{L} .'-]{4,}$/u.test(first)?first:''));
 const v=vehicle.replace(/\n+/g,'\n');
 result.model=get(modelLine+' '+v,/\b((?:RS ?|SQ|Q|S|A|R)[1-9]|TT|e-tron)\b/i).toUpperCase();
 result.versionOR=result.model?modelLine:'';
 result.modelCode=get(v,/mod.le\s+([A-Z0-9]{4,9})\b/i);
 result.kmOR=get(v,/\b(?:K?MS|KM)\s*[:.]?\s*(\d[\d ]{0,7})\b/i).replaceAll(' ','');
 result.engineCode=get(v,/moteur\s*[:.]?\s*([A-Z0-9]{3,5})\b/i);
 result.paint=get(v,/\b((?:NOIR|BLANC|GRIS|ARGENT|ROUGE|BLEU|VERT|JAUNE|BEIGE|MARRON|ORANGE|VIOLET))\b/i);
 result.firstReg=dateOR(v.split('\n').find(l=>/circulation|culation/i.test(l)));
 if(result.firstReg!==dateOR(registration))result.firstReg="";
 result.inspection=dateOR(v.split('\n').find(l=>/tech/i.test(l)));
 if(result.inspection!==dateOR(inspectionDate))result.inspection="";
 result.vin=[vinA,vinB,parseOrder(vehicle).vin].filter(Boolean).map(s=>readIdentifier(s,true)).find(x=>x.ok)?.code;
 result.requests=jobs.split('\n').map(l=>l.trim()).filter(l=>l.length>2).map((line,i)=>{
  if(/^contr[oô]le\s+tec.{1,5}que$/i.test(line))return 'Contrôle technique';
  if(/^\d+\s+p[nm][eé]\s*[ul]s\s+(avant|arri.re)$/i.test(line))return line.replace(/^(\d+)\s+.+?\s+(avant|arri.re)$/i,'$1 pneus $2');
  const alt=workLines[i]||'';
  if(/[^ A-Z0-9éèàç.,+/'’-]/i.test(line)&&alt.length>line.length*.75&&/^[ A-Z0-9éèàç.,+/'’-]+$/i.test(alt))return alt;
  return line
 }).join('\n');
 result.uncertain=new Set(['clientName','customerNo','former','nextClient','advisor','email','phone','stockNo','versionOR','modelCode','firstReg','inspection','requests']);
 if(vinA!==vinB||!validVin(vinA))result.uncertain.add('vin');
 return result
}

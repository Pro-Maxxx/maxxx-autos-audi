'use strict';
function readIdentifier(raw,vin){
 let code=key(raw);
 if(vin){
  if(code.length===20&&code.startsWith('VIN'))code=code.slice(3);
  code=code.replace(/[OQ]/g,'0').replace(/I/g,'1');
  return {code,ok:/^[A-HJ-NPR-Z0-9]{17}$/.test(code)}
 }
 const fixed=code.replace(/^F(?=[A-Z]{2}\d{3}[A-Z]{2}$)/,'');
 if(fixed.length===7){
  const letters=s=>s.replace(/0/g,'O').replace(/1/g,'I').replace(/8/g,'B').replace(/5/g,'S').replace(/2/g,'Z');
  const middle=fixed.slice(2,5).replace(/[OQ]/g,'0').replace(/[IL]/g,'1').replace(/B/g,'8').replace(/S/g,'5').replace(/Z/g,'2');
  const result=letters(fixed.slice(0,2))+'-'+middle+'-'+letters(fixed.slice(-2));
  if(/^[A-Z]{2}-[0-9]{3}-[A-Z]{2}$/.test(result))return {code:result,ok:true}
 }
 return {code,ok:false}
}
function prepareScan(source,binary){
 const out=document.createElement('canvas'),scale=Math.min(3,1500/source.width);
 const w=Math.round(source.width*scale),h=Math.round(source.height*scale);
 out.width=w+36;out.height=h+36;
 const ctx=out.getContext('2d',{willReadFrequently:true});
 ctx.fillStyle='white';ctx.fillRect(0,0,out.width,out.height);
 ctx.drawImage(source,18,18,w,h);
 const pixels=ctx.getImageData(18,18,w,h),data=pixels.data,hist=new Uint32Array(256);
 for(let i=0;i<data.length;i+=4){const v=Math.round(data[i]*.299+data[i+1]*.587+data[i+2]*.114);data[i]=v;hist[v]++}
 function percentile(f){let n=w*h*f;for(let i=0;i<256;i++){n-=hist[i];if(n<=0)return i}return 255}
 const low=percentile(.04),high=percentile(.96),flip=percentile(.5)<(low+high)/2;
 for(let i=0;i<data.length;i+=4){
  let v=255*(data[i]-low)/Math.max(1,high-low);
  if(flip)v=255-v;
  if(binary)v=v<135?0:255;
  data[i]=data[i+1]=data[i+2]=v
 }
 ctx.putImageData(pixels,18,18);
 return out
}
function openScanner(target,isRoad){
 if(busy||modal.open)return;
 let vin=isRoad,stream=null,still=null,worker=null,active=true,reading=false,serial=0;
 modal.classList.add('scanning');
 modal.innerHTML=`<div class="bar"><h2>Scanner le véhicule</h2><button id="stopScan">Fermer</button></div>
 <div id="scanType"><button>Plaque</button><button>VIN</button></div>
 <p class="hint" id="guide"></p>
 <div id="finder"><video autoplay muted playsinline></video><canvas hidden></canvas><div id="aim"></div></div>
 <div id="adjust" hidden><label>Zoom<input id="magnify" type="range" min="0.5" max="4" step="0.05" value="1"></label><small>Fais glisser la photo pour centrer le texte.</small></div>
 <canvas id="sample" hidden></canvas><p class="hint" role="status" id="scanMsg"></p>
 <button class="primary" id="readNow" disabled>${icon('camera')} Lire le numéro</button>
 <div id="confirmScan" hidden><label class="field" for="foundCode">Vérifie et corrige si nécessaire</label>
 <input id="foundCode" autocomplete="off" autocapitalize="characters" spellcheck="false" maxlength="24">
 <small id="scanHelp"></small><button class="primary" id="useCode">Utiliser ce numéro</button>
 <button class="secondary" id="again">Recommencer</button></div>
 <div class="row" id="scanFiles"><label class="pick">Prendre une photo<input type="file" accept="image/*" capture="environment"></label><label class="pick">Galerie<input type="file" accept="image/*"></label></div>
 <small class="local">Lecture locale · Aucun cliché gardé par l’appli</small>`;
 const video=$('#finder video'),canvas=$('#finder canvas'),box=$('#finder'),aim=$('#aim'),sample=$('#sample'),msg=$('#scanMsg'),read=$('#readNow'),result=$('#foundCode'),confirmBlock=$('#confirmScan'),use=$('#useCode');
 const tabs=[...modal.querySelectorAll('#scanType button')];
 let dx=0,dy=0,drag=null;
 function stop(){
  serial++;stream?.getTracks().forEach(t=>t.stop());stream=null;video.srcObject=null
 }
 function discard(){still?.close();still=null}
 function finish(){
  active=false;stop();discard();worker?.terminate();worker=null;
  document.removeEventListener('visibilitychange',hide);window.removeEventListener('pagehide',hide);
  modal.classList.remove('scanning');modal.replaceChildren()
 }
 function hide(){if(document.hidden&&stream){stop();read.disabled=true;msg.textContent='Caméra arrêtée. Relance le scanner pour reprendre.'}}
 modal.addEventListener('close',finish,{once:true});$('#stopScan').onclick=()=>modal.close();
 document.addEventListener('visibilitychange',hide);window.addEventListener('pagehide',hide);
 modal.showModal();
 function mode(value){
  vin=value;tabs.forEach((b,i)=>b.setAttribute('aria-pressed',String(!!i===vin)));
  aim.style.aspectRatio=vin?'9':'4.6';
  $('#guide').textContent=vin?('Cadre les 17 caractères du VIN sur une seule ligne'+('BarcodeDetector' in window?' ou son code-barres.':'.')):'Cadre uniquement les lettres et les chiffres, sans les bandes bleues de la plaque.'
 }
 tabs.forEach((b,i)=>b.onclick=()=>mode(!!i));mode(vin);
 function draw(){
  if(!still)return;
  const scale=+$('#magnify').value*canvas.width/still.width;
  const w=still.width*scale,h=still.height*scale,ctx=canvas.getContext('2d');
  ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);
  ctx.drawImage(still,(canvas.width-w)/2+dx,(canvas.height-h)/2+dy,w,h)
 }
 canvas.onpointerdown=e=>{drag=[e.clientX,e.clientY,dx,dy];canvas.setPointerCapture(e.pointerId)};
 canvas.onpointermove=e=>{if(!drag)return;dx=drag[2]+(e.clientX-drag[0])*canvas.width/canvas.clientWidth;dy=drag[3]+(e.clientY-drag[1])*canvas.height/canvas.clientHeight;draw()};
 canvas.onlostpointercapture=canvas.onpointerup=canvas.onpointercancel=()=>drag=null;
 $('#magnify').oninput=draw;
 async function camera(){
  stop();discard();const token=serial;
  read.disabled=true;canvas.hidden=true;video.hidden=false;$('#adjust').hidden=true;
  msg.textContent='Ouverture de la caméra…';
  try{
   const next=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'environment'},width:{ideal:1920},height:{ideal:1080}},audio:false});
   if(!active||token!==serial){next.getTracks().forEach(t=>t.stop());return}
   stream=next;video.srcObject=next;await video.play();
   if(!active||token!==serial)return;
   msg.textContent='Garde le téléphone immobile puis appuie sur « Lire le numéro ».';read.disabled=false
  }catch{if(active&&token===serial){stop();msg.textContent='Caméra indisponible. Utilise une photo ci-dessous ou saisis le numéro à la main.'}}
 }
 for(const input of modal.querySelectorAll('input[type=file]'))input.onchange=async()=>{
  const file=input.files[0];if(!file)return;input.value='';stop();discard();read.disabled=true;
  const token=serial;
  try{
   const bmp=await createImageBitmap(file);
   if(!active||token!==serial){bmp.close();return}
   still=bmp;video.hidden=true;canvas.hidden=false;canvas.width=1920;canvas.height=1080;
   dx=dy=0;$('#magnify').value=1;$('#adjust').hidden=false;draw();read.disabled=false;msg.textContent=''
  }catch{if(active)msg.textContent='Photo illisible. Essaie une autre photo.'}
 };
 function capture(){
  const source=still?canvas:video,w=still?canvas.width:video.videoWidth,h=still?canvas.height:video.videoHeight;
  const outer=box.getBoundingClientRect(),inner=aim.getBoundingClientRect(),scale=Math.max(outer.width/w,outer.height/h);
  if(!w||!h)throw Error('camera');
  sample.width=Math.round(inner.width/scale);sample.height=Math.round(inner.height/scale);
  sample.getContext('2d').drawImage(source,(w-sample.width)/2,(h-sample.height)/2,sample.width,sample.height,0,0,sample.width,sample.height)
 }
 async function recognize(){
  if(vin&&'BarcodeDetector' in window){
   try{
    const codes=await new BarcodeDetector().detect(sample);
    for(const entry of codes){const value=readIdentifier(entry.rawValue,true);if(value.ok)return value}
   }catch{}
  }
  if(!active||!reading)return;
  const root=new URL('ocr/',document.baseURI).href;
  const engine=await Tesseract.createWorker('eng',1,{workerPath:root+'worker.min.js',corePath:root+'tesseract-core-lstm.wasm.js',langPath:root,gzip:false,workerBlobURL:false,cacheMethod:'none',errorHandler:()=>{}});
  if(!active||!reading){engine.terminate();return}
  worker=engine;let best=null;
  for(const [psm,binary]of [['7',false],['7',true],['13',false]]){
   await engine.setParameters({tessedit_pageseg_mode:psm,tessedit_char_whitelist:'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789-',user_defined_dpi:'300'});
   const {data}=await engine.recognize(prepareScan(sample,binary));
   if(!active||!reading)return;
   const candidate=readIdentifier(data.text,vin);
   if(candidate.ok)return candidate;
   if(!best||Math.abs(candidate.code.length-(vin?17:7))<Math.abs(best.code.length-(vin?17:7)))best=candidate
  }
  return best
 }
 function validate(){
  const value=key(result.value);use.disabled=vin?!/^[A-HJ-NPR-Z0-9]{17}$/.test(value):!value;
  $('#scanHelp').textContent=vin?value.length+' / 17 caractères · sans I, O ni Q':'Vérifie en particulier les lettres et les chiffres proches.'
 }
 result.oninput=validate;
 read.onclick=async()=>{
  if(reading||!active)return;
  try{capture()}catch{msg.textContent='Image indisponible. Réessaie avec une photo.';return}
  stop();discard();reading=true;read.hidden=true;box.hidden=true;$('#adjust').hidden=true;$('#scanFiles').hidden=true;
  tabs.forEach(b=>b.disabled=true);sample.hidden=false;msg.textContent='Lecture sur ce téléphone…';
  let timeout;
  try{
   const value=await Promise.race([recognize(),new Promise((_,reject)=>{timeout=setTimeout(()=>reject(Error('timeout')),25000)})]);
   if(!active)return;
   result.value=value?.code?.slice(0,24)||'';
   msg.textContent=value?.ok?'Numéro proposé. Compare-le à la photo.':'Lecture incertaine. Corrige le numéro ou recommence.'
  }catch{if(active){result.value='';msg.textContent='Lecture impossible. Saisis le numéro ou recommence.'}}
  finally{
   clearTimeout(timeout);reading=false;worker?.terminate();worker=null;
   if(active){confirmBlock.hidden=false;validate()}
  }
 };
 $('#again').onclick=()=>{confirmBlock.hidden=true;box.hidden=false;read.hidden=false;sample.hidden=true;$('#scanFiles').hidden=false;tabs.forEach(b=>b.disabled=false);camera()};
 use.onclick=()=>{
  if(use.disabled)return;
  if(target.id==='plate'||target.id==='vin')target=$(vin?'#vin':'#plate');
  target.value=vin?key(result.value):result.value.trim().toUpperCase();
  target.dispatchEvent(new Event('input',{bubbles:true}));modal.close()
 };
 camera()
}


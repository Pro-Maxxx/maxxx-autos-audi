'use strict';
let photoDir=null;
function folderSetting(value){
 return new Promise((resolve,reject)=>{
 const open=indexedDB.open('maxxx-audi-settings',1);
 open.onupgradeneeded=()=>open.result.createObjectStore('prefs');
 open.onerror=()=>reject(open.error);
 open.onsuccess=()=>{
 const handle=open.result;
 try{
 const tx=handle.transaction('prefs',value===undefined?'readonly':'readwrite'),s=tx.objectStore('prefs');
 const req=value===undefined?s.get('folder'):value?s.put(value,'folder'):s.delete('folder');
 tx.oncomplete=()=>{handle.close();resolve(req.result)};
 tx.onabort=()=>{handle.close();reject(tx.error)}
 }catch(e){handle.close();reject(e)}
 }
 })
}
const folderReady=folderSetting().then(h=>photoDir=h||null).catch(()=>{});
async function copyPics(rows){
 if(!photoDir)return;
 const root=photoDir;
 for(const r of rows){
 if(!r.photos.length)continue;
 const dir=await root.getDirectoryHandle(key(r.plate).slice(0,32)+'_photos',{create:true});
 for(const p of r.photos){
 if(p.kind===orderKind)continue;
 const ext=p.blob.type.split('/')[1]?.replace(/[^a-z0-9]/gi,'')||'jpg';
 const hash=await crypto.subtle.digest('SHA-256',await p.blob.arrayBuffer());
 const tag=Array.from(new Uint8Array(hash).slice(0,10),b=>b.toString(16).padStart(2,'0')).join('');
 const name=new Date(p.time).toISOString().slice(0,10)+'_'+tag+'.'+ext;
 const file=await dir.getFileHandle(name,{create:true});
 if((await file.getFile()).size===p.blob.size)continue;
 const w=await file.createWritable();await w.write(p.blob);await w.close()
 }
 }
}
async function autoCopy(rows){
 await folderReady;
 if(!photoDir||!rows.some(r=>r.photos.length))return;
 try{await copyPics(rows);toast('Fiche et photos enregistrées')}
 catch{alert('Fiche conservée dans le navigateur. Copie des photos incomplète. Ouvre la disquette puis relance la copie du dossier.')}
}
function folderUI(){
 const place=$('#folder');
 place.innerHTML='<h2>Dossier photos</h2><p class="hint">Les photos restent dans le navigateur. Tu peux aussi les copier dans un dossier local Maxxx-Autos, classées par véhicule. Les copies ne sont jamais supprimées automatiquement.</p>';
 if(!window.showDirectoryPicker){place.innerHTML+='<p>Ce navigateur ne permet pas de choisir un dossier. Télécharge le ZIP ci-dessous et extrais le dossier Maxxx-Autos.</p>';return}
 place.innerHTML+='<button class="secondary" id="chooseDir">'+(photoDir?'Changer de dossier':'Choisir le dossier local')+'</button>'+(photoDir?'<button class="secondary" id="syncDir">Recopier les photos manquantes</button><button class="danger" id="stopDir">Arrêter la copie automatique</button>':'')+'<p class="hint" id="dirResult"></p>';
 const result=$('#dirResult');
 async function connect(choose){
 try{
 if(choose){
 const root=await showDirectoryPicker({mode:'readwrite',id:'maxxx-audi'});
 photoDir=['Atelier Auto','Prépa-Auto By Maxxx','Maxxx-Autos'].includes(root.name)?root:await root.getDirectoryHandle('Maxxx-Autos',{create:true});
 await folderSetting(photoDir);
 }else if(await photoDir.requestPermission({mode:'readwrite'})!=='granted')throw Error();
 result.textContent='Copie en cours…';await copyPics(records);folderUI();$('#dirResult').textContent='Dossier '+photoDir.name+' à jour.'
 }catch(err){if(err.name!=='AbortError')result.textContent='Copie incomplète. Vérifie les droits et l’espace disponible ou utilise le ZIP.'}
 }
 $('#chooseDir').onclick=()=>connect(true);
 if(photoDir){$('#syncDir').onclick=()=>connect(false);$('#stopDir').onclick=async()=>{await folderSetting(null);photoDir=null;folderUI()}}
}

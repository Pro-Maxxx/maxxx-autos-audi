'use strict';
let used=false,parkFilter='all';
const operations={
 'Suivi du parc':['Contrôle visuel','Contrôle batterie 12 V','Recharge batterie 12 V','Recharge électrique','Pression des pneus','Contrôle des niveaux','Déplacement sur le parc'],
 'Extérieur':['Lavage au rouleau','Nettoyeur haute pression (Kärcher)','Prélavage / mousse','Lavage à la main','Retrait des insectes','Jantes et pneus','Passages de roues','Bas de caisse','Séchage microfibre','Finition carrosserie'],
 'Habitacle':['Aspirateur','Dépoussiérage','Retrait de la terre et de la boue','Nettoyant multi-surfaces','Injecteur-extracteur','Sièges et tissus','Entretien du cuir','Tapis et moquettes','Plastiques et tableau de bord','Coffre','Seuils de portes','Désodorisation'],
 'Vitres et finitions':['Vitres intérieures','Vitres extérieures','Rétroviseurs','Écrans et surfaces laquées','Traces de doigts','Contrôle final']
};
const driveTypes=['Thermique','Hybride','Électrique'];
const warningNames=['Aucun défaut','Défaut mineur','Défaut important'];
const parkIcons={
 fuel:'M3 21h12M5 21V3h9v18M5 10h9m0 3h2c4 0 0 6 4 6 1 0 1-1 1-2V8l-4-4m2 2v3h2',
 charge:'M4 5h15v14H2V5h2m18 5v4M12 8l-4 5h5l-3 4',
 warn:'M12 3 2 21h20L12 3zm0 6v5m0 3v.5',
 clean:'M9 3q0 8-7 9 7 1 7 9 1-8 8-9-7-1-8-9zm10-2v7m-3-3.5h6M19 16v6m-3-3h6',
 meter:'M3 18a10 10 0 1 1 18 0H3zm9-4 5-6M6 13h1m10 0h1M12 6v1'
};
function parkIcon(name){return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="'+parkIcons[name]+'"/></svg>'}
const nowLocal=()=>{const t=new Date();return new Date(+t-t.getTimezoneOffset()*60000).toISOString().slice(0,16)};
const when=t=>t?new Date(t).toLocaleString('fr-FR',{dateStyle:'short',timeStyle:'short'}):'Non renseigné';
const distance=v=>v==null||v===''?'—':Number(v).toLocaleString('fr-FR');
const latest=items=>items.slice().sort((a,b)=>b.at.localeCompare(a.at))[0];
function lamp(severity){
 const n=[0,1,2].includes(severity)?severity:-1;
 return '<span class="lamp level'+n+'">'+(n>0?parkIcon('warn'):'<i></i>')+(warningNames[n]||'À contrôler')+'</span>'
}
function parkHead(rows=records.filter(r=>r.used&&fleetOf(r)==='used')){
 return `
 <div id="parkFilters">${[['all','Tous'],[1,'Mineurs'],[2,'Importants']].map(([value,label])=>`<button data-filter="${value}" aria-pressed="${parkFilter===String(value)}">${value==='all'?'':'<i class="level'+value+'"></i>'}${label} <b>${value==='all'?rows.length:rows.filter(r=>hasLevel(latest(r.readings),value)).length}</b></button>`).join('')}</div>`
}
function parkCard(r){
 const a=latest(r.readings),c=latest(r.washes),el=document.createElement('button');
 el.className='parkCar';
 const pic=r.photos.find(p=>p.kind==='Véhicule')||r.photos.find(p=>p.kind==='Plaque')||r.photos[0];
 el.innerHTML=`<span class="row"><span class="parkPic">${parkIcon('meter')}</span><span class="grow"><b>${esc(r.plate)}</b><small>${esc(r.model)}${r.spot?" · "+esc(r.spot):""}</small></span>${icon('next')}</span>
 <span class="row carState">${faultSummary(a,true)}<strong>${distance(a?.km)} km</strong></span>
 ${a?'<span class="row miniGauges">'+['fuel','charge'].filter(k=>a[k]!=null).map(k=>`<span>${parkIcon(k)}<meter min="0" max="100" value="${Number(a[k])}"></meter>${Number(a[k])} %</span>`).join('')+'</span>':''}
 <small class="row">${parkIcon('meter')} ${a?'Relevé du '+when(a.at):'Aucun relevé'}</small>
 <small class="row">${parkIcon('clean')} ${c?'Entretien le '+when(c.at):'Aucun entretien enregistré'}</small>`;
 const image=el.querySelector('.parkPic');
 if(careMode())el.insertAdjacentHTML('beforeend','<span class="careAction">'+icon('plus')+' Ajouter un entretien</span>');
 if(pic)image.innerHTML='<img alt="" src="'+url(pic.blob)+'">'
 else readyPhotos.then(()=>{if(imageIndex.has(r.model))image.innerHTML=modelPhoto(r.model)});
 el.onclick=()=>openStock(r);$('#list').append(el)
}
function parkList(){
 const rows=fleetRows().filter(r=>(parkFilter==='all'||hasLevel(latest(r.readings),Number(parkFilter)))&&(matchesVehicle(r)||key(r.spot||"").includes(key(query))));
 $('#list').innerHTML=rows.length?'':`<div class="empty">${icon('car')}<h2>${query||parkFilter!=='all'?'Aucun véhicule trouvé':'Ton parc est vide'}</h2><p class="hint">${query||parkFilter!=='all'?'Modifie la recherche ou le filtre.':'Ajoute un véhicule pour suivre son état et ses nettoyages.'}</p></div>`;
 if(!rows.length&&!query&&parkFilter==='all'){
  if(archived)$('#list').innerHTML='<p class="hint">Aucune sortie de stock.</p>';
  if(careMode()){
   $('#list').innerHTML='<button class="secondary" id="toStock">Accéder au stock '+(newFleet()?'neuf':'occasion')+'</button>';
   $('#toStock').onclick=()=>{setView(newFleet()?'new':'used');home()}
  }
 }
 rows.forEach(parkCard)
}
function parkForm(d){
 return `<div id="usedPanel"><div class="switcher"><button aria-pressed="true">${parkIcon('meter')} Relevés</button><button aria-pressed="false">${parkIcon('clean')} Entretien</button></div>
 <section id="readings"></section><section id="washes" hidden></section></div>`
}
function gauge(name,label,value){
 const v=value??0;
 return `<div class="dial"><div class="arc">
 <svg viewBox="0 0 150 102" aria-hidden="true">
 <path class="track" d="M15 87 A64 64 0 1 1 135 87" pathLength="100"/>
 <path class="fill" d="M15 87 A64 64 0 1 1 135 87" pathLength="100" style="stroke-dasharray:${Number(v)} 100"/>
 ${Array.from({length:11},(_,i)=>'<path d="M75 10v'+(i%5?4:8)+'" stroke="#8f949b" stroke-width="1.5" transform="rotate('+(-110+i*22)+' 75 65)"/>').join('')}
 </svg><div>${parkIcon(name)}<strong>${value==null?'—':Number(v)+'<em> %</em>'}</strong></div></div>
 <label>${label}<input type="range" min="0" max="100" value="${Number(v)}" aria-label="${label} en pourcentage"></label>
 <div class="dialValue"><input type="number" inputmode="numeric" min="0" max="100" id="${name}" placeholder="—" value="${value==null?'':Number(v)}" aria-label="Valeur ${label}"> %</div></div>`
}
function parkSetup(d,isNew,resume,startCare){
 let tab=0;
 const buttons=[...document.querySelectorAll('.switcher button')];
 function selectTab(index){tab=index;buttons.forEach((b,j)=>b.setAttribute('aria-pressed',String(j===tab)));$('#readings').hidden=!!tab;$('#washes').hidden=!tab}
 buttons.forEach((b,i)=>b.onclick=()=>selectTab(i));
 const history=(list,wash,chosen)=>list.length?`<div class="timeline"><h2>Historique <small>· ${list.length}</small></h2>${list.map((x,i)=>`<button data-pos="${i}" aria-pressed="${x===chosen}"><span class="grow"><b>${when(x.at)}</b><small>${wash?esc(x.tasks.join(' · ')||x.notes):distance(x.km)+' km '+faultSummary(x)}</small></span>${icon('next')}</button>`).join('')}</div>`:'';
 function render(wash,chosen){
  const parent=$(wash?'#washes':'#readings'),arr=wash?d.washes:d.readings;
  const list=arr.slice().sort((a,b)=>b.at.localeCompare(a.at)),entry=chosen||list[0];
  const title=wash?'entretien':'relevé';
  parent.innerHTML=`<div class="bar logBar"><h2>${entry?(entry===list[0]?'Dernier ':'Ancien ')+title:'Aucun '+title}</h2><button class="addLog">${icon('plus')} Nouveau</button></div>`;
  if(entry){
   parent.insertAdjacentHTML('beforeend',`<div class="logBody"><label class="field">Date et heure du ${title}<input type="datetime-local" value="${esc(entry.at)}"></label>${wash?washView(entry):readingView(entry)}<button class="danger removeLog">Retirer ce ${title}</button></div>${history(list,wash,entry)}`);
   parent.querySelector('.logBody').dataset.index=arr.indexOf(entry);
   const stamp=parent.querySelector('input[type=datetime-local]');stamp.oninput=()=>{entry.at=stamp.value;const t=parent.querySelector('.timeline button[aria-pressed=true] b');if(t)t.textContent=when(entry.at)};
   parent.querySelector('.removeLog').onclick=()=>{if(confirm('Retirer ce '+title+' de la fiche ?')){arr.splice(arr.indexOf(entry),1);dirty=true;render(wash)}};
   parent.querySelectorAll('[data-pos]').forEach(btn=>btn.onclick=()=>{render(wash,list[+btn.dataset.pos]);parent.scrollIntoView({block:'start'})});
   const notes=parent.querySelector('textarea');notes.oninput=()=>entry.notes=notes.value;
   if(wash)parent.querySelectorAll('.task').forEach(check=>check.onchange=()=>{entry.tasks=[...parent.querySelectorAll('.task:checked')].map(e=>e.value)});
   else bindReading(entry)
  }else parent.insertAdjacentHTML('beforeend','<small>'+(wash?'Ajoute un entretien pour cocher les tâches réalisées.':'Ajoute un relevé pour noter le kilométrage, les niveaux et les éventuels défauts.')+'</small>');
  parent.querySelector('.addLog').onclick=()=>{
   if(entry&&!hasData(entry,wash)){toast('Complète d’abord le '+title+' en cours');return}
   const x=wash?{tasks:[]}:{drive:list[0]?.drive||0,km:null,fuel:null,charge:null,severity:null};
   Object.assign(x,{at:nowLocal(),notes:''});if(!wash)copyFaults(list[0],x);arr.unshift(x);dirty=true;render(wash,x)
  }
 }
 if(isNew)d.readings.push({at:nowLocal(),drive:0,km:null,fuel:null,charge:null,severity:null,notes:''});
 if(startCare)d.washes.unshift({at:nowLocal(),tasks:[],notes:""});
 render(false,d.readings[resume?.reading]);render(true,d.washes[startCare?0:resume?.cleaning]);selectTab(0);
 d.focusIssue=(wash,x)=>{selectTab(wash?1:0);render(wash,x);$('#usedPanel').scrollIntoView()}
}
function hasData(x,wash){return x.notes.trim()||(wash?x.tasks.length:x.km!=null||x.fuel!=null||x.charge!=null||x.severity!=null||faultsOf(x).length>0)}
function readingView(x){
 return `<div class="instruments"><label class="odometer"><span>KILOMÉTRAGE</span><strong><input id="km" inputmode="numeric" maxlength="10" value="${x.km==null?'':distance(x.km)}" placeholder="Saisir" aria-label="Kilométrage en kilomètres"><em>km</em></strong></label>
 <div class="dials">${gauge('fuel','Carburant',x.fuel)}${gauge('charge','Batterie',x.charge)}</div></div>
 <label class="field">Motorisation<select id="drive">${driveTypes.map((name,i)=>`<option value="${i}" ${x.drive===i?'selected':''}>${name}</option>`).join('')}</select></label>
 <div id="faultEditor"></div>
 <label class="field">Observations générales<textarea class="generalNotes" placeholder="Autres remarques sur le véhicule…">${esc(x.notes)}</textarea></label>`
}
function bindReading(x){
 const km=$('#km');
 km.onfocus=()=>{km.value=x.km??'';km.select()};
 km.oninput=()=>{km.value=km.value.replace(/[^0-9]/g,'').slice(0,7);x.km=km.value===''?null:+km.value};
 km.onblur=()=>km.value=x.km==null?'':distance(x.km)
 function drive(){
  const nodes=document.querySelectorAll('.dial');nodes[0].hidden=x.drive===2;nodes[1].hidden=x.drive===0
 }
 $('#drive').onchange=e=>{x.drive=+e.target.value;drive()};drive();
 for(const k of ['fuel','charge']){
  const input=$('#'+k),root=input.closest('.dial'),range=root.querySelector('input[type=range]');
  function update(value){
   x[k]=value===''?null:Math.max(0,Math.min(100,Math.round(Number(value))));
   root.querySelector('.fill').style.strokeDasharray=(x[k]??0)+' 100';
   root.querySelector('strong').innerHTML=x[k]==null?'—':x[k]+'<em> %</em>';
   range.value=x[k]??0;input.value=x[k]??''
  }
  input.oninput=()=>update(input.value);range.oninput=range.onchange=()=>update(range.value);range.onclick=()=>{update(range.value);dirty=true}
 }
 bindFaults(x);
 
}
function washView(x){
 return Object.entries(operations).map(([name,tasks])=>`<h2>${name}</h2>${tasks.map(t=>`<label class="check"><input class="task" type="checkbox" value="${t}" ${x.tasks.includes(t)?'checked':''}>${t}</label>`).join('')}`).join('')+`<label class="field">Autres tâches et remarques<textarea placeholder="Produits utilisés, points à reprendre…">${esc(x.notes)}</textarea></label>`
}
function validatePark(d){
 for(const [wash,list]of [[false,d.readings],[true,d.washes]]){
  for(const x of list){
   if(!hasData(x,wash))continue;
   if(!wash&&faultsOf(x).some(f=>!f.area&&!f.detail.trim())){
    d.focusIssue(false,x);
    const index=faultsOf(x).findIndex(f=>!f.area&&!f.detail.trim());
    const select=document.querySelectorAll('.faultRow select')[index];select.scrollIntoView({block:'center'});select.focus();
    toast('Choisis une catégorie ou décris le défaut.');return false
   }
   if(!x.at||(!wash&&x.km!==null&&(!Number.isInteger(x.km)||x.km<0||x.km>9999999))){
    d.focusIssue(wash,x);toast('Vérifie la date et le kilométrage');return false
   }
  }
 }
 return true
}
function parkRecord(d){
 const {focusIssue,...copy}=d;
 return {...copy,time:Date.now(),readings:d.readings.filter(x=>hasData(x,false)).map(x=>({...x,charge:x.drive===0?null:x.charge,fuel:x.drive===2?null:x.fuel})),washes:d.washes.filter(x=>hasData(x,true))}
}

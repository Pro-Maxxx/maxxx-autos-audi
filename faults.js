'use strict';
const faultAreas=['Batterie','Moteur','Freinage','Pneumatiques','Éclairage','Carrosserie','Peinture','Vitrage','Jantes','Habitacle','Électricité','Électronique','Transmission','Climatisation','Suspension','Autre'];
function faultsOf(x){
 if(!x)return [];
 if(Array.isArray(x.faults))return x.faults;
 return x.severity>0?[{area:'Défaut à préciser',severity:x.severity,detail:x.notes||'',resolved:false}]:[]
}
function activeFaults(x){return faultsOf(x).filter(f=>!f.resolved)}
function hasLevel(x,n){return activeFaults(x).some(f=>f.severity===n)}
function faultSummary(x,full=false){
 const active=activeFaults(x);
 if(!active.length)return lamp(x?.severity===0||faultsOf(x).length?0:null);
 const parts=full?active.map(f=>[f.severity,f.area||'À préciser']):[1,2].filter(n=>hasLevel(x,n)).map(n=>{
  const count=active.filter(f=>f.severity===n).length;
  return [n,count+' '+(n===1?'mineur':'important')+(count>1?'s':'')]
 });
 return '<span class="faultTags">'+parts.map(([n,name])=>`<span class="lamp level${n}" aria-label="${esc(name)} · ${warningNames[n]}">${parkIcon('warn')}${esc(name)}${full?'<span> · '+(n===1?'Mineur':'Important')+'</span>':''}</span>`).join('')+'</span>'
}
function copyFaults(from,to){
 const active=activeFaults(from);
 if(!active.length)return;
 to.faults=active.map(f=>({...f}));to.severity=null;
 toast('Défauts en cours repris. Vérifie leur état.')
}
function bindFaults(x){
 const box=$('#faultEditor');
 if(!Array.isArray(x.faults)){
  x.faults=faultsOf(x);
  if(x.faults.length){x.notes='';$('#readings .generalNotes').value='';x.severity=null}
 }
 function refresh(){
  const summary=$('#readings .timeline button[aria-pressed=true] small');
  if(summary)summary.innerHTML=distance(x.km)+' km '+faultSummary(x);
 }
 function draw(){
  const open=activeFaults(x).length;
  box.innerHTML=`<div class="faultHeading"><h2>Défauts constatés</h2><b>${open}</b></div>
  ${!x.faults.length?`<button id="clearFaults" aria-pressed="${x.severity===0}">${lamp(0)}${x.severity===0?'✓':''}</button>`:''}
  <div class="faultRows"></div>
  <button id="addFault">${icon('plus')} Ajouter un défaut</button>`;
  if($('#clearFaults'))$('#clearFaults').onclick=()=>{x.severity=x.severity===0?null:0;dirty=true;draw()};
  $('#addFault').onclick=()=>{
   x.severity=null;x.faults.push({area:'',detail:'',severity:1,resolved:false});dirty=true;draw();
   box.querySelector('.faultRow:last-child').scrollIntoView({block:'center'})
  };
  x.faults.forEach((f,i)=>{
   const row=document.createElement('section');row.className='faultRow level'+f.severity+(f.resolved?' resolved':'');
   const choices=f.area&&!faultAreas.includes(f.area)?[f.area,...faultAreas]:faultAreas;
   row.innerHTML=`<div class="row"><label class="grow">Défaut ${i+1}${f.resolved?' · Résolu':''}</label><button class="removeFault" aria-label="Supprimer le défaut ${i+1}">${icon('trash')}</button></div>
   <select aria-label="Catégorie du défaut ${i+1}"><option value="">Choisir une catégorie</option>${choices.map(a=>'<option '+(a===f.area?'selected':'')+'>'+esc(a)+'</option>').join('')}</select>
   <div class="severity">${[1,2].map(n=>`<button class="level${n}" aria-pressed="${f.severity===n}">${parkIcon('warn')}${n===1?'Mineur':'Important'}</button>`).join('')}</div>
   <textarea aria-label="Description du défaut ${i+1}" placeholder="Décris le problème…">${esc(f.detail)}</textarea>
   <label class="fixed"><input type="checkbox" ${f.resolved?'checked':''}> Défaut résolu</label>`;
   row.querySelector('select').onchange=e=>{f.area=e.target.value;dirty=true;refresh()};
   row.querySelector('textarea').oninput=e=>{f.detail=e.target.value;dirty=true};
   row.querySelectorAll('.severity button').forEach((btn,j)=>btn.onclick=()=>{f.severity=j+1;dirty=true;draw()});
   row.querySelector('.fixed input').onchange=e=>{f.resolved=e.target.checked;dirty=true;draw()};
   row.querySelector('.removeFault').onclick=()=>{
    if((f.detail||f.area)&&!confirm('Supprimer uniquement ce défaut du relevé ?'))return;
    x.faults.splice(i,1);dirty=true;draw()
   };
   box.querySelector('.faultRows').append(row)
  });
  refresh()
 }
 draw()
}
function validFaults(x){
 return x.faults===undefined||(Array.isArray(x.faults)&&x.faults.every(f=>f&&[1,2].includes(f.severity)&&typeof f.area==='string'&&typeof f.detail==='string'&&typeof f.resolved==='boolean'))
}

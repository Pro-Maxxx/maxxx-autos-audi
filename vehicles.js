'use strict';
const catalog={
 Audi:'A1|A1 Sportback|A1 citycarver|A1 allstreet|A2|A2 e-tron|A3|A3 Sportback|A3 Berline|A3 Cabriolet|A3 allstreet|A3 Sportback e-tron|A4|A4 Avant|A4 allroad|A4 Cabriolet|A5|A5 Avant|A5 Sportback|A5 Coupé|A5 Cabriolet|A6|A6 Avant|A6 allroad|A6 Sportback e-tron|A6 Avant e-tron|A7 Sportback|A8|A8 L|Q2|Q3|Q3 Sportback|Q4 e-tron|Q4 Sportback e-tron|Q5|Q5 Sportback|Q6 e-tron|Q6 Sportback e-tron|Q7|Q8|Q8 e-tron|Q8 Sportback e-tron|Q9|e-tron|e-tron Sportback|e-tron GT|e-tron S|S1|S2|S3|S3 Sportback|S3 Berline|S4|S4 Avant|S5|S5 Avant|S5 Sportback|S6|S6 Avant|S6 Sportback e-tron|S6 Avant e-tron|S7|S8|SQ2|SQ5|SQ5 Sportback|SQ6 e-tron|SQ6 Sportback e-tron|SQ7|SQ8|SQ8 e-tron|S e-tron GT|RS2|RS3|RS3 Sportback|RS3 Berline|RS4|RS4 Avant|RS5|RS5 Avant|RS5 Sportback|RS6|RS6 Avant|RS7 Sportback|RS Q3|RS Q3 Sportback|RS Q8|RS e-tron GT|TT|TT Roadster|TTS|TT RS|R8|R8 Spyder|50|60|75|80|90|100|200|Cabriolet|Coupé|quattro|V8',
};
const logos={Audi:'audi.png'};
function vehiclePicker(value){
 const brand='Audi';
 $('#brands').innerHTML='<label><input type="radio" name="brand" value="Audi" checked><span><img alt="" src="logos/audi.png">Audi</span></label>';
 function options(b,v=''){
 const values=catalog[b]?.split('|')||[];
 const custom=b==='Autre'||(v&&v!==b&&!values.some(m=>b+' '+m===v));
 $('#model').innerHTML='<option value="">Choisir un modèle</option>'+values.map(m=>`<option value="${b} ${m}">${m}</option>`).join('')+'<option value="other">Autre modèle…</option>';
 $('#model').hidden=b==='Autre';
 $('#model').value=custom?'other':v===b?'':v;
 $('#custom').hidden=!custom;$('#custom').value=custom&&v!=='Autre'?v:'';
 $('#model').onchange=()=>{$('#custom').hidden=$('#model').value!=='other';if(!$('#custom').value&&b!=='Autre')$('#custom').value=b+' ';modelButton()};modelButton()
 }
 options(brand,value.trim());
 $('#brands').onchange=e=>options(e.target.value)
}
function knownVehicle(event){
 const k=key(event.target.value),known=k&&records.find(r=>(event.target.id==='vin'?vehicleVin(r):key(r.plate))===k&&r.model!=='Véhicule');
 $('#known').textContent=known?'Véhicule du garage · '+known.model:'';
 if(known&&known.id!==draft.id&&!$("#model").value&&!$("#custom").value.trim())vehiclePicker(known.model)
}
function selectedModel(){const m=$('#model').value==='other'?$('#custom').value.trim():$('#model').value;return ('Audi '+m.replace(/^Audi(?: |$)/i,'')).trim()}
const defects=['Peinture abîmée','Rayure','Choc ou bosse','Vitrage','Intérieur','Problème électrique','Problème électronique','Autre anomalie'];
const today=()=>{const t=new Date();return new Date(+t-t.getTimezoneOffset()*60000).toISOString().slice(0,10)};
function roadForm(d){
 return `<section class="card"><h2>Réception</h2><label class="field" for="received">Date de réception *</label><input type="date" id="received" value="${esc(d.received||today())}"><label class="field" for="stage">Avancement</label><select id="stage">${['À contrôler','En cours','Anomalie à traiter','Terminée'].map(x=>'<option '+(x===d.stage?'selected':'')+'>'+x+'</option>').join('')}</select></section>
 <section class="card"><h2>Contrôles batterie</h2><div id="checks"></div><button class="secondary" id="addCheck">+ Ajouter un contrôle</button></section>
 <section class="card"><h2>Anomalies constatées</h2>${defects.map(x=>`<label class="check"><input type="checkbox" name="defect" value="${x}" ${d.defects?.includes(x)?'checked':''}>${x}</label>`).join('')}
 <label class="field" for="report">Emplacement, diagnostic et actions</label><textarea id="report" placeholder="Ex. rayure aile avant droite, signalée à la réception…">${esc(d.report)}</textarea></section>`
}
function addCheck(c={}){
 const row=document.createElement('div');row.className='battery';
 row.innerHTML=`<label class="field">Date du contrôle<input type="date" value="${esc(c.date||today())}"></label>
 <label class="field">Résultat<select>${['À vérifier','Conforme','À recharger','À remplacer','À recontrôler'].map(x=>'<option '+(c.result===x?'selected':'')+'>'+x+'</option>').join('')}</select></label>
 <label class="field">Mesures et observations<input type="text" placeholder="Tension, charge, rapport du logiciel…" value="${esc(c.detail)}"></label><button class="danger">Retirer ce contrôle</button>`;
 row.querySelector('button').onclick=()=>{if(confirm('Retirer ce contrôle ?')){row.remove();dirty=true}};
 $('#checks').append(row)
}
function roadData(){
 return {received:$('#received').value,stage:$('#stage').value,report:$('#report').value,
 defects:[...document.querySelectorAll('[name=defect]:checked')].map(e=>e.value),
 checks:[...document.querySelectorAll('.battery')].map(el=>({date:el.querySelector('input').value,result:el.querySelector('select').value,detail:el.querySelector('input[type=text]').value}))}
}

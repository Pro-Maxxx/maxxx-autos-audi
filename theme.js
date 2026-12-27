'use strict';
(()=>{
 let choice='dark',button;
 function render(){
  const dark=choice==='dark';
  document.documentElement.dataset.theme=dark?'dark':'light';
  document.querySelector('meta[name="theme-color"]').content=dark?'#101113':'#ffffff';
  if(!button)return;
  button.title=dark?'Passer en mode clair':'Passer en mode sombre';
  button.setAttribute('aria-label',button.title);
  button.innerHTML='<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">'+(dark?'<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5"/>':'<path d="M21 13A9 9 0 0 1 11 3a9 9 0 1 0 10 10Z"/>')+'</svg>'
 }
 render();

 document.addEventListener('DOMContentLoaded',()=>{
  button=document.querySelector('#theme');render();
  button.onclick=()=>{
   choice=document.documentElement.dataset.theme==='dark'?'light':'dark';
   render();

  }
 })
})();

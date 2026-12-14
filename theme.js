"use strict";
(function(){
 const key="pa-drucktool-theme";
 let theme="dark";
 try{theme=localStorage.getItem(key)==="light"?"light":"dark";}catch(e){}
 function profileIsActive(){
  try{const p=JSON.parse(localStorage.getItem("pa-tools-personal-profile-v1")||"null");return !!(p&&p.version===1);}
  catch(e){return false;}
 }
 function updateProfileIndicator(){
  const indicator=document.getElementById("profileActiveIndicator");if(!indicator)return;
  const active=profileIsActive();indicator.hidden=!active;
  indicator.textContent=active?"● Profil aktiv":"";
  indicator.setAttribute("aria-label",active?"Persönliches Profil ist aktiv":"");
 }
 function apply(){document.documentElement.dataset.theme=theme;const b=document.getElementById("themeToggle");if(b){b.textContent=theme==="dark"?"☀ Hell":"☾ Dunkel";b.setAttribute("aria-pressed",String(theme==="dark"));}updateProfileIndicator();}
 apply();
 document.addEventListener("DOMContentLoaded",()=>{
  const header=document.querySelector("header .wrap");if(!header)return;
  const indicator=document.createElement("span");indicator.id="profileActiveIndicator";indicator.className="profile-active-indicator";indicator.style.cssText="color:#16803c;font-weight:700;font-size:.9rem;white-space:nowrap;margin-left:auto;margin-right:10px";indicator.hidden=true;
  const b=document.createElement("button");b.type="button";b.id="themeToggle";b.className="theme-toggle";b.title="Farbschema wechseln";
  b.addEventListener("click",()=>{theme=theme==="dark"?"light":"dark";try{localStorage.setItem(key,theme);}catch(e){}apply();});
  header.append(indicator,b);apply();
 });
 window.addEventListener("pa-profile-changed",updateProfileIndicator);
 window.addEventListener("storage",e=>{if(e.key==="pa-tools-personal-profile-v1")updateProfileIndicator();});
})();

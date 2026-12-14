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
  const link=document.getElementById("profileNavLink");if(!link)return;
  const active=profileIsActive();
  link.textContent=active?"Mein Profil aktiv":"Mein Profil";
  link.classList.toggle("profile-active",active);
  link.setAttribute("aria-label",active?"Mein Profil – Profil ist aktiv":"Mein Profil");
 }
 function apply(){document.documentElement.dataset.theme=theme;const b=document.getElementById("themeToggle");if(b){b.textContent=theme==="dark"?"☀ Hell":"☾ Dunkel";b.setAttribute("aria-pressed",String(theme==="dark"));}updateProfileIndicator();}
 apply();
 document.addEventListener("DOMContentLoaded",()=>{
  const header=document.querySelector("header .wrap");if(!header)return;
  const b=document.createElement("button");b.type="button";b.id="themeToggle";b.className="theme-toggle";b.title="Farbschema wechseln";
  b.addEventListener("click",()=>{theme=theme==="dark"?"light":"dark";try{localStorage.setItem(key,theme);}catch(e){}apply();});
  header.append(b);apply();
 });
 window.addEventListener("pa-profile-changed",updateProfileIndicator);
 window.addEventListener("pa-nav-ready",updateProfileIndicator);
 window.addEventListener("storage",e=>{if(e.key==="pa-tools-personal-profile-v1")updateProfileIndicator();});
})();

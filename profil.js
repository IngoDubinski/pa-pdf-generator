/* PA-Tools: persönliches Profil – ausschließlich lokal im Browser. */
'use strict';
(()=>{
 const KEY='pa-tools-personal-profile-v1';
 const FIELDS=['name','role','school','schoolAddress'];
 const NOTICE_DEFAULTS={schoolNotice:'BETRIEBSERKUNDUNG: {FIRMA}\\n{DATUM}\\n\\nDu möchtest einen Betrieb kennenlernen und mehr über Ausbildungsberufe erfahren? Dann komm mit!\\n\\nTreffpunkt: {TREFFZEIT} Uhr – {TREFFPUNKT}\\nVeranstaltung: {UHRZEIT}\\n\\nProgramm: {PROGRAMM}\\n\\nAnmeldung: {ANMELDELINK}\\nAnmeldeschluss: {ANMELDESCHLUSS}\\nEinverständniserklärung bis: {EV_FRIST}\\n\\n{HINWEISE}\\n{ENTLASSUNG}\\n\\nAnsprechpartner: {BEGLEITUNG}',lernSaxPromo:'Liebe Schülerinnen und Schüler, liebe Eltern,\\n\\nwir besuchen {FIRMA} am {DATUM}.\\n\\nTreffpunkt: {TREFFZEIT} Uhr – {TREFFPUNKT}. Die Veranstaltung findet von {UHRZEIT} statt.\\n\\nProgramm: {PROGRAMM}\\n\\nBegleitung: {BEGLEITUNG}\\n\\nAnmeldung: {ANMELDELINK}\\nAnmeldeschluss: {ANMELDESCHLUSS}\\nEinverständniserklärung bitte bis: {EV_FRIST}\\n\\n{FAHRT}\\n{DATEN}\\n{ENTLASSUNG}'};
 const defaults={role:'Praxisberater',useSignature:true};
 let profile=null;
 function read(){try{const v=JSON.parse(localStorage.getItem(KEY)||'null');return v&&v.version===1?validate(v):null;}catch{return null;}}
 function current(){return profile||read();}
 function validate(v){if(!v||v.version!==1||typeof v!=='object')throw Error('Keine gültige PA-Tools-Profildatei (Version 1).');const obj={version:1};for(const k of FIELDS)obj[k]=String(v[k]||'').slice(0,500);obj.useSignature=v.useSignature!==false;
 const announcements=v.announcements&&typeof v.announcements==='object'?v.announcements:{};obj.announcements={};for(const k of Object.keys(NOTICE_DEFAULTS)){const value=announcements[k];obj.announcements[k]=typeof value==='string'?value.slice(0,12000):NOTICE_DEFAULTS[k];}
 if(v.signature){if(typeof v.signature!=='string'||v.signature.length>1900000||!/^data:image\/(png|jpeg);base64,[a-zA-Z0-9+/=]+$/.test(v.signature))throw Error('Unterschrift muss ein PNG/JPEG mit maximal ca. 1,4 MB sein.');obj.signature=v.signature;}
 return obj;}
 function save(v){const p=validate(v);try{localStorage.setItem(KEY,JSON.stringify(p));}catch{throw Error('Browserspeicher voll oder blockiert. Bitte Unterschriftsdatei verkleinern.');}profile=p;window.dispatchEvent(new Event('pa-profile-changed'));return p;}
 function apply(force=false){const p=current();if(!p)return;const mapping= {
  epSchool:'school',epStaff:'name',
  leaderFullName:'name',leaderRole:'role',leaderAddress:'schoolAddress'
 };
 for(const [id,key] of Object.entries(mapping)){const el=document.getElementById(id);if(!el||!p[key])continue;const defaultVal=defaults[key]||'';
 if(force||!el.value||el.value===defaultVal||id==='epSchool'&&!el.value.trim()||id==='epStaff'&&!el.value.trim()){el.value=p[key];el.dispatchEvent(new Event('input',{bubbles:true}));}}
 const epSig=document.getElementById('epUseSign');if(epSig&&p.signature)epSig.checked=p.useSignature!==false;
 const beSig=document.getElementById('beUseSign');if(beSig)beSig.checked=p.useSignature!==false;
 }
 function getSignatureBytes(){const p=current();if(!p?.signature)return null;try{const b=atob(p.signature.split(',')[1]);return Uint8Array.from(b,c=>c.charCodeAt(0));}catch{return null;}}
 function initWidget(){if(!window.PAAccess?.allowed?.())return;
 const main=document.querySelector('main');if(!main)return;
 const section=document.createElement('section');section.className='panel profile-widget';section.innerHTML='<details><summary>Persönliches Profil – optional (lokal speichern, importieren oder exportieren)</summary><p>Deine Stammdaten und eine Unterschrift können in den unterstützten Werkzeugen wiederverwendet werden. Die Profildatei bleibt auf deinem Computer und wird <strong>nicht auf GitHub hochgeladen</strong>. Zum Übertragen auf einen anderen PC das Profil exportieren und dort importieren. Ein eingebundenes Unterschriftsbild ist vertraulich – die JSON-Datei entsprechend schützen.</p><div class="profile-actions"><a id="profileEditLink" href="profil.html">Profil anlegen / bearbeiten</a><label class="profile-import">Profil-Datei einlesen <input id="profileQuickImport" type="file" accept=".json,application/json"></label><button type="button" id="profileQuickExport">Profil exportieren</button></div><p class="profile-status" id="profileQuickStatus"></p></details>';
 main.append(section);
 const a=section.querySelector('#profileEditLink');const tok=PAAccess.currentToken?.();if(tok)a.href+='?key='+encodeURIComponent(tok);
 const status=section.querySelector('#profileQuickStatus');status.textContent=current()?'Ein persönliches Profil ist lokal gespeichert.':'Noch kein persönliches Profil gespeichert.';
 section.querySelector('#profileQuickImport').addEventListener('change',async e=>{const f=e.target.files[0];if(!f)return;try{save(JSON.parse(await f.text()));apply(true);status.textContent='Profil erfolgreich eingelesen und übernommen.';}catch(err){status.textContent='Import nicht möglich: '+err.message;}});
 section.querySelector('#profileQuickExport').addEventListener('click',()=>{const p=current();if(!p){status.textContent='Bitte zuerst ein Profil anlegen oder importieren.';return;}download(p);});
 }
 function download(p){const blob=new Blob([JSON.stringify(p,null,2)],{type:'application/json'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='PA-Tools_Mein-Profil.json';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);}
 window.PAProfile={get:current,save,apply,getSignatureBytes,download,defaults,noticeDefaults:NOTICE_DEFAULTS};
 document.addEventListener('DOMContentLoaded',()=>{apply();initWidget();});
 window.addEventListener('pa-profile-changed',()=>apply(true));
})();

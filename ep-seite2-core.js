/* EP 2. Seite v0.1.3 – nur freie BO-Zeilen, keine Änderungen an Bestandsfeldern. */
'use strict';
const EPSeite2Core = (()=>{
 const MAX=14;
 const clean=v=>String(v??'').trim();
 const text=(form,name)=>{try{return form.getTextField(name)}catch{return null}};
 const checkbox=(form,name)=>{try{return form.getCheckBox(name)}catch{return null}};
 function setFieldFont(field,size){
  const da='/Helv '+size+' Tf 0 g';
  field.setFontSize(size);
  try{field.acroField.setDefaultAppearance(da);}catch{}
  for(const widget of field.acroField.getWidgets())widget.dict.set(PDFLib.PDFName.of('DA'),PDFLib.PDFString.of(da));
 }
 function normalizeTextFields(form){
  for(const field of form.getFields()){
   if(!(field instanceof PDFLib.PDFTextField))continue;
   const name=field.getName();
   const size=/^BO[0-9]+ Datum$/.test(name)?7.6:/^BO[0-9]+/.test(name)||/^BOFort_/.test(name)?8.2:9.5;
   setFieldFont(field,size);
  }
 }
 function inspect(form){
  const lines=[];
  for(let i=1;i<=MAX;i++){
   const fields=[`BO${i} Datum`,`BO${i}`,`BO${i} Ort`,`BO${i} Notizen`];
   const cb=[1,2,3].map(j=>checkbox(form,`Check BoxBO${i}_${j}`));
   // BO10 has a different spelling in the original 2023 template.
   if(i===10&&!cb[2])cb[2]=checkbox(form,'Check Box4BO10_3');
   if(fields.some(name=>!text(form,name))||cb.some(x=>!x))throw Error(`Unbekannte EP-Vorlage: BO-Zeile ${i} ist unvollständig. Keine Änderung.`);
   const occupied=fields.some(n=>clean(text(form,n).getText()))||cb.some(c=>c.isChecked());
   lines.push({index:i,occupied});
  }
  const last=lines.reduce((n,l)=>l.occupied?l.index:n,0);
  const overflow=EPContinuation.list(form);
  const next=last<MAX?last+1:(overflow.find(p=>p.hasSpace)?`Fortsetzung ${overflow.find(p=>p.hasSpace).page}`:`neue Fortsetzungsseite ${overflow.length+1}`);
  return {lines,last,next,free:MAX-last};
 }
 function person(form){
  const field=text(form,'Name Schülerin Schüler');
  const cls=text(form,'Klasse');
  if(!field||!cls)throw Error('Name/Klasse fehlen als Formularfelder. Keine Änderung.');
  return {name:clean(field.getText()),cls:clean(cls.getText())};
 }
 async function append(doc,data){
  const form=doc.getForm();normalizeTextFields(form);const status=inspect(form);
  if(!clean(data.date)||!clean(data.title))throw Error('Datum und Veranstaltungstitel sind Pflicht.');
  if(status.last===MAX)return EPContinuation.append(doc,data);
  const i=status.next;
  const values={[`BO${i} Datum`]:data.date,[`BO${i}`]:data.title,[`BO${i} Ort`]:data.place||'Schule',[`BO${i} Notizen`]:data.notes||''};
  Object.entries(values).forEach(([name,value])=>{
   const field=text(form,name),content=clean(value);
   // Schrift der urspruenglichen Vorlage: Helvetica, 8 pt.
   // Nur die neu beschriebene Zeile wird angepasst, bestehende Daten bleiben unberuehrt.
   const isLong=name===`BO${i}`||name===`BO${i} Ort`;
   const width=isLong?(name.endsWith(' Ort')?90:78):name.endsWith(' Notizen')?209:40;
   const charCount=Math.max(...content.split('\\n').map(line=>line.length),0);
   const estimated=charCount*4.1;
   const size=content&&estimated>width?Math.max(5,Math.min(8,8*width/estimated)):8;
   field.setText(content);setFieldFont(field,size);
  });
  if(data.rating){const k=Number(data.rating);if(![1,2,3].includes(k))throw Error('Ungültige Einschätzung.');
   const target=checkbox(form,`Check BoxBO${i}_${k}`)|| (i===10&&k===3?checkbox(form,'Check Box4BO10_3'):null);
   if(!target)throw Error('Bewertungsfeld fehlt.');target.check();
  }
  return i;
 }
 function safeFile(s){return clean(s).replace(/[\\/:*?"<>|\x00-\x1f]/g,'_').slice(0,100)||'EP';}
 return Object.freeze({inspect,person,append,safeFile});
})();
if(typeof module!=='undefined'&&module.exports)module.exports=EPSeite2Core;

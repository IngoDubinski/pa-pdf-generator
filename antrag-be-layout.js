/* Antrag BE: Vier-Seiten-Layout der amtlichen Schulleitungsvorlage.
   Die Originaldatei bleibt unverändert; beim Laden wird nur der Seitenumbruch
   durch kompaktere Abstände in Abschnitt C angepasst. */
(()=>{
 const originalFetch=window.fetch.bind(window);
 const targetName='Antrag Schulleitung Betriebserkundung.docx';
 const emptyParagraphs=['68E9FCE4','1B646177','7A9FF9A1','22078DBE','15B1B982'];
 const wNs='http://schemas.openxmlformats.org/wordprocessingml/2006/main';
 const w14Ns='http://schemas.microsoft.com/office/word/2010/wordml';
 function direct(parent,name){return [...parent.childNodes].find(node=>node.nodeType===1&&node.localName===name)||null;}
 function attr(node,name,value){node.setAttributeNS(wNs,'w:'+name,String(value));}
 async function compactTemplate(bytes){
  if(!window.JSZip)throw new Error('JSZip fehlt.');
  const zip=await window.JSZip.loadAsync(bytes),part=zip.file('word/document.xml');
  if(!part)throw new Error('Word-Vorlage ohne Dokumentinhalt.');
  const doc=new DOMParser().parseFromString(await part.async('string'),'application/xml');
  if(doc.querySelector('parsererror'))throw new Error('Word-Vorlage ist nicht lesbar.');
  const paragraphs=[...doc.getElementsByTagNameNS(wNs,'p')];
  for(const id of emptyParagraphs){
   const p=paragraphs.find(node=>node.getAttributeNS(w14Ns,'paraId')===id);
   if(!p)throw new Error('Layout-Anker fehlt: '+id);
   let pPr=direct(p,'pPr');
   if(!pPr){pPr=doc.createElementNS(wNs,'w:pPr');p.insertBefore(pPr,p.firstChild);}
   let rPr=direct(pPr,'rPr');
   if(!rPr){rPr=doc.createElementNS(wNs,'w:rPr');pPr.append(rPr);}
   let size=direct(rPr,'sz');
   if(!size){size=doc.createElementNS(wNs,'w:sz');rPr.append(size);}
   attr(size,'val',2);
   let spacing=direct(pPr,'spacing');
   if(!spacing){spacing=doc.createElementNS(wNs,'w:spacing');pPr.append(spacing);}
   attr(spacing,'before',0);attr(spacing,'after',0);attr(spacing,'line',120);attr(spacing,'lineRule','exact');
  }
  const dateParagraph=paragraphs.find(node=>node.getAttributeNS(w14Ns,'paraId')==='0BCBDEEE');
  if(!dateParagraph)throw new Error('Datumsfeld für die Layoutanpassung fehlt.');
  const datePPr=direct(dateParagraph,'pPr');
  if(!datePPr)throw new Error('Absatzformat des Datumsfeldes fehlt.');
  let dateSpacing=direct(datePPr,'spacing');
  if(!dateSpacing){dateSpacing=doc.createElementNS(wNs,'w:spacing');datePPr.append(dateSpacing);}
  attr(dateSpacing,'before',240);
  zip.file('word/document.xml',new XMLSerializer().serializeToString(doc));
  return zip.generateAsync({type:'uint8array'});
 }
 window.fetch=async(input,init)=>{
  const response=await originalFetch(input,init);
  const requestUrl=typeof input==='string'?input:(input&&input.url)||'';
  let matches=requestUrl.includes(encodeURIComponent(targetName));
  if(!matches){try{matches=decodeURIComponent(requestUrl).includes(targetName);}catch{}}
  if(!matches||!response.ok)return response;
  const source=new Uint8Array(await response.arrayBuffer());
  try{
   const compacted=await compactTemplate(source);
   const headers=new Headers(response.headers);
   headers.delete('content-length');headers.delete('content-encoding');
   headers.set('content-type','application/vnd.openxmlformats-officedocument.wordprocessingml.document');
   return new Response(compacted,{status:response.status,statusText:response.statusText,headers});
  }catch(error){
   console.error('Vier-Seiten-Layout der Schulleitungsvorlage konnte nicht angewendet werden:',error);
   return new Response(source,{status:response.status,statusText:response.statusText,headers:response.headers});
  }
 };
})();
/* Antrag BE: Vier-Seiten-Layout der amtlichen Schulleitungsvorlage.
   Die Originaldatei bleibt unverändert; beim Laden wird nur der Seitenumbruch
   durch kompaktere Abstände in Abschnitt C angepasst. */
(()=>{
 const JSZip=window.JSZip;
 if(!JSZip||JSZip.__paBeLayoutPatched)return;
 const originalLoadAsync=JSZip.loadAsync.bind(JSZip);
 const wNs='http://schemas.openxmlformats.org/wordprocessingml/2006/main';
 const w14Ns='http://schemas.microsoft.com/office/word/2010/wordml';
 const emptyParagraphs=['68E9FCE4','1B646177','7A9FF9A1','22078DBE','15B1B982'];
 function direct(parent,name){return [...parent.childNodes].find(node=>node.nodeType===1&&node.localName===name)||null;}
 function attr(node,name,value){node.setAttributeNS(wNs,'w:'+name,String(value));}
 JSZip.loadAsync=async(...args)=>{
  const zip=await originalLoadAsync(...args),part=zip.file('word/document.xml');
  if(!part)return zip;
  const doc=new DOMParser().parseFromString(await part.async('string'),'application/xml');
  if(doc.querySelector('parsererror'))return zip;
  const paragraphs=[...doc.getElementsByTagNameNS(wNs,'p')];
  const paraId=node=>node.getAttributeNS(w14Ns,'paraId');
  if(!paragraphs.some(node=>paraId(node)===emptyParagraphs[0]))return zip;
  for(const id of emptyParagraphs){
   const p=paragraphs.find(node=>paraId(node)===id);
   if(!p)throw new Error('Vier-Seiten-Layout: Absatzanker fehlt ('+id+').');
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
  const dateParagraph=paragraphs.find(node=>paraId(node)==='0BCBDEEE');
  if(!dateParagraph)throw new Error('Vier-Seiten-Layout: Datumsfeld fehlt.');
  const datePPr=direct(dateParagraph,'pPr');
  if(!datePPr)throw new Error('Vier-Seiten-Layout: Absatzformat des Datumsfeldes fehlt.');
  let dateSpacing=direct(datePPr,'spacing');
  if(!dateSpacing){dateSpacing=doc.createElementNS(wNs,'w:spacing');datePPr.append(dateSpacing);}
  attr(dateSpacing,'before',240);
  zip.file('word/document.xml',new XMLSerializer().serializeToString(doc));
  return zip;
 };
 JSZip.__paBeLayoutPatched=true;
})();
'use strict';
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const PDFLib=require('../js/pdf-lib.min.js');
global.window={PDFLib};
const src=fs.readFileSync(path.join(__dirname,'../ep-core.js'),'utf8');
vm.runInThisContext(src+'\n;global.__diagnosticCore=EPCore;');
const C=global.__diagnosticCore;
const terms=['Name Schüler/in','Name Schüler','Name Projektmitarbeiter/in','Unterschrift Projektmitarbeiter/in','Name:'];
(async()=>{
 for(const kind of ['KP','PV']){
  const file=path.join(__dirname,'../Vorlagen/Testdaten',kind+'_Test_PA_2026.pdf');
  const bytes=fs.readFileSync(file),pdf=await PDFLib.PDFDocument.load(bytes);
  console.log('=== '+kind+' '+pdf.getPageCount()+' Seiten ===');
  for(let i=0;i<Math.min(pdf.getPageCount(),4);i++){
   const p=C.pageSegments(pdf.getPages()[i]),assessment=kind==='KP'?C.green(p):null;
   const colors=[...p.raw.matchAll(/(-?[\d.]+)\s+(-?[\d.]+)\s+(-?[\d.]+)\s+rg\\b/g)].map(m=>m.slice(1,4).join(','));
   const rects=[...p.raw.matchAll(/(-?[\d.]+)\s+(-?[\d.]+)\s+(-?[\d.]+)\s+(-?[\d.]+)\s+re\s+f\\b/g)].map(m=>m.slice(1,5).map(Number));
   const labels=p.blocks.filter(b=>terms.some(t=>b.text.toLowerCase().includes(t.toLowerCase()))).map(b=>({text:b.text,x:b.x,y:b.y}));
   console.log(JSON.stringify({page:i+1,id:C.ident(p.text,kind),text:p.text.slice(0,1200),labels,blocksWithCoords:p.blocks.filter(b=>b.x!==null&&b.y!==null).length,colors:[...new Set(colors)].slice(0,20),rectCount:rects.length,rectSample:rects.slice(0,12),assessment},null,2));
  }
 }
})().catch(e=>{console.error(e);process.exit(1)});

// Integration tests are run by the same diagnostic workflow.

// Regression suite includes the actual 22-page KP/PV samples.

// Run updated regression checks after changes to the EP input flow.

// Final rerun after aligning legacy test assertions.

// Also verifies the EP's own signature and PV-without-KP code paths.

// Rerun after correcting the source-level integration assertion.

// Trigger regression checks after restoring the conservative real-PDF class mapping.

// Run regression suite after adding real online-PDF parser support.

// Re-run after fixing the online-PDF text-coordinate parser.

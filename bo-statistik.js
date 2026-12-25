'use strict';
(()=>{
const $=id=>document.getElementById(id);
let report=null;
const norm=s=>String(s??'').trim().toLowerCase().replace(/\s+/g,'');
const esc=s=>String(s??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
function colIndex(ref){let n=0;for(const c of ref.replace(/[0-9]/g,''))n=n*26+c.charCodeAt(0)-64;return n-1;}
function cellVal(cell,shared){const type=cell.getAttribute('t'),v=cell.getElementsByTagNameNS('*','v')[0];if(type==='inlineStr')return cell.getElementsByTagNameNS('*','t')[0]?.textContent||'';if(!v)return '';const raw=v.textContent;if(type==='s')return shared[Number(raw)]??'';return raw;}
async function parseXlsx(file){
 const zip=await JSZip.loadAsync(await file.arrayBuffer());
 const wb=zip.file('xl/workbook.xml'),relsFile=zip.file('xl/_rels/workbook.xml.rels');
 if(!wb||!relsFile)throw Error('Keine gültige Excel-Arbeitsmappe (.xlsx).');
 const wbXml=new DOMParser().parseFromString(await wb.async('text'),'application/xml'),relXml=new DOMParser().parseFromString(await relsFile.async('text'),'application/xml');
 const sharedFile=zip.file('xl/sharedStrings.xml'),shared=[];
 if(sharedFile){const x=new DOMParser().parseFromString(await sharedFile.async('text'),'application/xml');for(const si of [...x.getElementsByTagNameNS('*','si')])shared.push([...si.getElementsByTagNameNS('*','t')].map(t=>t.textContent).join(''));}
 const rels={};for(const r of [...relXml.getElementsByTagNameNS('*','Relationship')])rels[r.getAttribute('Id')]=r.getAttribute('Target');
 const sheets=[...wbXml.getElementsByTagNameNS('*','sheet')],classes=[];
 for(const sh of sheets){
  const name=sh.getAttribute('name').trim().toLowerCase();if(!/^[78][a-z]$/.test(name))continue;
  const target=rels[sh.getAttribute('r:id')];if(!target)continue;
  const path=target.startsWith('/')?target.slice(1):('xl/'+target).replace(/\/[^/]+\/\.\.\//g,'/');
  const file=zip.file(path);if(!file)continue;
  const xml=new DOMParser().parseFromString(await file.async('text'),'application/xml');
  const rows=[...xml.getElementsByTagNameNS('*','sheetData')].flatMap(d=>[...d.getElementsByTagNameNS('*','row')]);
  let headerRow=-1,genderCol=-1;
  for(let ri=0;ri<Math.min(rows.length,20);ri++){
   const cells=[...rows[ri].getElementsByTagNameNS('*','c')];
   for(const c of cells){const value=norm(cellVal(c,shared));if(value==='geschlecht'){headerRow=ri;genderCol=colIndex(c.getAttribute('r'));break;}}
   if(genderCol>=0)break;
  }
  if(genderCol<0)throw Error('Im Tabellenreiter „'+name+'“ fehlt die Spaltenüberschrift „Geschlecht“.');
  const count={weibl:0,maennl:0,divers:0,unknown:0};
  for(let ri=headerRow+1;ri<rows.length;ri++){
   const cells=[...rows[ri].getElementsByTagNameNS('*','c')],c=cells.find(x=>colIndex(x.getAttribute('r'))===genderCol);
   const v=norm(cellVal(c,shared));if(!v)continue;
   if(v==='weibl.'||v==='weiblich'||v==='weibl')count.weibl++;
   else if(v==='männl.'||v==='maennl.'||v==='männlich'||v==='maennlich'||v==='männl')count.maennl++;
   else if(v==='divers')count.divers++;
   else count.unknown++;
  }
  classes.push({name,count,total:count.weibl+count.maennl+count.divers+count.unknown});
 }
 if(!classes.length)throw Error('Keine passenden Tabellenreiter 7a–7z oder 8a–8z gefunden.');
 classes.sort((a,b)=>a.name.localeCompare(b.name,'de'));
 return classes;
}
const sum=arr=>arr.reduce((a,x)=>({weibl:a.weibl+x.count.weibl,maennl:a.maennl+x.count.maennl,divers:a.divers+x.count.divers,unknown:a.unknown+x.count.unknown,total:a.total+x.total}),{weibl:0,maennl:0,divers:0,unknown:0,total:0});
function tr(label,c){return '<tr><td>'+esc(label)+'</td><td>'+c.weibl+'</td><td>'+c.maennl+'</td><td>'+c.divers+'</td><td>'+(c.weibl+c.maennl+c.divers)+'</td></tr>';}
function table(rows){return '<table class="stat-table"><thead><tr><th>Bereich</th><th>weibl.</th><th>männl.</th><th>divers</th><th>gesamt</th></tr></thead><tbody>'+rows+'</tbody></table>';}
function render(){
 const all=sum(report.classes),g7=sum(report.classes.filter(x=>x.name.startsWith('7'))),g8=sum(report.classes.filter(x=>x.name.startsWith('8')));
 $('kpis').innerHTML=[['Teilnehmende gesamt',all.total-all.unknown],['weiblich',all.weibl],['männlich',all.maennl],['divers',all.divers],['Unbekannt / prüfen',all.unknown]].map(([l,n])=>'<div class="stat-kpi"><span>'+l+'</span><strong>'+n+'</strong></div>').join('');
 $('gradeTables').innerHTML=table(tr('Klassenstufe 7',g7)+tr('Klassenstufe 8',g8));
 $('classTable').innerHTML=table(report.classes.map(x=>tr(x.name,x.count)).join('')+'<tr><th>Gesamt</th><th>'+all.weibl+'</th><th>'+all.maennl+'</th><th>'+all.divers+'</th><th>'+(all.weibl+all.maennl+all.divers)+'</th></tr>');
 $('results').hidden=false;
}
$('excelFile').addEventListener('change',async e=>{const f=e.target.files?.[0];if(!f)return;$('status').textContent='Excel-Datei wird lokal ausgewertet …';try{report={classes:await parseXlsx(f),file:f.name};render();$('status').textContent='Auswertung abgeschlossen: '+report.classes.length+' Klassenblätter aus „'+f.name+'“.';}catch(err){report=null;$('results').hidden=true;$('status').textContent='Auswertung nicht möglich: '+err.message;}});
$('csv').addEventListener('click',()=>{if(!report)return;const rows=[['Bereich','weibl.','männl.','divers','gesamt'],...report.classes.map(x=>[x.name,x.count.weibl,x.count.maennl,x.count.divers,x.count.weibl+x.count.maennl+x.count.divers]),['Klassenstufe 7',...(()=>{const x=sum(report.classes.filter(c=>c.name.startsWith('7')));return [x.weibl,x.maennl,x.divers,x.weibl+x.maennl+x.divers]})()],['Klassenstufe 8',...(()=>{const x=sum(report.classes.filter(c=>c.name.startsWith('8')));return [x.weibl,x.maennl,x.divers,x.weibl+x.maennl+x.divers]})()]];const csv='\ufeff'+rows.map(r=>r.map(v=>'"'+String(v).replace(/"/g,'""')+'"').join(';')).join('\r\n');download(csv,'BO-Statistik.csv','text/csv;charset=utf-8');});
function download(content,name,type){const blob=new Blob([content],{type}),u=URL.createObjectURL(blob),a=document.createElement('a');a.href=u;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(u),15000);}
$('pdf').addEventListener('click',async()=>{if(!report)return;const pdf=await PDFLib.PDFDocument.create();let page=pdf.addPage([595.28,841.89]);const font=await pdf.embedFont(PDFLib.StandardFonts.Helvetica),bold=await pdf.embedFont(PDFLib.StandardFonts.HelveticaBold);const draw=(t,x,y,size=10,f=font)=>page.drawText(String(t),{x,y,size,font:f,color:PDFLib.rgb(.12,.16,.22)});const all=sum(report.classes),g7=sum(report.classes.filter(x=>x.name.startsWith('7'))),g8=sum(report.classes.filter(x=>x.name.startsWith('8')));let y=790;draw('BO-STATISTIK',45,y,18,bold);y-=20;draw('Quelle: '+report.file,45,y,9);y-=30;const rows=[['Bereich','weibl.','männl.','divers','gesamt'],['Klassenstufe 7',g7.weibl,g7.maennl,g7.divers,g7.weibl+g7.maennl+g7.divers],['Klassenstufe 8',g8.weibl,g8.maennl,g8.divers,g8.weibl+g8.maennl+g8.divers],...report.classes.map(c=>[c.name,c.count.weibl,c.count.maennl,c.count.divers,c.count.weibl+c.count.maennl+c.count.divers]),['Gesamt',all.weibl,all.maennl,all.divers,all.weibl+all.maennl+all.divers]];for(let ri=0;ri<rows.length;ri++){const row=rows[ri];if(y<60){const p=pdf.addPage([595.28,841.89]);y=790;page=p;}const xs=[45,310,370,430,490];row.forEach((v,i)=>draw(String(v),xs[i],y,ri===0?9:10,ri===0||ri===rows.length-1?bold:font));y-=20;}if(all.unknown){y-=10;draw('Nicht zugeordnete Geschlechtsangaben: '+all.unknown,45,y,9);}const bytes=await pdf.save();download(bytes,'BO-Statistik.pdf','application/pdf');});
})();
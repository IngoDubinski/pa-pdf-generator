/* Einheitliche, maskengesteuerte Lernsax-Ankündigung für Betriebserkundungen. */
'use strict';
(()=>{
 const date=s=>{if(!/^\d{4}-\d\d-\d\d$/.test(s||''))return '';const [y,m,d]=s.split('-');return d+'.'+m+'.'+y;};
 const shortDate=s=>{const value=date(s);return value?value.slice(0,6)+value.slice(-2):'TT.MM.JJ';};
 const weekday=(s,short=false)=>/^\d{4}-\d\d-\d\d$/.test(s||'')?new Intl.DateTimeFormat('de-DE',{weekday:short?'short':'long',timeZone:'UTC'}).format(new Date(s+'T12:00:00Z')):'Wochentag';
 const clean=s=>String(s||'').trim();
 function build(d){
  const company=clean(d.company)||'Betrieb';
  const subject='Betriebserkundung '+company+' am '+shortDate(d.date)+' ('+weekday(d.date)+')';
  const time=d.from&&d.to?d.from+' Uhr bis ca. '+d.to+' Uhr':d.from?d.from+' Uhr':'';
  const start=[d.meettime?d.meettime+' Uhr':'',clean(d.meeting)].filter(Boolean).join(' an ');
  const leader=[clean(d.leader),clean(d.companions)].filter(Boolean).join(', ')||'Praxisberater';
  const transport={
   ticket:'Bitte ein gültiges ÖPNV-Ticket bzw. Bildungsticket mitbringen.',
   provided:'Das benötigte ÖPNV-Ticket wird bereitgestellt.',
   refund:'Bitte ein gültiges ÖPNV-Ticket bzw. Bildungsticket mitbringen. Die Kosten können erstattet werden.',
   'ticket-id':'Bitte ein gültiges ÖPNV-Ticket bzw. Bildungsticket mitbringen. Bitte gültigen Personalausweis bzw. behelfsweise einen aktuellen Schülerausweis mitbringen.',
   'refund-id':'Bitte ein gültiges ÖPNV-Ticket bzw. Bildungsticket mitbringen. Bitte gültigen Personalausweis bzw. behelfsweise einen aktuellen Schülerausweis mitbringen. Die Kosten können erstattet werden.',
   custom:clean(d.hintsCustom)
  };
  const mode=d.returnMode||(d.aloneHome?'independent':d.returnPlace==='school'?'school':d.returnPlace==='klotzsche'?'klotzsche':'on_site');
  const returnText=mode==='on_site'
   ?'Die Veranstaltung endet vor Ort. Eine Rückbegleitung durch den Praxisberater bis ins Stadtgebiet Klotzsche ist nach Absprache möglich.'
   :mode==='independent'
    ?'Die Veranstaltung endet vor Ort. Die Schülerinnen und Schüler treten die Rückfahrt selbstständig an.'
    :mode==='school'
     ?'Nach der Veranstaltung erfolgt eine gemeinsame Rückfahrt zur Schule'+(d.returnTime?' (voraussichtlich '+d.returnTime+' Uhr)':'')+'.'
     :'Nach der Veranstaltung erfolgt eine gemeinsame Rückfahrt ins Stadtgebiet Klotzsche'+(d.returnTime?' (voraussichtlich '+d.returnTime+' Uhr)':'')+'.';
  const registration='Anmeldung beim Praxisberater persönlich'+(d.signup?' oder unter '+clean(d.signup):'');
  const lines=[
   'Betreff: '+subject,
   '',
   'Betriebserkundung: '+company,
   'Datum: '+date(d.date)+(d.date?' ('+weekday(d.date,true)+')':'')+(time?' – '+time:''),
   'Adresse: '+clean(d.address),
   '',
   'Programm:',
   clean(d.program),
   '',
   d.capacity?'Kapazität: '+d.capacity+' Plätze':'',
   d.deadline?'Anmeldefrist: '+date(d.deadline):'',
   'Start: '+start+(start?', ':'')+'Begleitung durch '+leader,
   'Teilnahme nur mit Zustimmung der Sorgeberechtigten/Eltern möglich.',
   transport[d.hints]||'',
   returnText,
   '',
   registration,
   d.privacyNoticeEnabled?clean(d.privacyNoticeText).replaceAll('{FIRMA}',company):'',
   '',
   '--',
   'Mit freundlichen Grüßen'
  ];
  return lines.filter((line,i)=>line!==''|| (i>0&&lines[i-1]!=='')).join('\r\n').replace(/\r\n{3,}/g,'\r\n\r\n').trim()+'\r\n';
 }
 function addLernsax(zip,folder,d){zip.file(folder+'13 Lernsax-Ankündigung.txt',build(d));}
 window.PABEAnnouncements={addLernsax,build};
})();

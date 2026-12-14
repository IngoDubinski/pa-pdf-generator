'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

const root = require('node:path').resolve(__dirname, '..');
const html = fs.readFileSync(root + '/antrag-be.html', 'utf8');
const app = fs.readFileSync(root + '/antrag-be-app.js', 'utf8');
const layout = fs.readFileSync(root + '/antrag-be-layout.js', 'utf8');
const css = fs.readFileSync(root + '/antrag-be.css', 'utf8');
const notices = fs.readFileSync(root + '/be-announcements.js', 'utf8');
const profile = fs.readFileSync(root + '/profil.js', 'utf8');

function sourceBetween(start, end) {
  const a = app.indexOf(start);
  assert.notEqual(a, -1, 'Funktionsanfang fehlt: ' + start);
  const b = app.indexOf(end, a);
  assert.notEqual(b, -1, 'Funktionsende fehlt: ' + end);
  return app.slice(a, b).trim();
}
function normClass(value) {
  return String(value || '').trim().replace(/^([0-9]+)([a-z])$/i, (_, n, l) => n + l.toLowerCase());
}
function getNameParts(value) {
  if (value && typeof value === 'object') {
    const first = String(value.firstName || '').trim();
    const last = String(value.lastName || '').trim();
    if (first || last) return [first, last];
    value = value.name;
  }
  const bits = String(value || '').trim().split(/\s+/).filter(Boolean);
  return bits.length < 2 ? ['', bits[0] || ''] : [bits.slice(0, -1).join(' '), bits.at(-1)];
}
function studentKey(st) {
  return normClass(st.cls) + '|' + String(st.name || [st.firstName, st.lastName].filter(Boolean).join(' '))
    .trim().replace(/\s+/g, ' ').toLocaleLowerCase('de');
}
function compareStudents(a, b) {
  const c = normClass(a.cls).localeCompare(normClass(b.cls), 'de', { numeric: true, sensitivity: 'base' });
  if (c) return c;
  const an = getNameParts(a), bn = getNameParts(b);
  return an[1].localeCompare(bn[1], 'de', { sensitivity: 'base' }) ||
    an[0].localeCompare(bn[0], 'de', { sensitivity: 'base' });
}
function esc(value) {
  return String(value ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;')
    .replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;');
}
function fmt(value) {
  if (!/^\d{4}-\d\d-\d\d$/.test(value || '')) return '';
  const [y, m, d] = value.split('-');
  const date = new Date(value + 'T12:00:00Z');
  return d + '.' + m + '.' + y + ' (' + ['So','Mo','Di','Mi','Do','Fr','Sa'][date.getUTCDay()] + ')';
}
function consentShortDate(value) {
  if (!/^\d{4}-\d\d-\d\d$/.test(value || '')) return 'TT.MM.JJ';
  const [y, m, d] = value.split('-');
  return d + '.' + m + '.' + y.slice(-2);
}
function consentWeekday(value) {
  if (!/^\d{4}-\d\d-\d\d$/.test(value || '')) return 'WOCHENTAG';
  return new Intl.DateTimeFormat('de-DE', { weekday: 'long', timeZone: 'UTC' })
    .format(new Date(value + 'T12:00:00Z'));
}

test('Antrag-BE-Skripte sind syntaktisch gültig', () => {
  assert.doesNotThrow(() => new vm.Script(app));
  assert.doesNotThrow(() => new vm.Script(layout));
});

test('Treffpunkt-Dropdown hat Standardwerte und Freitextoption', () => {
  assert.match(html, /<select id="meeting">[\s\S]*?Haupteingang der Schule[\s\S]*?Praxisberater-Büro[\s\S]*?Vor-Ort[\s\S]*?value="__custom__"/);
  assert.match(html, /<input id="meetingCustom"[^>]*hidden>/);
  assert.match(app, /if\(out\.meeting==='__custom__'\)out\.meeting=val\('meetingCustom'\)/);
  assert.match(app, /Bisheriger eigener Treffpunkt: /);
});

test('Treffpunkt wird in LernSax, E-Mail, Aushang und Einverständnisdaten verwendet', async () => {
  const lernSource = sourceBetween('function lernSaxText', '\n\nasync function aushangDocx');
  const emailSource = sourceBetween('function consentEmailText', '\nasync function consentPdf');
  const logisticsSource = sourceBetween('function consentLogistics', '\nfunction consentValues');
  const logistics = new Function('returnMode', logisticsSource + '; return consentLogistics;')(d => d.returnMode || 'on_site');
  const valuesSource = sourceBetween('function consentValues', '\nasync function loadConsentTemplate');
  const lern = new Function('normClass', 'returnDescription', lernSource + '; return lernSaxText;')(normClass, d => 'Rückkehrregelung');
  const email = new Function('consentShortDate', 'consentWeekday', 'consentLogistics',
    emailSource + '; return consentEmailText;')(consentShortDate, consentWeekday, logistics);
  const values = new Function('consentDate', 'compact', 'getNameParts', 'normClass',
    valuesSource + '; return consentValues;')(
      consentShortDate, value => String(value || '').split(/[,;\n]/).map(x => x.trim()).filter(Boolean),
      getNameParts, normClass
    );
  const event = { company: 'Testbetrieb', date: '2026-12-10', meettime: '09:00',
    meeting: 'Vor-Ort', from: '09:30', to: '12:00' };
  const students = [{ cls: '7a', name: 'Anna Beispiel', emails: ['eltern@example.de'] }];
  assert.match(lern(event, students), /Treff: 09:00 Uhr · Vor-Ort/);
  assert.match(email(event, students), /Treffpunkt: Vor-Ort um 09:00 Uhr/);
  assert.equal(values(event, students[0]).MEETING_PLACE, 'Vor-Ort');
  assert.doesNotMatch(lern(event, students), /Schultür/);
  assert.doesNotMatch(email(event, students), /Schultür/);
});

test('Aushang enthält Berufsfeld, Ausbildungsberufe, Treffpunkt und mindestens 14 Schülerzeilen', async () => {
  const aushangSource = sourceBetween('async function aushangDocx', '\nasync function schoolDoc');
  class FakeZip {
    constructor() { this.entries = new Map(); }
    file(name, value) { this.entries.set(name, value); return this; }
    async generateAsync() {
      return new TextEncoder().encode(this.entries.get('word/document.xml'));
    }
  }
  const build = new Function('Z', 'logoDataUrl', 'normClass', 'getNameParts',
    'compareStudents', 'esc', 'fmt',
    aushangSource + '; return aushangDocx;')(
      FakeZip, '', normClass, getNameParts, compareStudents, esc, fmt
    );
  const xml = new TextDecoder().decode(await build({
    company: 'Testbetrieb', date: '2026-12-10', meettime: '09:00', meeting: 'Vor-Ort',
    from: '09:30', to: '12:00', address: 'Teststraße 1',
    field: 'Gesundheit', jobs: 'Pflegefachfrau/-mann'
  }, [
    { cls: '7a', name: 'Zoe Beispiel' },
    { cls: '7a', name: 'Anna Muster' }
  ]));
  assert.match(xml, /Berufsfeld: Gesundheit · Ausbildungsberufe: Pflegefachfrau\/-mann/);
  assert.match(xml, /Treff: 09:00 Uhr Vor-Ort/);
  assert.match(xml, /Zustimmung der Eltern liegt vor/);
  assert.equal((xml.match(/<w:tr>/g) || []).length, 7);
  assert.ok(xml.indexOf('>Zoe</w:t>') < xml.indexOf('>Anna</w:t>'));

  class CapturingZip extends FakeZip {
    async generateAsync() { return this.entries; }
  }
  const logoBuilder = new Function('Z', 'logoDataUrl', 'normClass', 'getNameParts',
    'compareStudents', 'esc', 'fmt',
    aushangSource + '; return aushangDocx;')(
      CapturingZip, 'data:image/png;base64,iVBORw0KGgo=', normClass, getNameParts,
      compareStudents, esc, fmt
    );
  const previousBitmap = global.createImageBitmap;
  global.createImageBitmap = async () => ({ width: 20, height: 10, close() {} });
  try {
    const logoFiles = await logoBuilder({
      company: 'Testbetrieb', date: '2026-12-10', meettime: '09:00', meeting: 'Vor-Ort',
      from: '09:30', to: '12:00', address: 'Teststraße 1'
    }, [{ cls: '7a', name: 'Anna Muster' }]);
    assert.ok(logoFiles.has('word/media/logo.png'));
    assert.match(logoFiles.get('word/document.xml'), /r:embed="rIdLogo"/);
    assert.ok(logoFiles.get('word/_rels/document.xml.rels').includes('Target="media/logo.png"'));
  } finally {
    if (previousBitmap === undefined) delete global.createImageBitmap;
    else global.createImageBitmap = previousBitmap;
  }
});

test('Veranstaltungs-JSON v4 speichert die vollständige Veranstaltung und Teilnehmerliste', () => {
  assert.match(app, /version:6,event:data\(\),logo:/);
  assert.match(app, /roster:roster\.map/);
  assert.match(app, /selected:\[\.\.\.selected\]/);
  assert.match(app, /evReceived:\[\.\.\.evReceived\]/);
  assert.match(app, /emails:\[\.\.\.\(st\.emails\|\|\[\]\)\]/);
  assert.match(app, /Bisherige Freitextangabe: /);
});

test('Teilnehmer- und EV-Zähler bleiben im Dark Mode kontrastreich', () => {
  assert.match(css, /html\[data-theme="dark"\] \.be-counter/);
  assert.match(css, /html\[data-theme="dark"\] \.be-counter #selection/);
  assert.match(css, /html\[data-theme="dark"\] \.be-counter #evSummary/);
  assert.match(html, /id="selection"/);
  assert.match(html, /id="evSummary"/);
});

test('Forms-Import erkennt mehrere Mailspalten und dedupliziert Adressen über doppelte Anmeldungen', async () => {
  const formsSource = sourceBetween('async function parseFormsExcel(file)', '\n\nfunction render()');
  class XmlNode {
    constructor(localName, attributes = {}, children = [], text = '') {
      this.localName = localName; this.attributes = attributes; this.children = children; this._text = text;
    }
    getAttribute(name) { return this.attributes[name] || ''; }
    getAttributeNS(namespace, name) { return this.attributes[name] || this.attributes['r:' + name] || ''; }
    get textContent() { return this._text || this.children.map(x => x.textContent).join(''); }
    getElementsByTagNameNS(namespace, name) {
      const found = [];
      const visit = node => { for (const child of node.children) {
        if (name === '*' || child.localName === name) found.push(child);
        visit(child);
      }};
      visit(this); return found;
    }
  }
  class FakeDocument extends XmlNode { querySelector() { return null; } }
  const makeCell = (col, row, value) => new XmlNode('c', { r: col + row, t: 'inlineStr' },
    [new XmlNode('is', {}, [new XmlNode('t', {}, [], value)])]);
  const headers = ['Vorname','Nachname','Klasse','E-Mail-Adresse','E-Mail Eltern','Kontaktmail','Parent Email'];
  const rowsData = [
    headers,
    ['Anna','Muster','7A','anna@example.de; zweite@example.de','anna@example.de','kontakt@example.de','parent@example.de'],
    ['Anna','Muster','7a','zweite@example.de; extra@example.de','','',''],
    ['Bob','Beispiel','7b','bob@example.de','','',''],
    ['Cara','','7b','cara@example.de','','','']
  ];
  const colName = n => { let out = ''; while (n >= 0) { out = String.fromCharCode(n % 26 + 65) + out; n = Math.floor(n / 26) - 1; } return out; };
  const rows = rowsData.map((values, i) => new XmlNode('row', { r: String(i + 1) },
    values.map((value, col) => makeCell(colName(col), i + 1, value))));
  const workbook = new FakeDocument('workbook', {}, [
    new XmlNode('sheet', { 'r:id': 'rId1', id: 'rId1' })
  ]);
  const rels = new FakeDocument('Relationships', {}, [
    new XmlNode('Relationship', { Id: 'rId1', Target: 'worksheets/sheet1.xml' })
  ]);
  const worksheet = new FakeDocument('worksheet', {}, [
    new XmlNode('sheetData', {}, rows)
  ]);
  const docs = new Map([['workbook', workbook], ['rels', rels], ['worksheet', worksheet]]);
  class FakeDOMParser { parseFromString(value) { return docs.get(value) || new FakeDocument('empty'); } }
  const files = {
    'xl/workbook.xml': 'workbook',
    'xl/_rels/workbook.xml.rels': 'rels',
    'xl/worksheets/sheet1.xml': 'worksheet'
  };
  const fakeZip = { file(path) { return files[path] ? { async: async () => files[path] } : null; } };
  const Z = { loadAsync: async () => fakeZip };
  const parse = new Function('Z', 'DOMParser', 'normClass', 'getNameParts', 'studentKey',
    formsSource + '; return parseFormsExcel;')(Z, FakeDOMParser, normClass, getNameParts, studentKey);
  const result = await parse({});
  assert.equal(result.students.length, 2);
  assert.equal(result.duplicates, 1);
  assert.equal(result.incomplete, 1);
  assert.deepEqual(result.emailHeaders, ['E-Mail-Adresse','E-Mail Eltern','Kontaktmail','Parent Email']);
  assert.equal(result.emailCount, 6);
  assert.deepEqual(result.students[0].emails.sort(), [
    'anna@example.de','extra@example.de','kontakt@example.de','parent@example.de','zweite@example.de'
  ].sort());
  assert.deepEqual(result.students[1].emails, ['bob@example.de']);
});

test('Forms-Abgleich erhält Auswahl, EV-Häkchen und vorhandene E-Mail-Adressen', () => {
  assert.match(app, /const selectedKeys=new Set\(\[\.\.\.selected\]/);
  assert.match(app, /const receivedKeys=new Set\(\[\.\.\.evReceived\]/);
  assert.match(app, /emails:incoming\.emails\?\.length\?incoming\.emails:\(old\.emails\|\|\[\]\)/);
  assert.match(app, /selectedKeys\.add\(key\);added\+\+/);
  assert.match(app, /if\(!\(st\.emails\|\|\[\]\)\.length&&saved\?\.length\)st\.emails=saved/);
});

test('Transport- und Rückkehrangaben werden korrekt in die Word-Vorlage geschrieben', () => {
  assert.match(html, /value="Bus\+Bahn" selected/);
  assert.match(html, /value="Bus"/);
  assert.match(html, /value="zu Fuß"/);
  assert.match(app, /check\(62,tr==='bus'\|\|tr==='bus\+bahn'\);check\(63,tr==='bus\+bahn'\);check\(64,false\)/);
  assert.match(app, /85:returnDescription\(d\)/);
  assert.match(app, /73:shortDate\(d\.date\)\.slice\(0,6\)/);
  assert.match(app, /80:shortDate\(d\.date\)\.slice\(0,6\)/);
});

test('Entfernte Formularfelder bleiben entfernt; irrelevante Antragszeile wird geleert', () => {
  const fields = (app.match(/const FIELDS=\[([^\]]+)\]/) || [])[1] || '';
  assert.doesNotMatch(fields, /returnDate/);
  assert.doesNotMatch(html, /id="returnDate"|Abfahrtsdatum|Rückkehrdatum \(optional\)/);
  assert.match(app, /44:'',47:'',48:'',49:'',52:''/);
  assert.match(app, /check\(95,true\);check\(96,false\)/);
});

test('Hinweise sind optional, standardmäßig leer und werden gespeichert', () => {
  assert.match(html, /<select id="hints"><option value="" selected>Keine Angabe<\/option>/);
  assert.match(app, /'hints'/);
  assert.match(app, /Bisherige Freitextangabe: /);
});

test('Kopf- und Fußzeile zeigen dieselbe aktuelle Version', () => {
  assert.match(html, /Antrag BE <small>v0.1.46/);
  assert.match(html, /Antrag BE v0.1.46/);
  assert.match(html, /antrag-be-app\\.js\\?v=1676/);
});

test('Vier-Seiten-Layout hat alle fünf Absatzanker und das Datumfeld', () => {
  for (const id of ['68E9FCE4','1B646177','7A9FF9A1','22078DBE','15B1B982','0BCBDEEE']) {
    assert.ok(layout.includes(id), 'Layoutanker fehlt: ' + id);
  }
});

test('Offline-Zugriff blendet den Antrag-BE-Bereich ohne Freigabelink ein', () => {
  assert.match(html, /if\(PAAccess\.allowed\(\)\)document\.getElementById\('beApp'\)\.hidden=false/);
});


test('Allgemeiner Schulaushang und Lernsax-Werbung sind getrennte Ausgaben ohne Teilnehmerliste', () => {
  assert.match(html, /data-doc="schoolNotice"/);
  assert.match(html, /data-doc="lernSaxPromo"/);
  assert.match(app, /PABEAnnouncements\.addSchoolNotice/);
  assert.match(app, /PABEAnnouncements\.addLernsax/);
  assert.match(notices, /11 Schulaushang\.docx/);
  assert.match(notices, /12 Schulaushang\.pdf/);
  assert.match(notices, /13 Lernsax-Ankündigung\.txt/);
  assert.doesNotMatch(notices, /students\.map|selectedStudents|roster/);
  assert.match(profile, /obj\.announcements/);
});

test('Abgestimmte Ankündigungsregeln und optionales Firmenlogo sind vorhanden', () => { assert.match(html, /id="logoUpload"/); assert.match(html, /id="returnMode"/); assert.match(html, /id="privacyNoticeEnabled"/); assert.match(app, /Firmenlogo\//); assert.match(notices, /Du möchtest dabei sein\? Dann melde dich rechtzeitig an!/); assert.match(notices, /Zustimmung der Eltern bzw\. Sorgeberechtigten/); });

test('Firmenlogo-Export und bedingte Ankündigungstexte sind konfigurierbar', () => { assert.match(app, /logoUpload/); assert.match(app, /Firmenlogo\//); assert.match(app, /returnMode/); assert.match(app, /privacyNoticeEnabled/); assert.match(notices, /DATENSCHUTZ:d\.privacyNoticeEnabled\?/); assert.match(notices, /PLAETZE:d\.capacity/); assert.match(notices, /Du möchtest dabei sein\? Dann melde dich rechtzeitig an!/); });


test('Einverständniserklärung übernimmt passende Ticket- und Rückkehrhinweise', () => {
 assert.match(app,/function consentLogistics\(d\)/);
 assert.match(app,/Bitte ein gültiges ÖPNV-Ticket und einen Ausweis mitbringen/);
 assert.match(app,/gemeinsame Rückfahrt zur Schule/);
 assert.match(app,/Rückfahrt selbstständig/);
 assert.match(app,/consentLogistics\(d\)\.join\(nl\)/);
 assert.match(app,/consentLogistics\(d\)\.filter\(line=>!line\.startsWith\('Die Veranstaltung endet vor Ort\.'\)&&!line\.startsWith\('Nach der Veranstaltung erfolgt eine gemeinsame Rückfahrt'/);
 assert.match(app,/Zustimmung für die Exkursion/);
 assert.match(app,/Nach der Veranstaltung erfolgt eine gemeinsame Rückfahrt ins Stadtgebiet Klotzsche/);
 assert.match(app,/FIRST_NAME:student\?\(\[first,last\]\.filter\(Boolean\)\.join\(' '\)/);
});

test('Aushang bleibt kompakt und Einverständnis-Namenszeile überlappt nicht', () => {
 assert.match(app,/const bodyRows=ordered\.length\+3/);
 assert.match(app,/drawAt\(stubTitle,left,\{size:11,bold:true,underline:true\}\);y-=24/);
 assert.match(app,/Vorname: ____________________     Nachname: ____________________/);
 assert.match(app,/makeFieldParagraph\('Klasse: __________',360\)/);
 assert.doesNotMatch(app,/makeWritingSpace/);
});

test('Vier Rückkehrmodi steuern Einverständniserklärung und Folgeunterlagen einheitlich', () => {
 assert.match(html,/id="returnMode"/);
 assert.match(html,/value="on_site" selected/);
 assert.match(html,/value="independent"/);
 assert.match(html,/value="klotzsche"/);
 assert.match(html,/value="school"/);
 assert.doesNotMatch(html,/id="aloneHome"|id="returnPlace"/);
 assert.match(app,/function consentLogistics\(d\)/);
 assert.match(app,/optionale Rückbegleitung durch den Praxisberater bis ins Stadtgebiet Klotzsche/);
 assert.match(app,/selbstständige Rückfahrt der Schülerinnen und Schüler/);
 assert.match(app,/if\(mode==='on_site'\)/);
 assert.match(app,/if\(mode==='on_site'\)[\s\S]*?yesNoIndex/);
 assert.match(app,/returnDescription\(d\)/);
 assert.match(notices,/const mode=d\.returnMode/);
});


test('Serienbrief übernimmt Schülername und Klasse; Blanko-Felder haben zusätzlichen Schreibabstand', () => {
 assert.match(app,/student\?\s*'Vorname:   '\+/);
 assert.match(app,/student\?'Klasse:   '\+normClass\(student\.cls\)/);
 assert.match(app,/Vorname:   ____________________     Nachname:   ____________________/);
 assert.match(app,/drawAt\('Vorname:',left/);
 assert.match(app,/drawAt\('____________________',left\+54/);
});


test('Alles-Auswahl schaltet nur die Dokumente unter Durchführung/Auswertung gemeinsam', () => {
 assert.match(html, /id="selectAllDocuments"> Alles auswählen/);
 assert.match(html, /<input type="checkbox" data-doc="antrag" checked>/);
 assert.match(html, /<input type="checkbox" data-doc="feedback" checked>/);
 assert.match(html, /<input type="checkbox" data-doc="consent" checked>/);
 assert.match(app, /documentOptions=\[\.\.\.document\.querySelectorAll\('\.be-document-group \\[data-doc\\]'\)\]/);
 assert.match(app, /documentOptions\.forEach\(option=>option\.checked=selectAllDocuments\.checked\)/);
 assert.match(app, /selectAllDocuments\.indeterminate=documentOptions\.some/);
});


test('Serienbrief passt auf eine A4-Seite und verwendet durchgehend Arial', () => {
 assert.match(app,/const blankAfter=\[\[21,1\],\[19,2\],\[18,1\],\[16,1\],\[14,1\],\[11,1\],\[7,1\],\[5,1\],\[3,1\]\]/);
 assert.match(app,/for\(const key of \['ascii','hAnsi','eastAsia','cs'\]\)fonts\.setAttributeNS\(W,'w:'\+key,'Arial'\)/);
 assert.match(app,/const addConsentParagraph=text=>\{[\s\S]*?size\.setAttributeNS\(W,'w:val','22'\)/);
 assert.match(html,/antrag-be-app\.js\?v=1674/);
});


test('Ankündigungen wandeln escaped Steuerzeichen in echte Zeilenumbrüche um', () => {
 assert.match(notices,/replace\(\/\\\\r\\\\n\|\\\\n\|\\\\r\/g,'\\n'\)/);
 assert.match(notices,/ZEIT:d\.from&&d\.to\?d\.from\+'–'\+d\.to\+' Uhr'/);
 assert.match(html,/be-announcements\.js\?v=4/);
});


test('E-Mail-Versandtext übernimmt Ticketangaben ausschließlich aus der Maske', () => {
 assert.doesNotMatch(app,/Treffpunkt:[^;]+Bitte einen Fahrschein mitbringen/);
 assert.match(app,/Treffpunkt: '\+\(d\.meeting\|\|'Haupteingang der Schule'\)\+' um '\+\(d\.meettime\|\|'TREFFZEIT'\)\+' Uhr\.'\+nl\+/);
 assert.match(app,/consentLogistics\(d\)\.join\(nl\)/);
 assert.match(html,/antrag-be-app\\.js\\?v=1676/);
});


test('Ausweis-Hinweis nennt Personalausweis und ersatzweise aktuellen Schülerausweis', () => {
 assert.match(app,/Bitte gültigen Personalausweis bzw\. behelfsweise einen aktuellen Schülerausweis mitbringen\./);
 assert.doesNotMatch(app,/einen Ausweis mitbringen/);
 assert.match(html,/antrag-be-app\\.js\\?v=1677/);
});


test('Einverständnisformular bietet Schreibabstand zwischen Überschrift und Namensfeldern', () => {
 assert.match(app,/drawAt\(stubTitle,left,\{size:11,bold:true,underline:true\}\);y-=44/);
 assert.match(app,/block\.splice\(firstNameIndex\+1,0,makeFieldParagraph\(' ',0\),makeFieldParagraph\(nameLine,360\)\)/);
});

test('Beschädigte Schulaushang- und Lernsax-Vorlagen werden auf Standardtexte zurückgesetzt', () => {
 assert.match(ann,/function validTemplate\(text\)/);
 assert.match(ann,/\['\{TITEL\}','\{DATUM\}','\{PROGRAMM\}'\]\.every/);
 assert.match(ann,/if\(!validTemplate\(value\.schoolNotice\)\)value\.schoolNotice=defaults\.schoolNotice/);
 assert.match(ann,/if\(!validTemplate\(value\.lernSaxPromo\)\)value\.lernSaxPromo=defaults\.lernSaxPromo/);
 assert.match(html,/antrag-be-app\\.js\\?v=1678/);
});


test('Schulaushang 11 und 12 werden nicht mehr angeboten oder erzeugt', () => {
 assert.doesNotMatch(html,/data-doc="schoolNotice"/);
 assert.doesNotMatch(html,/schoolNoticeText/);
 assert.doesNotMatch(app,/addSchoolNotice\(zip/);
 assert.doesNotMatch(ann,/async function addSchoolNotice/);
 assert.match(app,/if\(chosen\.has\('lernSaxPromo'\)\)window\.PABEAnnouncements\.addLernsax/);
 assert.match(html,/antrag-be-app\\.js\\?v=1679/);
});


test('E-Mail-Versandtext enthält Betreff und Hinweis auf Papier-Vordrucke', () => {
 assert.match(app,/Falls Sie keinen Drucker haben, bekommt Ihr Kind beim Praxisberater auch Vordrucke dafür\./);
 assert.match(app,/const subject='Betriebserkundung '\+\(d\.company\|\|'Betrieb'\)\+' am '\+date\+' '\+\(weekday\)\+' – Bitte um Einverständniserklärung'/);
 assert.match(app,/emails\.join\(', '\)\+nl\+nl\+'Betreff: '\+subject/);
 assert.match(html,/antrag-be-app\.js\?v=1679/);
});


test('Lernsax-Ankündigung wird mit festem Aufbau vollständig aus der Maske generiert', () => {
 assert.match(ann,/Betreff: '\+subject/);
 assert.match(ann,/Betriebserkundung: '\+company/);
 assert.match(ann,/Datum: '\+date\(d\.date\)/);
 assert.match(ann,/Kapazität: '\+d\.capacity\+' Plätze/);
 assert.match(ann,/Anmeldefrist: '\+date\(d\.deadline\)/);
 assert.match(ann,/Teilnahme nur mit Zustimmung der Sorgeberechtigten\/Eltern möglich\./);
 assert.match(ann,/Mit freundlichen Grüßen/);
 assert.doesNotMatch(html,/lernSaxPromoText/);
 assert.match(html,/antrag-be-app\.js\?v=1680/);
});

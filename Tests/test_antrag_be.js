'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

const root = require('node:path').resolve(__dirname, '..');
const html = fs.readFileSync(root + '/antrag-be.html', 'utf8');
const app = fs.readFileSync(root + '/antrag-be-app.js', 'utf8');
const layout = fs.readFileSync(root + '/antrag-be-layout.js', 'utf8');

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
  const valuesSource = sourceBetween('function consentValues', '\nasync function loadConsentTemplate');
  const lern = new Function('normClass', lernSource + '; return lernSaxText;')(normClass);
  const email = new Function('consentShortDate', 'consentWeekday',
    emailSource + '; return consentEmailText;')(consentShortDate, consentWeekday);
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
  assert.equal((xml.match(/<w:tr>/g) || []).length, 16);
  assert.ok(xml.indexOf('Zoe</w:t>') < xml.indexOf('Anna</w:t>'));
});

test('Veranstaltungs-JSON v4 speichert die vollständige Veranstaltung und Teilnehmerliste', () => {
  assert.match(app, /version:4,event:data\(\),logo:/);
  assert.match(app, /roster:roster\.map/);
  assert.match(app, /selected:\[\.\.\.selected\]/);
  assert.match(app, /evReceived:\[\.\.\.evReceived\]/);
  assert.match(app, /emails:\[\.\.\.\(st\.emails\|\|\[\]\)\]/);
  assert.match(app, /Bisherige Freitextangabe: /);
});

test('Transport- und Rückkehrangaben werden korrekt in die Word-Vorlage geschrieben', () => {
  assert.match(html, /value="Bus\+Bahn" selected/);
  assert.match(html, /value="Bus"/);
  assert.match(html, /value="zu Fuß"/);
  assert.match(app, /check\(62,tr==='bus'\|\|tr==='bus\+bahn'\);check\(63,tr==='bus\+bahn'\);check\(64,false\)/);
  assert.match(app, /85:d\.returnPlace\|\|''/);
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
  assert.match(html, /Antrag BE \(Beta\) <small>v0\.1\.42/);
  assert.match(html, /Antrag BE \(Beta\) v0\.1\.42/);
  assert.match(html, /antrag-be-app\.js\?v=1658/);
});

test('Vier-Seiten-Layout hat alle fünf Absatzanker und das Datumfeld', () => {
  for (const id of ['68E9FCE4','1B646177','7A9FF9A1','22078DBE','15B1B982','0BCBDEEE']) {
    assert.ok(layout.includes(id), 'Layoutanker fehlt: ' + id);
  }
});

test('Offline-Zugriff blendet den Antrag-BE-Bereich ohne Freigabelink ein', () => {
  assert.match(html, /if\(PAAccess\.allowed\(\)\)document\.getElementById\('beApp'\)\.hidden=false/);
});

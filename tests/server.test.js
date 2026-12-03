// Run: node tests/server.test.js
// Runs the real server code against an in-memory fake of Google Sheets / Drive / Mail.
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const assert = require('assert');

function makeSheet(name) {
  const data = []; // 2D array, rows of values
  const width = () => data.reduce((m, r) => Math.max(m, r.length), 0);
  const range = (r, c, nr, nc) => ({
    getValues: () => Array.from({ length: nr }, (_, i) => Array.from({ length: nc }, (_, j) => (data[r - 1 + i] || [])[c - 1 + j] ?? '')),
    setValues: (vals) => { vals.forEach((row, i) => { data[r - 1 + i] = data[r - 1 + i] || []; row.forEach((v, j) => { data[r - 1 + i][c - 1 + j] = v; }); }); return range(r, c, nr, nc); },
    clearContent: () => { for (let i = 0; i < nr; i++) for (let j = 0; j < nc; j++) if (data[r - 1 + i]) data[r - 1 + i][c - 1 + j] = ''; trim(); },
    setFontWeight() { return this; }, setBackground() { return this; }
  });
  const trim = () => { while (data.length && data[data.length - 1].join('') === '') data.pop(); };
  return {
    name, data,
    getName: () => name,
    getRange: (r, c, nr = 1, nc = 1) => range(r, c, nr, nc),
    getDataRange: () => range(1, 1, Math.max(data.length, 1), Math.max(width(), 1)),
    getLastRow: () => { trim(); return data.length; },
    getLastColumn: () => width(),
    setFrozenRows() {}
  };
}

const sheets = { Sheet1: makeSheet('Sheet1') };
const mails = [];
const ss = {
  getSheetByName: (n) => sheets[n] || null,
  insertSheet: (n) => (sheets[n] = makeSheet(n)),
  getSheets: () => Object.values(sheets),
  deleteSheet: (s) => { delete sheets[s.name]; },
  toast: () => {}, getId: () => 'SS1', getName: () => 'Academy Ops',
  getUi: () => ({ createMenu: () => ({ addItem() { return this; }, addSeparator() { return this; }, addToUi() {} }) })
};
const pad = (n) => String(n).padStart(2, '0');
const ctx = {
  console,
  SpreadsheetApp: { getActive: () => ss },
  LockService: { getDocumentLock: () => ({ waitLock() {}, releaseLock() {} }) },
  Session: { getActiveUser: () => ({ getEmail: () => 'ops@example.com' }), getScriptTimeZone: () => 'Etc/UTC' },
  Utilities: {
    formatDate: (d, tz, f) => f === 'yyyy-MM-dd' ? `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}` : d.toISOString(),
    newBlob: (s, t, n) => ({ s, n }), zip: (b, n) => ({ files: b, n })
  },
  MailApp: { sendEmail: (o) => mails.push(o) },
  DriveApp: {
    getFoldersByName: () => ({ hasNext: () => false }),
    createFolder: () => ({ getFiles: () => ({ hasNext: () => false }) }),
    getFileById: () => ({ makeCopy: () => ({}) })
  },
  ScriptApp: { getProjectTriggers: () => [] },
  Logger: { log() {} }
};
vm.createContext(ctx);
const dir = path.join(__dirname, '..', 'apps-script');
fs.readdirSync(dir).filter(f => f.endsWith('.gs')).forEach(f => vm.runInContext(fs.readFileSync(path.join(dir, f), 'utf8'), ctx, { filename: f }));

const run = (code) => vm.runInContext(code, ctx);
const fresh = () => run('TABLE_MEMO_ = {}');

run('setup()');
assert.ok(sheets.Settings && sheets.Attendance && !sheets.Sheet1, 'tabs created');
run('setup()'); // idempotent
fresh();
assert.strictEqual(run('readTable_("Settings").length'), run('DEFAULT_SETTINGS.length'), 'settings not duplicated');

run('loadDemoData()'); fresh();
const dash = run('api_dashboard()');
assert.strictEqual(dash.rounds.length, 2);
const r1 = dash.rounds.find(r => r.round.id === 'DEMO-RND-1');
assert.strictEqual(r1.counts.total, 12);
console.log('round 1 counts', JSON.stringify(r1.counts), 'NPS', r1.feedback.nps, 'reenroll', r1.reenrollDue);
assert.ok(r1.counts['On Track'] > 0 && r1.counts['At Risk'] > 0 && r1.counts['Follow Up'] > 0 && r1.counts.streakFlags > 0);
assert.ok(r1.reenrollDue, 'round 1 ends in 18 days');

fresh();
const m = run('api_round("DEMO-RND-1")');
const first = m.students[0];
run(`api_saveAttendance("DEMO-S1-9", ${JSON.stringify({ [first.studentId]: 'P', [m.students[1].studentId]: 'A' })})`);
run(`api_saveAttendance("DEMO-S1-9", ${JSON.stringify({ [first.studentId]: 'L', [m.students[1].studentId]: '' })})`);
fresh();
const att = run('readTable_("Attendance").filter(a => a.SessionID === "DEMO-S1-9")');
assert.strictEqual(att.length, 1); assert.strictEqual(att[0].Mark, 'L');

run('api_addSessions("DEMO-RND-2", [{date:"2027-01-01", topic:"Extra"}])'); fresh();
assert.strictEqual(run('readTable_("Sessions").filter(s => s.RoundID === "DEMO-RND-2").length'), 9);

const add = run('api_addStudents("DEMO-RND-2", "Test Person, nour.adel@example.com\\nNew Person, new@example.com, +201000000000")');
assert.deepStrictEqual(JSON.parse(JSON.stringify(add)), { newStudents: 1, enrolled: 1, skipped: 1 });

fresh();
const fu = run('api_followUps()');
assert.ok(fu.length > 0 && fu[0].priority === 1 && fu[0].message.indexOf('{{') === -1);

fresh();
const c1 = run('api_certificates("DEMO-RND-1")');
const ids = c1.students.filter(s => s.eligible).map(s => s.studentId);
const iss = run(`api_issueCertificates("DEMO-RND-1", ${JSON.stringify(ids)})`);
assert.strictEqual(iss.issued.length, ids.length);
fresh();
const again = run(`api_issueCertificates("DEMO-RND-1", ${JSON.stringify(ids)})`);
assert.strictEqual(again.issued.length, 0, 'no duplicates');
fresh();
assert.strictEqual(String(run('getSettings_().CERT_NEXT_NUMBER')), String(ids.length + 1));
console.log('certificates', iss.issued.map(x => x.certId).join(' '));

fresh();
run('setSetting_("REPORT_EMAILS", "lead@example.com")'); fresh();
run("sendWeeklySummary()");
assert.ok(mails.length === 1 && /weekly summary/.test(mails[0].subject) && /Action needed/.test(mails[0].htmlBody));

fresh();
run('setSetting_("BACKUP_EMAIL", "backup@example.com")'); fresh();
const b = run('backupNow()');
assert.deepStrictEqual(Array.from(b), ['drive copy', 'emailed']);

fresh();
run('removeDemoData()'); fresh();
['Programs', 'Rounds', 'Sessions', 'Attendance', 'Feedback', 'Certificates', 'Enrollments'].forEach(t =>
  assert.strictEqual(run(`readTable_("${t}").length`), 0, t + ' cleared'));
assert.strictEqual(run('readTable_("Students").length'), 1, 'real student added later is kept');

console.log('\nserver test passed');

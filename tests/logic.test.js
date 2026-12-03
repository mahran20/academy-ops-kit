// Run: node tests/logic.test.js
// Tests the pure logic in apps-script/Logic.gs and syntax-checks every .gs file and the web app script.
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const assert = require('assert');

const dir = path.join(__dirname, '..', 'apps-script');
const L = require(path.join(dir, 'Logic.gs'));
let passed = 0;
const t = (name, fn) => { fn(); passed++; console.log('ok -', name); };

t('attendance %: late counts as present, excused not counted', () => {
  const s = L.attendanceStats(['P', 'L', 'A', 'E', '']);
  assert.strictEqual(s.held, 4);
  assert.strictEqual(s.counted, 3);
  assert.strictEqual(s.pct, 66.7);
});

t('trailing absences and longest streak', () => {
  const s = L.attendanceStats(['A', 'A', 'A', 'P', 'A', 'E', 'A']);
  assert.strictEqual(s.maxAbsenceStreak, 3);
  assert.strictEqual(s.trailingAbsences, 2); // excused does not break the streak
});

t('status thresholds', () => {
  const rules = { onTrackMin: 80, atRiskMin: 50, minSessions: 2 };
  assert.strictEqual(L.classifyStatus(L.attendanceStats(['P', 'P', 'P', 'P', 'A']), rules), 'On Track');   // 80
  assert.strictEqual(L.classifyStatus(L.attendanceStats(['P', 'A']), rules), 'At Risk');                    // 50
  assert.strictEqual(L.classifyStatus(L.attendanceStats(['P', 'A', 'A']), rules), 'Follow Up');             // 33.3
  assert.strictEqual(L.classifyStatus(L.attendanceStats(['P']), rules), 'Not started');                     // too early
});

t('streak flag even when % looks fine', () => {
  const s = L.attendanceStats(['P', 'P', 'P', 'P', 'P', 'P', 'P', 'P', 'A', 'A']);
  assert.strictEqual(s.pct, 80);
  assert.ok(L.needsStreakFlag(s, 2));
});

t('NPS', () => {
  const r = L.npsScore([10, 9, 8, 7, 6, 0, '', 'x', 11]);
  assert.strictEqual(r.n, 6);
  assert.strictEqual(r.nps, 0); // 2 promoters, 2 detractors
  assert.strictEqual(L.npsScore([]).nps, null);
});

t('average ignores blanks, keeps zero', () => {
  assert.strictEqual(L.average([5, '', 4, null, 0]), 3);
  assert.strictEqual(L.average(['']), null);
});

t('certificate id', () => {
  assert.strictEqual(L.formatCertId('acad', 2026, 7), 'ACAD-2026-0007');
  assert.strictEqual(L.formatCertId('X', 2026, 12345), 'X-2026-12345');
});

t('status moves', () => {
  const m = L.statusMoves({ a: 'On Track', b: 'At Risk' }, { a: 'At Risk', b: 'At Risk', c: 'On Track' });
  assert.deepStrictEqual(m, [{ key: 'a', from: 'On Track', to: 'At Risk' }]);
});

t('re-enrollment window', () => {
  assert.ok(L.reenrollDue('2026-12-21', '2026-12-03', 14, 21));
  assert.ok(!L.reenrollDue('2026-12-10', '2026-12-03', 14, 21));
  assert.ok(!L.reenrollDue('', '2026-12-03', 14, 21));
});

t('templates and links', () => {
  assert.strictEqual(L.fillTemplate('Hi {{FIRST_NAME}} — {{UNKNOWN}}', { FIRST_NAME: 'Nour' }), 'Hi Nour — {{UNKNOWN}}');
  assert.strictEqual(L.whatsappLink('+20 100 123 4567', 'hi there'), 'https://wa.me/201001234567?text=hi%20there');
  assert.strictEqual(L.whatsappLink('0020 100 123 4567'), 'https://wa.me/201001234567');
  assert.strictEqual(L.whatsappLink('123'), '');
});

t('csv guards formulas', () => {
  assert.strictEqual(L.toCsv([['=SUM(A1)', 'a"b', 3]]), '"\'=SUM(A1)","a""b","3"');
});

t('parse pasted students', () => {
  const p = L.parseStudentLines('Name\tEmail\nNour Adel\tNOUR@example.com\t+201\tDemo Co\n\nOmar, omar@example.com');
  assert.strictEqual(p.length, 2);
  assert.strictEqual(p[0].email, 'nour@example.com');
  assert.strictEqual(p[1].fullName, 'Omar');
});

// Syntax check: all .gs files compile together, and the web app <script> compiles.
const all = fs.readdirSync(dir).filter(f => f.endsWith('.gs')).map(f => fs.readFileSync(path.join(dir, f), 'utf8')).join('\n;\n');
new vm.Script(all, { filename: 'all.gs' });
const html = fs.readFileSync(path.join(dir, 'Index.html'), 'utf8');
[...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].forEach((m, i) => new vm.Script(m[1], { filename: 'Index.html#' + i }));
JSON.parse(fs.readFileSync(path.join(dir, 'appsscript.json'), 'utf8'));
passed++; console.log('ok - syntax check (.gs, Index.html, appsscript.json)');

console.log(`\n${passed} passed`);

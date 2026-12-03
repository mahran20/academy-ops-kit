/**
 * Logic.gs — pure functions (no Google services).
 * Everything here can be unit-tested in Node (see tests/logic.test.js).
 */

var MARK = { PRESENT: 'P', LATE: 'L', ABSENT: 'A', EXCUSED: 'E' };

var STATUS = {
  ON_TRACK: 'On Track',
  AT_RISK: 'At Risk',
  FOLLOW_UP: 'Follow Up',
  NOT_STARTED: 'Not started'
};

/**
 * Attendance stats for one student.
 * @param {string[]} marks marks in session order ('P','L','A','E' or '' = not recorded yet)
 * @return {{held:number, counted:number, present:number, absent:number, excused:number, pct:number|null, trailingAbsences:number, maxAbsenceStreak:number}}
 */
function attendanceStats(marks) {
  var s = { held: 0, counted: 0, present: 0, absent: 0, excused: 0, pct: null, trailingAbsences: 0, maxAbsenceStreak: 0 };
  var streak = 0;
  (marks || []).forEach(function (m) {
    m = String(m || '').trim().toUpperCase();
    if (!m) return;                       // attendance not taken for this session
    s.held++;
    if (m === MARK.EXCUSED) { s.excused++; return; } // excused: not counted, does not break or extend a streak
    s.counted++;
    if (m === MARK.PRESENT || m === MARK.LATE) {
      s.present++;
      streak = 0;
    } else {
      s.absent++;
      streak++;
      if (streak > s.maxAbsenceStreak) s.maxAbsenceStreak = streak;
    }
  });
  s.trailingAbsences = streak;
  s.pct = s.counted ? Math.round((s.present / s.counted) * 1000) / 10 : null;
  return s;
}

/**
 * Status from attendance %.
 * @param {{pct:number|null, counted:number}} stats
 * @param {{onTrackMin:number, atRiskMin:number, minSessions:number}} rules
 */
function classifyStatus(stats, rules) {
  if (!stats || stats.pct === null || stats.counted < (rules.minSessions || 1)) return STATUS.NOT_STARTED;
  if (stats.pct >= rules.onTrackMin) return STATUS.ON_TRACK;
  if (stats.pct >= rules.atRiskMin) return STATUS.AT_RISK;
  return STATUS.FOLLOW_UP;
}

/** True when the student has missed N sessions in a row most recently (even if their % looks fine). */
function needsStreakFlag(stats, n) {
  return !!stats && stats.trailingAbsences >= (n || 2);
}

/**
 * Net Promoter Score from 0–10 answers.
 * @return {{nps:number|null, n:number, promoters:number, passives:number, detractors:number}}
 */
function npsScore(scores) {
  var r = { nps: null, n: 0, promoters: 0, passives: 0, detractors: 0 };
  (scores || []).forEach(function (v) {
    if (v === '' || v === null || v === undefined) return;
    var x = Number(v);
    if (isNaN(x) || x < 0 || x > 10) return;
    r.n++;
    if (x >= 9) r.promoters++;
    else if (x >= 7) r.passives++;
    else r.detractors++;
  });
  if (r.n) r.nps = Math.round(((r.promoters - r.detractors) / r.n) * 100);
  return r;
}

/** Average of numeric values, 1 decimal; null if none. */
function average(values) {
  var nums = [];
  (values || []).forEach(function (v) {
    if (v === '' || v === null || v === undefined) return;
    var x = Number(v);
    if (!isNaN(x)) nums.push(x);
  });
  if (!nums.length) return null;
  var sum = nums.reduce(function (a, b) { return a + b; }, 0);
  return Math.round((sum / nums.length) * 10) / 10;
}

/** Certificate ID like ACAD-2026-0007. Numbers only go up; IDs are never reused. */
function formatCertId(prefix, year, n) {
  var num = String(n);
  while (num.length < 4) num = '0' + num;
  return String(prefix || 'CERT').toUpperCase() + '-' + year + '-' + num;
}

/**
 * Who moved between status categories since the last snapshot.
 * @param {Object<string,string>} prev key -> status
 * @param {Object<string,string>} curr key -> status
 * @return {{key:string, from:string, to:string}[]}
 */
function statusMoves(prev, curr) {
  var out = [];
  Object.keys(curr || {}).forEach(function (k) {
    var from = (prev || {})[k];
    if (from && from !== curr[k]) out.push({ key: k, from: from, to: curr[k] });
  });
  return out;
}

/** Whole days from a to b (dates or ISO strings), ignoring time of day. */
function daysBetween(a, b) {
  var d1 = toDateOnly_(a), d2 = toDateOnly_(b);
  return Math.round((d2 - d1) / 86400000);
}

function toDateOnly_(x) {
  var d = x instanceof Date ? new Date(x.getTime()) : new Date(String(x).length === 10 ? x + 'T00:00:00' : x);
  return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate());
}

/** A round is due for a re-enrollment pitch when it graduates in [fromDays, toDays] days. */
function reenrollDue(endDate, today, fromDays, toDays) {
  if (!endDate) return false;
  var d = daysBetween(today, endDate);
  return d >= fromDays && d <= toDays;
}

/** Replace {{KEY}} placeholders. Unknown keys are left as they are. */
function fillTemplate(text, vars) {
  return String(text || '').replace(/\{\{\s*([A-Z0-9_]+)\s*\}\}/gi, function (all, key) {
    var v = vars[key] !== undefined ? vars[key] : vars[String(key).toUpperCase()];
    return v === undefined || v === null ? all : String(v);
  });
}

/** wa.me link with a pre-filled message. Returns '' if the phone has too few digits. */
function whatsappLink(phone, message) {
  var digits = String(phone || '').replace(/\D/g, '').replace(/^00/, '');
  if (digits.length < 8) return '';
  return 'https://wa.me/' + digits + (message ? '?text=' + encodeURIComponent(message) : '');
}

/** CSV cell, quoted, with spreadsheet-formula injection guarded. */
function csvCell(v) {
  var s = v instanceof Date ? v.toISOString() : String(v === null || v === undefined ? '' : v);
  if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
  return '"' + s.replace(/"/g, '""') + '"';
}

function toCsv(rows) {
  return rows.map(function (r) { return r.map(csvCell).join(','); }).join('\r\n');
}

/** First name for friendly messages. */
function firstName(fullName) {
  return String(fullName || '').trim().split(/\s+/)[0] || '';
}

/** Short random id with a prefix, e.g. STU-7K2M9Q. */
function newId(prefix) {
  var chars = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789', s = '';
  for (var i = 0; i < 6; i++) s += chars.charAt(Math.floor(Math.random() * chars.length));
  return prefix + '-' + s;
}

/**
 * Parse pasted student lines: "Name, email, phone, company" (comma or tab separated).
 * Skips empty lines and a header row.
 */
function parseStudentLines(text) {
  return String(text || '').split(/\r?\n/).map(function (line) {
    var p = line.split(/\t|,/).map(function (x) { return x.trim(); });
    return { fullName: p[0] || '', email: (p[1] || '').toLowerCase(), phone: p[2] || '', company: p[3] || '' };
  }).filter(function (s) {
    return s.fullName && !/^(name|full ?name)$/i.test(s.fullName);
  });
}

if (typeof module !== 'undefined') {
  module.exports = {
    MARK: MARK, STATUS: STATUS, attendanceStats: attendanceStats, classifyStatus: classifyStatus,
    needsStreakFlag: needsStreakFlag, npsScore: npsScore, average: average, formatCertId: formatCertId,
    statusMoves: statusMoves, daysBetween: daysBetween, reenrollDue: reenrollDue, fillTemplate: fillTemplate,
    whatsappLink: whatsappLink, csvCell: csvCell, toCsv: toCsv, firstName: firstName, newId: newId,
    parseStudentLines: parseStudentLines
  };
}

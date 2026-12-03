/**
 * Academy Ops Kit — Google Sheets + Apps Script
 * Code.gs — schema, sheet helpers, menu, web app entry point, and the API used by Index.html.
 */

var APP_VERSION = '1.0.0';

/** Tabs and their header rows. Add a column at the END of a list and run Setup again — existing data is kept. */
var TABLES = {
  Settings:     ['Key', 'Value', 'Notes'],
  Programs:     ['ProgramID', 'Name', 'Language', 'Price', 'Currency', 'Active'],
  Rounds:       ['RoundID', 'ProgramID', 'Name', 'StartDate', 'EndDate', 'Instructor', 'Status'],
  Students:     ['StudentID', 'FullName', 'Email', 'Phone', 'Company', 'Country', 'CreatedAt'],
  Enrollments:  ['EnrollmentID', 'StudentID', 'RoundID', 'Status', 'EnrolledAt'],
  Sessions:     ['SessionID', 'RoundID', 'No', 'Date', 'Topic'],
  Attendance:   ['SessionID', 'StudentID', 'Mark', 'UpdatedAt', 'UpdatedBy'],
  Feedback:     ['Timestamp', 'RoundID', 'StudentID', 'SessionRating', 'InstructorRating', 'OpsRating', 'NPS', 'NextProgramInterest', 'Comment'],
  Certificates: ['CertID', 'StudentID', 'StudentName', 'RoundID', 'Program', 'IssuedAt', 'PdfUrl', 'EmailedAt', 'IssuedBy'],
  Snapshots:    ['Date', 'RoundID', 'StudentID', 'Status'],
  Activity:     ['Timestamp', 'User', 'Action', 'Details']
};

/** Default settings written on first setup. Edit values in the Settings tab, not here. */
var DEFAULT_SETTINGS = [
  ['ACADEMY_NAME', 'My Academy', 'Shown in the app, emails and certificates'],
  ['ON_TRACK_MIN', 80, 'Attendance % for On Track'],
  ['AT_RISK_MIN', 50, 'Attendance % for At Risk (below = Follow Up)'],
  ['MIN_SESSIONS_FOR_STATUS', 2, 'No status until this many sessions are recorded'],
  ['ABSENCE_STREAK_FLAG', 2, 'Flag students who missed this many sessions in a row'],
  ['REENROLL_FROM_DAYS', 14, 'Re-enrollment pitch window: days before graduation (from)'],
  ['REENROLL_TO_DAYS', 21, 'Re-enrollment pitch window: days before graduation (to)'],
  ['REPORT_EMAILS', '', 'Comma-separated emails for the weekly summary'],
  ['CERT_PREFIX', 'ACAD', 'Certificate ID prefix'],
  ['CERT_NEXT_NUMBER', 1, 'Next certificate number. Only goes up — never lower it'],
  ['CERT_MIN_ATTENDANCE', 80, 'Minimum attendance % to be eligible'],
  ['CERT_TEMPLATE_SLIDES_ID', '', 'Optional: Google Slides template with {{NAME}} {{PROGRAM}} {{ROUND}} {{DATE}} {{CERT_ID}}'],
  ['CERT_FOLDER_ID', '', 'Optional: Drive folder ID for certificate PDFs'],
  ['CERT_SEND_EMAIL', 'FALSE', 'TRUE = email the PDF to the student'],
  ['BACKUP_FOLDER_NAME', 'Academy Ops Backups', 'Drive folder for nightly copies'],
  ['BACKUP_EMAIL', '', 'Optional: email a ZIP of CSVs here every night (use a different account)'],
  ['BACKUP_KEEP', 30, 'How many Drive backup copies to keep'],
  ['MSG_AT_RISK', 'Hi {{FIRST_NAME}}, we missed you in the last sessions of {{ROUND}}. Is everything OK? Recordings are available, and I can help you catch up.', 'WhatsApp/email text for At Risk'],
  ['MSG_FOLLOW_UP', 'Hi {{FIRST_NAME}}, I noticed you have missed several sessions of {{ROUND}}. Can we have a quick call this week to find a plan that works for you?', 'WhatsApp/email text for Follow Up / missed in a row']
];

/* ------------------------------------------------------------------ menu & web app */

function onOpen() {
  SpreadsheetApp.getUi().createMenu('Academy Ops')
    .addItem('1. Set up / repair tabs', 'setup')
    .addItem('2. Load demo data', 'loadDemoData')
    .addItem('Remove demo data', 'removeDemoData')
    .addSeparator()
    .addItem('Send weekly summary now', 'sendWeeklySummary')
    .addItem('Back up now', 'backupNow')
    .addItem('Install weekly report + nightly backup', 'installTriggers')
    .addToUi();
}

function doGet() {
  return HtmlService.createTemplateFromFile('Index').evaluate()
    .setTitle(getSetting_('ACADEMY_NAME') + ' · Ops')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1')
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.DEFAULT);
}

/* ------------------------------------------------------------------ setup */

/** Creates missing tabs and headers, adds new columns, writes default settings. Safe to run any time. */
function setup() {
  var ss = SpreadsheetApp.getActive();
  Object.keys(TABLES).forEach(function (name) {
    var headers = TABLES[name];
    var sh = ss.getSheetByName(name) || ss.insertSheet(name);
    var lastCol = Math.max(sh.getLastColumn(), 1);
    var current = sh.getRange(1, 1, 1, lastCol).getValues()[0].filter(String);
    headers.forEach(function (h) {
      if (current.indexOf(h) === -1) { current.push(h); }
    });
    sh.getRange(1, 1, 1, current.length).setValues([current]).setFontWeight('bold').setBackground('#f1f3f4');
    sh.setFrozenRows(1);
  });

  TABLE_MEMO_ = {};
  var existing = readTable_('Settings').map(function (r) { return r.Key; });
  appendRows_('Settings', DEFAULT_SETTINGS.filter(function (r) { return existing.indexOf(r[0]) === -1; })
    .map(function (r) { return { Key: r[0], Value: r[1], Notes: r[2] }; }));

  var blank = ss.getSheetByName('Sheet1');
  if (blank && ss.getSheets().length > 1 && blank.getLastRow() === 0) ss.deleteSheet(blank);

  logActivity_('setup', 'v' + APP_VERSION);
  toast_('Setup done. Next: Academy Ops → Load demo data, or add your own programs and rounds.');
}

/* ------------------------------------------------------------------ sheet helpers */

var TABLE_MEMO_ = {};

function sheet_(name) {
  var sh = SpreadsheetApp.getActive().getSheetByName(name);
  if (!sh) throw new Error('Missing tab "' + name + '". Run Academy Ops → Set up / repair tabs.');
  return sh;
}

/** Reads a tab into objects keyed by header. One read per tab per request. */
function readTable_(name) {
  if (TABLE_MEMO_[name]) return TABLE_MEMO_[name].map(function (r) { return Object.assign({}, r); });
  var sh = sheet_(name);
  var values = sh.getDataRange().getValues();
  var headers = values.shift() || [];
  var rows = [];
  values.forEach(function (r, i) {
    if (r.join('') === '') return;
    var o = { _row: i + 2 };
    headers.forEach(function (h, j) { if (h) o[h] = r[j]; });
    rows.push(o);
  });
  TABLE_MEMO_[name] = rows;
  return rows.map(function (r) { return Object.assign({}, r); });
}

function headers_(name) {
  var sh = sheet_(name);
  return sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0];
}

function appendRows_(name, objects) {
  if (!objects.length) return;
  var h = headers_(name);
  var rows = objects.map(function (o) { return h.map(function (k) { return o[k] === undefined ? '' : o[k]; }); });
  var sh = sheet_(name);
  sh.getRange(sh.getLastRow() + 1, 1, rows.length, h.length).setValues(rows);
  delete TABLE_MEMO_[name];
}

function updateRow_(name, rowNumber, patch) {
  var h = headers_(name);
  var sh = sheet_(name);
  var range = sh.getRange(rowNumber, 1, 1, h.length);
  var row = range.getValues()[0];
  h.forEach(function (k, j) { if (patch[k] !== undefined) row[j] = patch[k]; });
  range.setValues([row]);
  delete TABLE_MEMO_[name];
}

/** Deletes rows by number in one rewrite (fast even for hundreds of rows). */
function deleteRows_(name, rowNumbers) {
  if (!rowNumbers.length) return;
  var sh = sheet_(name);
  var drop = {};
  rowNumbers.forEach(function (r) { drop[r] = true; });
  var last = sh.getLastRow(), cols = sh.getLastColumn();
  if (last < 2) return;
  var values = sh.getRange(2, 1, last - 1, cols).getValues();
  var keep = values.filter(function (row, i) { return !drop[i + 2]; });
  sh.getRange(2, 1, last - 1, cols).clearContent();
  if (keep.length) sh.getRange(2, 1, keep.length, cols).setValues(keep);
  delete TABLE_MEMO_[name];
}

function withLock_(fn) {
  var lock = LockService.getDocumentLock();
  lock.waitLock(20000);
  try { TABLE_MEMO_ = {}; return fn(); } finally { lock.releaseLock(); }
}

function getSettings_() {
  var o = {};
  readTable_('Settings').forEach(function (r) { if (r.Key) o[r.Key] = r.Value; });
  DEFAULT_SETTINGS.forEach(function (d) { if (o[d[0]] === undefined) o[d[0]] = d[1]; });
  return o;
}

function getSetting_(key) {
  try { return getSettings_()[key]; } catch (e) { return key === 'ACADEMY_NAME' ? 'Academy' : ''; }
}

function setSetting_(key, value) {
  var row = readTable_('Settings').filter(function (r) { return r.Key === key; })[0];
  if (row) updateRow_('Settings', row._row, { Value: value });
  else appendRows_('Settings', [{ Key: key, Value: value }]);
}

function rules_(s) {
  return {
    onTrackMin: Number(s.ON_TRACK_MIN) || 80,
    atRiskMin: Number(s.AT_RISK_MIN) || 50,
    minSessions: Number(s.MIN_SESSIONS_FOR_STATUS) || 1,
    streak: Number(s.ABSENCE_STREAK_FLAG) || 2
  };
}

function currentUser_() {
  try { return Session.getActiveUser().getEmail() || 'unknown'; } catch (e) { return 'unknown'; }
}

function logActivity_(action, details) {
  try {
    appendRows_('Activity', [{ Timestamp: new Date(), User: currentUser_(), Action: action, Details: typeof details === 'string' ? details : JSON.stringify(details) }]);
  } catch (e) { /* never block the real action because of the log */ }
}

function toast_(msg) {
  try { SpreadsheetApp.getActive().toast(msg, 'Academy Ops', 8); } catch (e) { Logger.log(msg); }
}

function iso_(d) {
  if (!d) return '';
  if (!(d instanceof Date)) return String(d);
  return Utilities.formatDate(d, Session.getScriptTimeZone(), 'yyyy-MM-dd');
}

/* ------------------------------------------------------------------ the model */

/** Builds the full picture for one round: students, sessions, marks, stats and status. */
function roundModel_(roundId, s) {
  s = s || getSettings_();
  var rules = rules_(s);
  var round = readTable_('Rounds').filter(function (r) { return r.RoundID === roundId; })[0];
  if (!round) throw new Error('Round not found: ' + roundId);
  var program = readTable_('Programs').filter(function (p) { return p.ProgramID === round.ProgramID; })[0] || {};
  var sessions = readTable_('Sessions').filter(function (x) { return x.RoundID === roundId; })
    .sort(function (a, b) { return (Number(a.No) || 0) - (Number(b.No) || 0) || (new Date(a.Date) - new Date(b.Date)); });
  var sessionIds = sessions.map(function (x) { return x.SessionID; });

  var students = {};
  readTable_('Students').forEach(function (st) { students[st.StudentID] = st; });

  var marks = {};
  readTable_('Attendance').forEach(function (a) {
    if (sessionIds.indexOf(a.SessionID) === -1) return;
    (marks[a.StudentID] = marks[a.StudentID] || {})[a.SessionID] = String(a.Mark || '').toUpperCase();
  });

  var certs = {};
  readTable_('Certificates').forEach(function (c) { if (c.RoundID === roundId) certs[c.StudentID] = c.CertID; });

  var list = readTable_('Enrollments').filter(function (e) {
    return e.RoundID === roundId && String(e.Status || 'Active') !== 'Withdrawn';
  }).map(function (e) {
    var st = students[e.StudentID] || { FullName: '(missing student)' };
    var row = sessionIds.map(function (id) { return (marks[e.StudentID] || {})[id] || ''; });
    var stats = attendanceStats(row);
    return {
      studentId: e.StudentID, name: st.FullName, email: st.Email || '', phone: String(st.Phone || ''),
      company: st.Company || '', marks: row, stats: stats,
      status: classifyStatus(stats, rules), streakFlag: needsStreakFlag(stats, rules.streak),
      certId: certs[e.StudentID] || ''
    };
  }).sort(function (a, b) { return String(a.name).localeCompare(String(b.name)); });

  return {
    round: { id: round.RoundID, name: round.Name, programId: round.ProgramID, programName: program.Name || '',
      start: iso_(round.StartDate), end: iso_(round.EndDate), instructor: round.Instructor || '', status: round.Status || '' },
    sessions: sessions.map(function (x) { return { id: x.SessionID, no: x.No, date: iso_(x.Date), topic: x.Topic || '' }; }),
    students: list,
    rules: rules
  };
}

function summarize_(model) {
  var c = { total: 0 };
  c[STATUS.ON_TRACK] = 0; c[STATUS.AT_RISK] = 0; c[STATUS.FOLLOW_UP] = 0; c[STATUS.NOT_STARTED] = 0;
  var pcts = [];
  model.students.forEach(function (st) {
    c.total++; c[st.status]++;
    if (st.stats.pct !== null) pcts.push(st.stats.pct);
  });
  c.streakFlags = model.students.filter(function (x) { return x.streakFlag; }).length;
  c.avgAttendance = average(pcts);
  return c;
}

function feedbackFor_(roundId) {
  var rows = readTable_('Feedback').filter(function (f) { return f.RoundID === roundId; });
  var n = npsScore(rows.map(function (f) { return f.NPS; }));
  var interested = rows.filter(function (f) { return /^(y|yes|true|1|interested)/i.test(String(f.NextProgramInterest)); }).length;
  return {
    responses: rows.length,
    nps: n.nps, promoters: n.promoters, passives: n.passives, detractors: n.detractors,
    session: average(rows.map(function (f) { return f.SessionRating; })),
    instructor: average(rows.map(function (f) { return f.InstructorRating; })),
    ops: average(rows.map(function (f) { return f.OpsRating; })),
    nextProgramInterest: interested,
    comments: rows.filter(function (f) { return String(f.Comment || '').trim(); }).slice(-5).map(function (f) { return String(f.Comment); })
  };
}

/* ------------------------------------------------------------------ API (called from Index.html) */

function api_dashboard() {
  var s = getSettings_();
  var today = new Date();
  var programs = readTable_('Programs');
  var rounds = readTable_('Rounds').filter(function (r) { return String(r.Status) !== 'Archived'; });
  var cards = rounds.map(function (r) {
    var m = roundModel_(r.RoundID, s);
    return {
      round: m.round,
      counts: summarize_(m),
      feedback: feedbackFor_(r.RoundID),
      reenrollDue: reenrollDue(r.EndDate, today, Number(s.REENROLL_FROM_DAYS), Number(s.REENROLL_TO_DAYS)),
      daysToEnd: r.EndDate ? daysBetween(today, r.EndDate) : null,
      sessionsHeld: m.sessions.filter(function (x) { return x.date && x.date <= iso_(today); }).length,
      sessionsTotal: m.sessions.length
    };
  });
  return {
    academy: s.ACADEMY_NAME, version: APP_VERSION, user: currentUser_(),
    programs: programs.map(function (p) { return { id: p.ProgramID, name: p.Name }; }),
    rounds: cards
  };
}

function api_round(roundId) {
  var m = roundModel_(roundId);
  m.counts = summarize_(m);
  m.feedback = feedbackFor_(roundId);
  return m;
}

/** marks: {studentId: 'P'|'A'|'L'|'E'|''} for one session. */
function api_saveAttendance(sessionId, marks) {
  return withLock_(function () {
    var now = new Date(), who = currentUser_();
    var rows = readTable_('Attendance').filter(function (a) { return a.SessionID === sessionId; });
    var byStudent = {};
    rows.forEach(function (r) { byStudent[r.StudentID] = r; });
    var add = [], changed = 0, removeRows = [];
    Object.keys(marks).forEach(function (sid) {
      var m = String(marks[sid] || '').toUpperCase();
      if (m && 'PALE'.indexOf(m) === -1) throw new Error('Unknown mark: ' + m);
      var ex = byStudent[sid];
      if (ex && !m) { removeRows.push(ex._row); changed++; }
      else if (ex && String(ex.Mark).toUpperCase() !== m) { updateRow_('Attendance', ex._row, { Mark: m, UpdatedAt: now, UpdatedBy: who }); changed++; }
      else if (!ex && m) add.push({ SessionID: sessionId, StudentID: sid, Mark: m, UpdatedAt: now, UpdatedBy: who });
    });
    appendRows_('Attendance', add);
    if (removeRows.length) deleteRows_('Attendance', removeRows);
    logActivity_('attendance', { session: sessionId, added: add.length, changed: changed });
    return { saved: add.length + changed };
  });
}

function api_addSessions(roundId, items) {
  return withLock_(function () {
    var existing = readTable_('Sessions').filter(function (x) { return x.RoundID === roundId; });
    var next = existing.reduce(function (m, x) { return Math.max(m, Number(x.No) || 0); }, 0);
    var add = (items || []).filter(function (i) { return i.date; }).map(function (i) {
      next++;
      return { SessionID: newId('SES'), RoundID: roundId, No: next, Date: new Date(i.date + 'T00:00:00'), Topic: i.topic || '' };
    });
    appendRows_('Sessions', add);
    logActivity_('add sessions', { round: roundId, count: add.length });
    return { added: add.length };
  });
}

/** Paste "Name, email, phone, company" lines; matches existing students by email. */
function api_addStudents(roundId, text) {
  return withLock_(function () {
    var people = parseStudentLines(text);
    var students = readTable_('Students');
    var byEmail = {};
    students.forEach(function (s) { if (s.Email) byEmail[String(s.Email).toLowerCase()] = s.StudentID; });
    var enrolled = {};
    readTable_('Enrollments').forEach(function (e) { if (e.RoundID === roundId) enrolled[e.StudentID] = true; });
    var newStudents = [], newEnrollments = [], skipped = 0;
    people.forEach(function (p) {
      var id = p.email && byEmail[p.email];
      if (!id) {
        id = newId('STU');
        newStudents.push({ StudentID: id, FullName: p.fullName, Email: p.email, Phone: p.phone, Company: p.company, CreatedAt: new Date() });
        if (p.email) byEmail[p.email] = id;
      }
      if (enrolled[id]) { skipped++; return; }
      enrolled[id] = true;
      newEnrollments.push({ EnrollmentID: newId('ENR'), StudentID: id, RoundID: roundId, Status: 'Active', EnrolledAt: new Date() });
    });
    appendRows_('Students', newStudents);
    appendRows_('Enrollments', newEnrollments);
    logActivity_('add students', { round: roundId, newStudents: newStudents.length, enrolled: newEnrollments.length, skipped: skipped });
    return { newStudents: newStudents.length, enrolled: newEnrollments.length, skipped: skipped };
  });
}

/** Everyone who needs a human touch: At Risk, Follow Up, or missed N in a row. */
function api_followUps() {
  var s = getSettings_();
  var out = [];
  readTable_('Rounds').filter(function (r) { return ['Completed', 'Archived'].indexOf(String(r.Status)) === -1; }).forEach(function (r) {
    var m = roundModel_(r.RoundID, s);
    m.students.forEach(function (st) {
      var urgent = st.status === STATUS.FOLLOW_UP || st.streakFlag;
      if (!urgent && st.status !== STATUS.AT_RISK) return;
      var tpl = urgent ? s.MSG_FOLLOW_UP : s.MSG_AT_RISK;
      var msg = fillTemplate(tpl, { FIRST_NAME: firstName(st.name), NAME: st.name, ROUND: m.round.name, PROGRAM: m.round.programName, ACADEMY: s.ACADEMY_NAME });
      out.push({
        round: m.round.name, roundId: m.round.id, studentId: st.studentId, name: st.name, email: st.email,
        status: st.status, pct: st.stats.pct, trailing: st.stats.trailingAbsences, streakFlag: st.streakFlag,
        priority: urgent ? 1 : 2, message: msg, whatsapp: whatsappLink(st.phone, msg),
        mailto: st.email ? 'mailto:' + st.email + '?subject=' + encodeURIComponent(m.round.name) + '&body=' + encodeURIComponent(msg) : ''
      });
    });
  });
  return out.sort(function (a, b) { return a.priority - b.priority || (a.pct || 0) - (b.pct || 0); });
}

function api_logContact(studentId, channel) {
  logActivity_('contacted student', { student: studentId, channel: channel });
  return true;
}

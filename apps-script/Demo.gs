/**
 * Demo.gs — fake data so you can try everything in 2 minutes. All demo IDs start with "DEMO-".
 * Names are invented and emails use example.com (reserved, never delivered).
 */

var DEMO_NAMES_ = ['Nour Adel', 'Omar Fathy', 'Salma Hany', 'Youssef Kamal', 'Mariam Samir', 'Karim Tarek',
  'Laila Mostafa', 'Hassan Ali', 'Dina Magdy', 'Tamer Nabil', 'Rana Hesham', 'Ahmed Zaki'];

/** Marks per student for the 8 past sessions of round 1: gives a mix of On Track / At Risk / Follow Up / missed-in-a-row. */
var DEMO_PATTERNS_ = ['PPPPPPPP', 'PPPLPPPP', 'PPPPPPAA', 'PAPPAPPA', 'PPAPAAPP', 'PAAPAAPA',
  'APAAAPAA', 'PPPPPEPP', 'PPPPPPPA', 'LPPAPPPP', 'PPAAPPPP', 'PAPAPAPA'];

function loadDemoData() {
  setup();
  removeDemoData(true);
  var now = new Date();
  var day = 86400000;
  var d = function (offset) { var x = new Date(now.getTime() + offset * day); x.setHours(0, 0, 0, 0); return x; };

  appendRows_('Programs', [
    { ProgramID: 'DEMO-PRG-1', Name: 'Financial Modeling Essentials', Language: 'English', Price: 900, Currency: 'USD', Active: true },
    { ProgramID: 'DEMO-PRG-2', Name: 'AI for Business Teams', Language: 'Arabic', Price: 700, Currency: 'USD', Active: true }
  ]);
  appendRows_('Rounds', [
    { RoundID: 'DEMO-RND-1', ProgramID: 'DEMO-PRG-1', Name: 'FME — Round 3', StartDate: d(-28), EndDate: d(18), Instructor: 'Demo Instructor', Status: 'Running' },
    { RoundID: 'DEMO-RND-2', ProgramID: 'DEMO-PRG-2', Name: 'AIBT — Round 1', StartDate: d(-7), EndDate: d(45), Instructor: 'Demo Instructor', Status: 'Running' }
  ]);

  var students = DEMO_NAMES_.map(function (n, i) {
    return { StudentID: 'DEMO-STU-' + (i + 1), FullName: n, Email: n.toLowerCase().replace(/\s+/g, '.') + '@example.com',
      Phone: '', Company: 'Demo Co', Country: 'Demo', CreatedAt: now };
  });
  appendRows_('Students', students);

  var enrollments = [];
  students.forEach(function (st, i) {
    enrollments.push({ EnrollmentID: 'DEMO-ENR-1-' + (i + 1), StudentID: st.StudentID, RoundID: 'DEMO-RND-1', Status: 'Active', EnrolledAt: d(-30) });
    if (i < 6) enrollments.push({ EnrollmentID: 'DEMO-ENR-2-' + (i + 1), StudentID: st.StudentID, RoundID: 'DEMO-RND-2', Status: 'Active', EnrolledAt: d(-10) });
  });
  appendRows_('Enrollments', enrollments);

  var sessions = [], attendance = [];
  for (var k = 0; k < 12; k++) {   // round 1: 12 sessions twice a week, 8 already held
    sessions.push({ SessionID: 'DEMO-S1-' + (k + 1), RoundID: 'DEMO-RND-1', No: k + 1, Date: d(-27 + k * 4), Topic: 'Module ' + (k + 1) });
  }
  for (var j = 0; j < 8; j++) {    // round 2: 8 weekly sessions, 2 held
    sessions.push({ SessionID: 'DEMO-S2-' + (j + 1), RoundID: 'DEMO-RND-2', No: j + 1, Date: d(-6 + j * 7), Topic: 'Week ' + (j + 1) });
  }
  appendRows_('Sessions', sessions);

  students.forEach(function (st, i) {
    DEMO_PATTERNS_[i].split('').forEach(function (m, k) {
      attendance.push({ SessionID: 'DEMO-S1-' + (k + 1), StudentID: st.StudentID, Mark: m, UpdatedAt: now, UpdatedBy: 'demo' });
    });
    if (i < 6) ['P', i % 3 ? 'P' : 'A'].forEach(function (m, k) {
      attendance.push({ SessionID: 'DEMO-S2-' + (k + 1), StudentID: st.StudentID, Mark: m, UpdatedAt: now, UpdatedBy: 'demo' });
    });
  });
  appendRows_('Attendance', attendance);

  var comments = ['Very practical, loved the Excel cases', 'Sessions run a bit long', 'Great instructor', '', 'More templates please', '', 'Zoom link came late once', ''];
  var nps = [10, 9, 8, 10, 6, 9, 7, 10];
  appendRows_('Feedback', nps.map(function (n, i) {
    return { Timestamp: d(-3), RoundID: 'DEMO-RND-1', StudentID: 'DEMO-STU-' + (i + 1), SessionRating: [5, 5, 4, 5, 3, 4, 4, 5][i],
      InstructorRating: [5, 5, 5, 5, 4, 5, 4, 5][i], OpsRating: [4, 5, 4, 5, 3, 4, 3, 5][i], NPS: n,
      NextProgramInterest: i % 2 ? 'Yes' : 'Maybe', Comment: comments[i] };
  }));

  logActivity_('demo data', 'loaded');
  toast_('Demo data loaded. Open the web app (Deploy → Test deployments) to explore.');
}

/** Deletes every row whose first column starts with DEMO- (and demo attendance/feedback/certificates). */
function removeDemoData(silent) {
  ['Attendance', 'Feedback', 'Certificates', 'Snapshots', 'Sessions', 'Enrollments', 'Students', 'Rounds', 'Programs'].forEach(function (t) {
    var rows = readTable_(t).filter(function (r) {
      return Object.keys(r).some(function (k) { return k !== '_row' && /^DEMO-/.test(String(r[k])); });
    }).map(function (r) { return r._row; });
    if (rows.length) deleteRows_(t, rows);
  });
  if (silent !== true) {
    logActivity_('demo data', 'removed');
    toast_('Demo data removed.');
  }
}

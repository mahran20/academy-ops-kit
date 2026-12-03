/**
 * Reports.gs — weekly leadership summary (status counts, who moved, actions, feedback, re-enrollment window)
 * and the trigger installer.
 */

function sendWeeklySummary() {
  var s = getSettings_();
  var to = String(s.REPORT_EMAILS || '').trim();
  var report = buildWeeklySummary_(s);
  if (!to) {
    toast_('Add emails to REPORT_EMAILS in Settings first. Report was built but not sent.');
    return report;
  }
  MailApp.sendEmail({ to: to, subject: report.subject, htmlBody: report.html });
  logActivity_('weekly summary', { to: to, rounds: report.rounds });
  toast_('Weekly summary sent to ' + to);
  return report;
}

function buildWeeklySummary_(s) {
  s = s || getSettings_();
  var today = new Date();
  var students = {};
  readTable_('Students').forEach(function (x) { students[x.StudentID] = x.FullName; });

  // Last snapshot per round+student, to see who moved between categories.
  var prev = {};
  var snaps = readTable_('Snapshots');
  var lastDate = snaps.reduce(function (m, r) { var d = iso_(r.Date); return d > m ? d : m; }, '');
  snaps.forEach(function (r) { if (iso_(r.Date) === lastDate) prev[r.RoundID + '|' + r.StudentID] = r.Status; });

  var curr = {}, newSnaps = [], sections = [], roundsCount = 0;
  readTable_('Rounds').filter(function (r) { return ['Completed', 'Archived', 'Planned'].indexOf(String(r.Status)) === -1; })
    .forEach(function (r) {
      var m = roundModel_(r.RoundID, s);
      var c = summarize_(m);
      var fb = feedbackFor_(r.RoundID);
      roundsCount++;
      m.students.forEach(function (st) {
        var key = r.RoundID + '|' + st.studentId;
        curr[key] = st.status;
        newSnaps.push({ Date: today, RoundID: r.RoundID, StudentID: st.studentId, Status: st.status });
      });
      var moves = statusMoves(prev, curr).filter(function (x) { return x.key.indexOf(r.RoundID + '|') === 0; });
      var actions = m.students.filter(function (st) { return st.status === STATUS.FOLLOW_UP || st.streakFlag; })
        .map(function (st) { return esc_(st.name) + ' — ' + (st.streakFlag ? 'missed ' + st.stats.trailingAbsences + ' in a row' : st.stats.pct + '%'); });
      var due = reenrollDue(r.EndDate, today, Number(s.REENROLL_FROM_DAYS), Number(s.REENROLL_TO_DAYS));

      sections.push(
        '<h3 style="margin:18px 0 6px">' + esc_(m.round.programName) + ' · ' + esc_(m.round.name) + '</h3>' +
        '<p style="margin:0 0 6px">' + c.total + ' students · avg attendance ' + (c.avgAttendance === null ? '—' : c.avgAttendance + '%') + '</p>' +
        '<table cellpadding="6" style="border-collapse:collapse;font-size:14px"><tr>' +
          cell_('On Track', c[STATUS.ON_TRACK], '#e6f4ea') + cell_('At Risk', c[STATUS.AT_RISK], '#fef7e0') +
          cell_('Follow Up', c[STATUS.FOLLOW_UP], '#fce8e6') + cell_('Missed in a row', c.streakFlags, '#f1f3f4') +
        '</tr></table>' +
        (moves.length ? '<p style="margin:8px 0 2px"><b>Moved:</b> ' + moves.map(function (x) {
          return esc_(students[x.key.split('|')[1]] || x.key) + ' (' + x.from + ' → ' + x.to + ')';
        }).join(', ') + '</p>' : '') +
        (actions.length ? '<p style="margin:8px 0 2px"><b>Action needed:</b><br>' + actions.join('<br>') + '</p>' : '') +
        (fb.responses ? '<p style="margin:8px 0 2px"><b>Feedback:</b> ' + fb.responses + ' responses · NPS ' + fmt_(fb.nps) +
          ' · instructor ' + fmt_(fb.instructor) + '/5 · ops ' + fmt_(fb.ops) + '/5 · ' + fb.nextProgramInterest + ' interested in next program</p>' : '') +
        (due ? '<p style="margin:8px 0 2px;color:#b06000"><b>Re-enrollment:</b> graduates in ' + daysBetween(today, r.EndDate) +
          ' days — pitch the next program now.</p>' : '')
      );
    });

  appendRows_('Snapshots', newSnaps);

  var html = '<div style="font-family:Arial,sans-serif;color:#202124;max-width:680px">' +
    '<h2 style="margin:0 0 4px">' + esc_(s.ACADEMY_NAME) + ' — weekly summary</h2>' +
    '<p style="margin:0;color:#5f6368">' + iso_(today) + ' · ' + roundsCount + ' running rounds</p>' +
    (sections.join('') || '<p>No running rounds.</p>') + '</div>';
  return { subject: s.ACADEMY_NAME + ' — weekly summary ' + iso_(today), html: html, rounds: roundsCount };
}

function cell_(label, n, bg) {
  return '<td style="background:' + bg + ';border:1px solid #fff;text-align:center;min-width:90px"><b style="font-size:18px">' + n + '</b><br>' + label + '</td>';
}
function fmt_(x) { return x === null || x === undefined ? '—' : x; }
function esc_(x) { return String(x === null || x === undefined ? '' : x).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }

/** Weekly summary every Sunday ~8am and nightly backup ~2am (script time zone). Run once. */
function installTriggers() {
  ScriptApp.getProjectTriggers().forEach(function (t) {
    if (['sendWeeklySummary', 'backupNow'].indexOf(t.getHandlerFunction()) !== -1) ScriptApp.deleteTrigger(t);
  });
  ScriptApp.newTrigger('sendWeeklySummary').timeBased().onWeekDay(ScriptApp.WeekDay.SUNDAY).atHour(8).create();
  ScriptApp.newTrigger('backupNow').timeBased().everyDays(1).atHour(2).create();
  logActivity_('install triggers', 'weekly summary + nightly backup');
  toast_('Installed: weekly summary (Sunday 8am) and nightly backup (2am).');
}

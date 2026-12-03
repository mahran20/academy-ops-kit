/**
 * Certificates.gs — eligibility, unique IDs (never reused), optional PDF from a Slides template, optional email.
 */

function api_certificates(roundId) {
  var s = getSettings_();
  var m = roundModel_(roundId, s);
  var min = Number(s.CERT_MIN_ATTENDANCE) || 0;
  return {
    round: m.round,
    minAttendance: min,
    hasTemplate: !!String(s.CERT_TEMPLATE_SLIDES_ID || '').trim(),
    sendEmail: String(s.CERT_SEND_EMAIL).toUpperCase() === 'TRUE',
    nextId: formatCertId(s.CERT_PREFIX, new Date().getFullYear(), Number(s.CERT_NEXT_NUMBER) || 1),
    students: m.students.map(function (st) {
      return { studentId: st.studentId, name: st.name, email: st.email, pct: st.stats.pct,
        eligible: st.stats.pct !== null && st.stats.pct >= min, certId: st.certId };
    })
  };
}

/** Issues certificates for the given students. Skips anyone who already has one for this round. */
function api_issueCertificates(roundId, studentIds) {
  return withLock_(function () {
    var s = getSettings_();
    var m = roundModel_(roundId, s);
    var year = new Date().getFullYear();
    var next = Number(s.CERT_NEXT_NUMBER) || 1;

    // Safety: never go below the highest number already used (protects against a hand-edited setting).
    readTable_('Certificates').forEach(function (c) {
      var n = Number(String(c.CertID).split('-').pop());
      if (!isNaN(n) && n >= next) next = n + 1;
    });

    var wanted = {};
    (studentIds || []).forEach(function (id) { wanted[id] = true; });
    var issued = [], errors = [];
    var template = String(s.CERT_TEMPLATE_SLIDES_ID || '').trim();
    var folder = template ? certFolder_(s) : null;
    var sendEmail = String(s.CERT_SEND_EMAIL).toUpperCase() === 'TRUE';

    m.students.forEach(function (st) {
      if (!wanted[st.studentId] || st.certId) return;
      var certId = formatCertId(s.CERT_PREFIX, year, next++);
      // Reserve the number before anything that can fail, so an ID is never handed out twice.
      setSetting_('CERT_NEXT_NUMBER', next);
      var row = { CertID: certId, StudentID: st.studentId, StudentName: st.name, RoundID: roundId,
        Program: m.round.programName, IssuedAt: new Date(), PdfUrl: '', EmailedAt: '', IssuedBy: currentUser_() };
      try {
        if (template) {
          var pdf = makeCertificatePdf_(template, folder, {
            NAME: st.name, PROGRAM: m.round.programName, ROUND: m.round.name,
            DATE: Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'd MMMM yyyy'),
            CERT_ID: certId, ACADEMY: s.ACADEMY_NAME
          });
          row.PdfUrl = pdf.getUrl();
          if (sendEmail && st.email) {
            MailApp.sendEmail({
              to: st.email,
              subject: 'Your certificate — ' + m.round.programName,
              htmlBody: 'Hi ' + firstName(st.name) + ',<br><br>Congratulations on completing <b>' + m.round.programName +
                '</b>. Your certificate is attached (ID ' + certId + ').<br><br>' + s.ACADEMY_NAME,
              attachments: [pdf.getBlob()]
            });
            row.EmailedAt = new Date();
          }
        }
      } catch (e) {
        errors.push(st.name + ': ' + e.message);
      }
      appendRows_('Certificates', [row]);
      issued.push({ name: st.name, certId: certId, pdf: row.PdfUrl });
    });

    logActivity_('certificates', { round: roundId, issued: issued.length, errors: errors.length });
    return { issued: issued, errors: errors };
  });
}

function certFolder_(s) {
  var id = String(s.CERT_FOLDER_ID || '').trim();
  if (id) return DriveApp.getFolderById(id);
  var it = DriveApp.getFoldersByName('Academy Certificates');
  return it.hasNext() ? it.next() : DriveApp.createFolder('Academy Certificates');
}

/** Copies the Slides template, fills placeholders, exports a PDF, deletes the temp copy. */
function makeCertificatePdf_(templateId, folder, vars) {
  var copy = DriveApp.getFileById(templateId).makeCopy('tmp-' + vars.CERT_ID, folder);
  try {
    var deck = SlidesApp.openById(copy.getId());
    Object.keys(vars).forEach(function (k) { deck.replaceAllText('{{' + k + '}}', String(vars[k])); });
    deck.saveAndClose();
    var blob = copy.getAs(MimeType.PDF).setName(vars.CERT_ID + ' - ' + vars.NAME + '.pdf');
    return folder.createFile(blob);
  } finally {
    copy.setTrashed(true);
  }
}

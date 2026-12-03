/**
 * Backup.gs — nightly copy of the spreadsheet to Drive (keeps the last N),
 * plus an optional ZIP of CSVs emailed to another account.
 */

function backupNow() {
  var s = getSettings_();
  var ss = SpreadsheetApp.getActive();
  var stamp = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy-MM-dd HHmm');
  var done = [];

  // 1) Drive copy
  try {
    var name = String(s.BACKUP_FOLDER_NAME || 'Academy Ops Backups');
    var it = DriveApp.getFoldersByName(name);
    var folder = it.hasNext() ? it.next() : DriveApp.createFolder(name);
    DriveApp.getFileById(ss.getId()).makeCopy(ss.getName() + ' — backup ' + stamp, folder);
    pruneBackups_(folder, Number(s.BACKUP_KEEP) || 30);
    done.push('drive copy');
  } catch (e) { done.push('drive copy failed: ' + e.message); }

  // 2) Optional off-account email with CSVs
  var to = String(s.BACKUP_EMAIL || '').trim();
  if (to) {
    try {
      var blobs = Object.keys(TABLES).map(function (t) {
        var values = sheet_(t).getDataRange().getValues();
        return Utilities.newBlob('﻿' + toCsv(values), 'text/csv', t + '.csv');
      });
      var zip = Utilities.zip(blobs, 'backup-' + stamp.replace(' ', '-') + '.zip');
      MailApp.sendEmail({ to: to, subject: ss.getName() + ' — backup ' + stamp, body: 'Nightly backup attached (one CSV per tab).', attachments: [zip] });
      done.push('emailed');
    } catch (e) { done.push('email failed: ' + e.message); }
  }

  logActivity_('backup', done.join(', '));
  toast_('Backup: ' + done.join(', '));
  return done;
}

function pruneBackups_(folder, keep) {
  var files = [];
  var it = folder.getFiles();
  while (it.hasNext()) {
    var f = it.next();
    if (f.getName().indexOf('— backup ') !== -1) files.push(f);
  }
  files.sort(function (a, b) { return b.getDateCreated() - a.getDateCreated(); });
  files.slice(keep).forEach(function (f) { f.setTrashed(true); });
}

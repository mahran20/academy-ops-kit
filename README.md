# Academy Ops Kit

A free operations system for training academies, built on **Google Sheets + Apps Script**. No server, no subscription, no code to host — your data stays in a Google Sheet you own.

Built with [Claude](https://claude.ai) by someone running ops for an executive-education academy, then rebuilt as a clean, generic kit any academy can use.

## What it does

| Area | What you get |
|---|---|
| **Attendance** | Click-to-mark grid per round (Present / Absent / Late / Excused). Late counts as present; excused is left out of the %. |
| **Student status** | Every student is classified automatically: **On Track** (≥ 80%), **At Risk** (50–79%), **Follow Up** (< 50%). Thresholds live in Settings. |
| **Missed-in-a-row flag** | Flags anyone who missed 2 sessions in a row, even if their overall % still looks fine. |
| **Follow-ups** | One list of everyone who needs a human touch, with a personal message pre-filled and one-click **WhatsApp** / **Email**. Contacts are logged. |
| **Weekly summary email** | Leadership-ready: status counts per round, who moved between categories since last week, who needs action, feedback scores, re-enrollment window. |
| **Feedback & NPS** | NPS, session / instructor / ops ratings and next-program interest per round (connect your Google Form to the Feedback tab). |
| **Re-enrollment reminder** | Rounds graduating in 14–21 days get a banner: pitch the next program now. |
| **Certificates** | Eligibility by attendance, unique IDs (`ACAD-2026-0001`) that are **never reused**, optional PDFs from your own Google Slides template, optional email to the student, full log. |
| **Backups** | Nightly copy of the sheet to Drive (keeps the last 30) + optional ZIP of CSVs emailed to a different account. |
| **Activity log** | Every change: who, when, what. |
| **Demo data** | Invented students so you can try everything in two minutes, removed with one click. |

## Set up (10 minutes)

1. Create a new Google Sheet.
2. **Extensions → Apps Script.** Delete the default `Code.gs` content.
3. Create these files and paste the contents from [`apps-script/`](apps-script):
   `Code.gs`, `Logic.gs`, `Certificates.gs`, `Reports.gs`, `Backup.gs`, `Demo.gs` (script files) and `Index.html` (HTML file).
4. **Project Settings** → tick *Show "appsscript.json"* → paste [`appsscript.json`](apps-script/appsscript.json) and set `timeZone` to yours (e.g. `Africa/Cairo`, `Asia/Dubai`, `Asia/Riyadh`).
5. Save, reload the sheet. A new menu appears: **Academy Ops**.
6. **Academy Ops → 1. Set up / repair tabs** (approve the permissions once).
7. **Academy Ops → 2. Load demo data** to try it.
8. Open the app: in Apps Script, **Deploy → Test deployments → Web app URL**.

When you are ready for the team: **Deploy → New deployment → Web app** (Execute as: *User accessing the web app*, Access: *Anyone with a Google account*). Then share the Google Sheet with your team as editors — only people with access to the sheet can use the app.

Finally: **Academy Ops → Remove demo data**, fill in the **Settings** tab, and **Install weekly report + nightly backup**.

## Your data

| Tab | One row per |
|---|---|
| Programs | program (name, language, price) |
| Rounds | cohort of a program (start, end, instructor, status: Planned / Running / Completed / Archived) |
| Students | person (matched by email when you add them) |
| Enrollments | student in a round |
| Sessions | class date in a round |
| Attendance | mark per student per session |
| Feedback | survey answer (link your Google Form's responses here, or paste them) |
| Certificates | issued certificate |
| Snapshots | weekly status per student (used to show who moved) |
| Activity | logged action |
| Settings | your rules and templates |

You can add students (paste from Excel) and sessions from the app, or type rows directly in the sheet.

## Settings you will want to change

`ACADEMY_NAME`, `ON_TRACK_MIN`, `AT_RISK_MIN`, `ABSENCE_STREAK_FLAG`, `REPORT_EMAILS`, `CERT_PREFIX`, `CERT_MIN_ATTENDANCE`, `CERT_TEMPLATE_SLIDES_ID`, `BACKUP_EMAIL`, and the two message templates `MSG_AT_RISK` / `MSG_FOLLOW_UP` (placeholders: `{{FIRST_NAME}}`, `{{NAME}}`, `{{ROUND}}`, `{{PROGRAM}}`, `{{ACADEMY}}`).

**Certificate template:** make a Google Slides design with the text `{{NAME}}`, `{{PROGRAM}}`, `{{ROUND}}`, `{{DATE}}`, `{{CERT_ID}}` where you want them, and put its file ID in `CERT_TEMPLATE_SLIDES_ID`.

## Tests

```bash
node tests/logic.test.js    # status rules, streaks, NPS, IDs, CSV, parsing + syntax check
node tests/server.test.js   # runs the real server code against an in-memory fake of Sheets/Drive/Mail
```

## Extend it with Claude

See [`docs/build-with-claude.md`](docs/build-with-claude.md) for the workflow and ready-to-use prompts (Zoom attendance import, payment installments, sales intake, morning digest…).

## Limits

- Apps Script email quota: 100 recipients/day on a free Gmail account, 1,500 on Google Workspace.
- Comfortable up to a few thousand students. Beyond that, move the data to a database.
- Anyone who can edit the sheet can edit the data directly — the Activity tab only logs changes made through the app.

## License

MIT — use it, change it, sell your services with it.

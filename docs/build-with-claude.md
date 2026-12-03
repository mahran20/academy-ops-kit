# Building and extending this with Claude

This kit started as a messy Google Sheet. Everything here was built in short loops with Claude. The loop is what matters, not the code.

## The loop

1. **Describe the problem, not the feature.** "Ops spends 2 hours every Monday working out who is falling behind" beats "build an attendance tracker".
2. **Give Claude the real shape of your data** — tab names and headers (never real student data).
3. **Ask for small changes**, one at a time, with a test.
4. **Test on the `/dev` URL** (Deploy → Test deployments) before deploying. `/dev` always runs your saved code; the `/exec` link only changes when you deploy a new version.
5. **Deploy a new version** (Deploy → Manage deployments → Edit → *New version*). The link stays the same.
6. **Commit to GitHub** after every deploy, so you can always go back.

## Lessons learned the hard way

- **Read each tab once per request.** Calling `getValue()` cell by cell is what makes Apps Script slow. Read the whole range, work in memory, write once.
- **Triggers run as the person who created them,** with the *saved* code (not the deployed version). Saving code that needs a new permission can silently break your nightly jobs.
- **Use `LockService`** around anything that writes, or two people saving at once will overwrite each other.
- **Never reuse IDs** (certificates, invoices). Reserve the number before the step that can fail.
- **Backups to a different account.** If the main Google account is lost, a Drive copy in the same account is lost with it.
- **Keep secrets out of the code.** Use Script Properties (Project Settings → Script properties).

## Prompts to extend the kit

Paste the relevant files into Claude together with one of these.

**Zoom attendance import**
> Here is my Academy Ops Kit (Code.gs, Logic.gs, Index.html). Add a page where I paste a Zoom participants report (CSV). Match people to students by email, then by name, mark them Present if they stayed at least 60% of the session (setting `ZOOM_MIN_PERCENT`), and show me the unmatched names before saving. Add tests for the matching.

**Payment installments**
> Add an Installments tab (EnrollmentID, DueDate, Amount, Currency, PaidAt, Method). Show overdue installments on the dashboard and in the weekly summary, and add a "mark paid" button. Keep amounts in one currency per program.

**Sales intake**
> Add a public page (`?page=sales`) where the sales team submits a new sale (name, email, phone, program, round, price, payment method). Ops approves it in the app, which creates the student and enrollment. Sales cannot see other people's submissions.

**Morning digest**
> Every weekday at 8am, email ops a short list: today's sessions, students flagged yesterday, overdue follow-ups, certificates waiting to be issued.

**Feedback form**
> Write the Google Form questions that match my Feedback tab, and an `onFormSubmit` trigger that copies each response into the Feedback tab with the right RoundID.

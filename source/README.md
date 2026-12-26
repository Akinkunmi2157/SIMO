# SIMO — SIWES Logbook & Industrial Training Monitoring System (React)

A web application that lets students record their daily SIWES activities and lets their industry-based and institution-based supervisors review, comment on, approve and evaluate their progress. It generates the training logbook in two templates: an exact copy of the **MIVA Open University Field Practicum Log Book**, and a **standard SIWES report** for students of any institution.

- **Frontend:** React 19 with Vite
- **Backend:** Supabase, with PostgreSQL, Supabase Auth and Row Level Security
- **Deployment:** Vercel

---

## 1. Run it on your computer

You need **Node.js LTS** from nodejs.org.

```bash
cd ~/siwes-logbook-react
npm install                       # first time only
npm install @supabase/supabase-js # first time only
npm run dev
```

Open **http://localhost:5173**. Until you add a `.env.local` file with your Supabase keys (section 2), the app runs in **demo mode**. Data is saved in your browser and sample accounts are included. The password for every demo account is `demo1234`.

| Role | Email |
|---|---|
| Student (MIVA → MIVA logbook template) | student@demo.ng |
| Student (University of Lagos → Standard template) | grace@demo.ng |
| Industry supervisor | industry@demo.ng |
| Institution supervisor (MIVA) | school@demo.ng |
| Institution supervisor (UNILAG) | unilag.lecturer@demo.ng |
| SIWES coordinator (admin) | admin@demo.ng |

To start over with the original sample data, use **Reset demo data** in the sidebar.

## 2. Go live with Supabase

1. **Create the project.** At supabase.com, choose *New project*. Pick the region closest to your users, such as *West EU (London)*, and save the database password somewhere safe.
2. **Create the database.** Open *SQL Editor* → *New query*, paste the whole of `supabase/schema.sql`, and click **Run**. You should see "Success. No rows returned".
   - The schema includes the explicit `GRANT`s that Supabase projects created after 30 May 2026 require. Without them, new tables can't be reached by the app.
3. **Set up authentication.** Open *Authentication* → *Sign In / Providers* → *Email*.
   - While testing, turn **off** "Confirm email". Supabase's built-in email service sends only **2 emails per hour**, and only to members of your Supabase team. Use a custom SMTP provider before going live.
   - Under *Authentication* → *URL Configuration*, set **Site URL** to `http://localhost:5173`. Add your Vercel URL under **Redirect URLs** later.
4. **Connect the app.** Open *Project Settings* → *API Keys* and copy the **Publishable key** (`sb_publishable_…`). Copy the **Project URL** from *Project Settings* → *Data API*. Then create a file called `.env.local` in the project folder:
   ```
   VITE_SUPABASE_URL=https://your-project-ref.supabase.co
   VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_xxxxxxxx
   ```
   Restart `npm run dev`. The "Demo mode" badge disappears once the app is connected. `.env.local` is never uploaded to GitHub.
5. **Create the first admin.** Sign up in the app as normal. Then run this in the SQL Editor:
   ```sql
   update public.profiles set role = 'admin' where email = 'your@email.com';
   ```
   Sign out and back in to see the coordinator screens.
6. **Onboard users.** Students and supervisors sign up and pick their role. A **setup wizard** then collects everything SIMO needs before the dashboard opens. Supervisors are linked to students in either of two ways:
   - **Invite link (easiest):** on *Placement & Bio-data* → **My supervisors**, the student creates an invite link for each supervisor and sends it by WhatsApp, email or copy-paste. The supervisor opens it, signs up (or signs in), and is linked to that student automatically. Each link works once, and only for the role it was made for.
   - **Coordinator:** the admin assigns or changes supervisors under **Assign Supervisors**.
   Invite links only open on other devices once SIMO is deployed online (section 3).

> **Upgrading an existing database?** `schema.sql` already contains everything. If you ran an older `schema.sql`, run these once each in the SQL Editor, in order: `migration-002-onboarding.sql` (setup wizard fields), `migration-003-quality.sql` (content-quality checks), `migration-004-invites-chat.sql` (invite links, read receipts and live messaging).

**Authentication features:** sign up with a role, sign in, sign out, **Forgot password** (sends a reset email, then shows a "Set a new password" screen), and email confirmation links that return to the site. Nobody can sign up as an admin.

## 3. Deploy to Vercel

1. Push the project to a GitHub repository.
2. On vercel.com, choose *Add New* → *Project* and import the repository. Vercel detects **Vite** automatically, with the build command `npm run build` and the output folder `dist`.
3. Before deploying, add the two **Environment Variables** `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` with the same values as in `.env.local`.
4. Click **Deploy**. Then, in Supabase under *Authentication* → *URL Configuration*, set **Site URL** to the Vercel URL and keep `http://localhost:5173` under **Redirect URLs**.

---

## 4. Features by role

**Account setup wizard (after sign-up)**
- **Students, 5 steps:**
  1. Personal details and passport photo
  2. Academic details: institution, faculty, department, course, level, matric number and SIWES phase
  3. Placement: organization, type and size, address, and training dates
  4. Organization profile: products, structure and chart (optional)
  5. Signature and review
- **Industry supervisors:** your details and position, then your organization, then signature and review.
- **Institution supervisors:** your details and rank, then your institution and department, then signature and review.
- The dashboard opens only after setup is complete. Incomplete accounts are sent back to the wizard the next time they sign in.

**Student**
- Dashboard showing the current training week, days present and absent, approved and pending entries, hours, the provisional score and grade, and recent feedback.
- **Daily logbook** with activities, skills, tools and hours. A day can be marked **absent with a reason**, which fills the Attendance Register. Entries can be edited until they are approved.
- **Weekly records** with the general description, **Dept/Section** and **Project/Job for the week**.
- **Monthly summaries**, one per calendar month. A "Draft from my log entries" button fills the summary from the period's entries.
- **Placement & Bio-data**:
  - a searchable list of **487 Nigerian institutions**: federal, state and private universities, open and online universities, and polytechnics. You can search by name, town or abbreviation (UNILAG, OAU, YABATECH…), and type in a name that isn't listed;
  - passport photograph upload;
  - SIWES I or SIWES II;
  - organization name, address, type of business and size (Large/Medium/Small);
  - products/jobs undertaken;
  - a description of the organization structure, with an uploaded **organization chart**;
  - a **signature pad** for drawing a signature or uploading one.
- **Live messages** with both supervisors (see *Messaging* below).
- **Training Report**, with a choice of template (see below).

**Industry-based supervisor**
- Approve or reject daily entries (including "approve all pending"), and sign off weekly records with a comment.
- Add the **"additional comment by industry-based training supervisor"** on monthly summaries.
- The **End of Industrial Training Evaluation**: 10 criteria, each rated Outstanding (6), Satisfactory (5) or Poor (3), plus a comment and an **overall comment** for the Attendance Register page.

**Institution supervisor (supervising officer/lecturer)**
- Comments on and approves monthly summaries.
- Fills in the same 10-criteria evaluation, used as the "Assessment by Supervising Lecturer" score.

**SIWES coordinator / Assessment Committee (admin)**
- An overview of all students with a CSV export, plus supervisor assignment and user roles.
- A **Scoring sheet** for each student: enter the End of Training Report score and the names of the committee members.

Every user can save a **signature** under *My Profile*. Signatures are printed on the pages each person signs.

**Messaging (all roles)**
- One conversation per student, shared by the student, their industry-based supervisor and their institution-based supervisor; the coordinator can read and post too.
- Students open *Messages* to talk to both supervisors. Supervisors and the coordinator get a WhatsApp-style list of their students' conversations, newest first, with unread counts and search.
- Messages arrive **instantly** (Supabase Realtime), with a pop-up and a sound, an unread badge on *Messages* in the menu, the unread count in the browser tab title, and a **browser notification** when SIMO is in a background tab (after clicking *Turn on notifications*).
- **Read ticks:** ✓ sent, grey ✓✓ read by some, blue ✓✓ read by everyone in the conversation.
- Enter sends, Shift+Enter adds a new line. Short replies such as "ok" and emoji are fine; keyboard mashing is refused.

**Content quality (all forms)**
Every form checks what is typed: real names (first name and surname), valid Nigerian phone numbers, matric numbers with digits, sensible training dates (4 weeks to 12 months), minimum detail for log entries (8+ words) and weekly/monthly reports (25+/50+ words), real reasons when a supervisor rejects or returns work, and 10+ word evaluation remarks. Keyboard mashing ("bjbbjjbj", "asdfgh") and placeholders ("test", "nil", "xxx") are refused with a message under the field. The same checks run in the database, so they can't be bypassed.

## 5. Report templates

The Training Report page has a template selector. MIVA students get the MIVA template by default and everyone else gets the standard one, but anyone can switch.

### a) MIVA Field Practicum Logbook

This is a page-for-page copy of the official *MIVA Open University Field Practicum – Log Book for SIWES I & SIWES II*. It uses the same layout, fonts (Cinzel and Manrope) and colours, with the MIVA logo on the cover and in each page footer. Pages appear in this order:

1. Cover
2. Student's Particulars, with the passport photograph
3. How to Use the Training Log Book
4. SIWES I / SIWES II divider
5. **Attendance Register**: days present and absent, with reasons, for each month, followed by the Overall Comment from both supervisors
6. **Organization Profile**: size, with the sizes that don't apply struck through, and products/jobs 1–6
7. **Description of Organization Structure (With Chart)**
8. For each calendar month:
   - a **Weekly Record of Activities** page for every week (Week Ending, a row for each day Monday–Saturday or Monday–Friday — chosen on the report page — general description, Dept/Section, Project/Job, the learner's signature and date, and the industry-based supervisor's comment, name and signature/date);
   - then the **Monthly Summary of Activities** with the supervising officer's comments;
   - then the **Additional Comment by Industry-Based Training Supervisor** page.
9. **End of Industrial Training Evaluation**, with the performance rating ticked in the 6 / 5 / 3 boxes
10. **Scoring Sheet by Assessment Committee**

Data the student has entered is printed in dark blue on the dotted lines. Signatures appear as images.

**Downloading:** click *Download PDF / Print*, choose **Save as PDF**, paper **A4**, margins **None**, and tick **Background graphics** so the cover colours print.

### b) Standard SIWES Report (any institution)

A plain report with no branding, for students of any university or polytechnic. It contains:

- a cover and bio-data;
- placement details, including products and the organization structure and chart;
- a training summary and attendance by month;
- skills and tools;
- the daily logbook as a table for each calendar week (one row per day, Monday–Friday or Monday–Saturday), followed by that week's report;
- monthly reports;
- the evaluation;
- the scoring sheet and grade;
- signatures.

It downloads as **PDF** or **Word (.doc)**. **No university name appears anywhere on it**, so any student can use it. The Institution field on *Placement & Bio-data* is used only to pick the default template: MIVA students get the MIVA logbook.

### Scoring sheet (weights in `src/config.js`)

| Component | Marks | How it is calculated |
|---|---|---|
| Attendance | 10 | Days present ÷ working days so far |
| Log Book | 20 | 80% approved days ÷ working days, plus 20% reports approved |
| Assessment by Industry-Based Supervisor | 30 | Evaluation total ÷ 60 |
| Assessment by Supervising Lecturer | 20 | Evaluation total ÷ 60 |
| Student's End of Training Report | 20 | Score entered by the Assessment Committee |

**Grades:** A 70–100 · B 60–69 · C 50–59 · D 45–49 · E 40–44 · F below 40. The grade is marked as provisional until both evaluations and the report score have been entered.

## 6. Security (enforced in the database, not just the UI)

- Nobody can sign up as an admin, and users cannot change their own role.
- Students cannot approve their own entries, reassign their supervisors or edit entries that have already been approved. Editing an entry sends it back for review.
- Supervisors can see only the students assigned to them. They can change the review fields but never the student's own text.
- Only the industry supervisor approves daily entries and weekly reports. On monthly summaries, the industry supervisor can only add the additional comment, and only the institution supervisor can approve them.
- Each supervisor can submit only their own type of evaluation, and ratings must be 6, 5 or 3.
- Only admins (the Assessment Committee) can write the scoring sheet.
- Students cannot see each other's data.
- Students cannot link supervisors to themselves directly. An invite link only links the person who accepts it, only for the role it was made for, and only once.
- Only the people in a conversation (the student, their two supervisors and admins) can read or post its messages.

These rules were tested against PostgreSQL 16.

## 7. Project structure

```
.env.example               Template for .env.local (your Supabase URL and publishable key)
index.html                 Page shell (loads the Cinzel and Manrope fonts from Google Fonts)
public/assets/             MIVA logos for the logbook cover and page footers
supabase/schema.sql        Tables, triggers and Row Level Security policies
supabase/migration-002-onboarding.sql   Adds the setup wizard's fields to an existing database
supabase/migration-003-quality.sql      Content-quality checks (no gibberish, valid phone/matric/dates)
supabase/migration-004-invites-chat.sql Invite links, read receipts and live messaging (Realtime)
src/
  main.jsx                 Entry point: mounts <App /> inside <AppProvider>
  chat.jsx                 Live messaging engine: realtime updates, unread counts, read ticks, notifications
  App.jsx                  Layout, sidebar navigation and page routing by role
  context.jsx              App-wide state: signed-in user, profiles, toasts, data hooks (useBundle, useLoad)
  config.js                App name (SIMO), logbook settings, score weights (Supabase keys come from .env.local)
  styles.css               All styling, including the A4 print layout of both templates
  lib/
    db.js                  Data layer: Supabase back-end and demo (localStorage) back-end with sample data
    validate.js            Content checks (gibberish, names, phones, matric, dates, detail)
    rules.js               Which checks apply to each form
    logic.js               Dates, progress statistics, attendance, scoring, CSV and image helpers
    institutions.js        Nigerian universities and polytechnics (NUC / NBTE lists) for the picker
    router.js              Small hash router (#/logbook, #/student/<id>/reports …)
  components/
    ui.jsx                 Reusable pieces: Modal, ProgressCards, LogEntry, ReportItem, ScoreTable, SignaturePad, PasswordInput
    Chat.jsx               WhatsApp-style conversation view
    Invites.jsx            "My supervisors" invite links (WhatsApp / email / copy)
    InstitutionPicker.jsx  Searchable university/polytechnic selector
  pages/
    Auth.jsx               Sign in / create account
    Student.jsx            Student dashboard, Daily Logbook, Reports, Placement & Bio-data
    Messages.jsx           Messages for every role (chat list + conversation)
    Supervisor.jsx         Supervisor's list of students
    Onboarding.jsx         Role-specific account setup wizard shown after sign-up
    StudentDetail.jsx      A student's file for supervisors/admin: review, evaluation, scoring sheet
    Admin.jsx              Coordinator overview, Assign Supervisors, Users
    Account.jsx            Profile and signature for supervisors/admin
    TrainingReport.jsx     Template selector, PDF/Word/CSV download
  reports/
    MivaLogbook.jsx        Template 1: MIVA Field Practicum Log Book (page-for-page)
    StandardReport.jsx     Template 2: Standard SIWES Report (no university name)
```

## 8. Ideas for extending it

- Photo or document attachments on log entries, using Supabase Storage.
- Email reminders when a student has not logged for 2 days, using Supabase Edge Functions with cron.
- A geolocation check-in to confirm attendance at the workplace.
- Exporting ITF forms (SCAF / Form 8) in their official layouts, added as more templates.

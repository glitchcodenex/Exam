# STUDY//HQ

**One semester. One command centre.**

STUDY//HQ is a private, local-first, installable Progressive Web App for managing an entire semester: subjects and modules, daily study targets, revisions, examinations, readiness, consistency and recovery from missed work.

- **No backend, no account, no tracking.**
- **Storage:** IndexedDB in your browser (`studyhq-db`), settings in the same database.
- **Works offline** after the first load (service worker + cached assets).
- **Hosting:** static files, ready for GitHub Pages.

## Run locally

Serve the folder with any static server, for example:

```bash
python3 -m http.server 8000
# open http://localhost:8000
```

Opening `index.html` directly from the file system works for most features, but service workers and installation need `http://localhost` or HTTPS.

## Deploy to GitHub Pages

1. Push this folder to a GitHub repository.
2. Repository **Settings → Pages → Build and deployment**: Source = *Deploy from a branch*, Branch = `main`, folder = `/ (root)`.
3. Open `https://<user>.github.io/<repo>/`. Everything uses relative paths, so it works from a sub-path.

## Project structure

```
index.html            App shell
manifest.json         PWA manifest
service-worker.js     Offline caching + safe updates
assets/icons/         App icons (192, 512, maskable 512)
css/
  themes.css          Light and dark design tokens
  base.css            Reset, typography, focus states
  layout.css          Sidebar / topbar / bottom navigation, responsive
  components.css      Cards, forms, calendar, heatmap, charts, modal, toast, timer
js/
  database.js         IndexedDB layer, stores, cascades, sample semester
  ui.js               Icons, formatting, modals, toasts, study timer
  readiness.js        Readiness score + component breakdown
  subjects.js         Subject list, form, subject detail
  modules.js          Module detail: checklist, learning, links, revisions
  planner.js          Daily / weekly / calendar / upcoming planner + task CRUD
  recovery.js         Recovery Planner (proposal → approval → apply)
  revision.js         Revision Centre (three stages)
  exams.js            Exam Centre, preparation dashboard, Exam Mode
  analytics.js        Heatmap, streaks, charts
  recommendations.js  "What should I study now?"
  backup.js           Settings & Data, JSON export/import, reset, semesters
  app.js              Router, dashboard, setup, theme, PWA registration
```

## Data model (IndexedDB v1)

Object stores: `semesters`, `subjects`, `modules`, `tasks`, `checklistItems`, `studySessions`, `revisions`, `exams`, `resources`, `dailyActivity`, `settings`.

Relationships use IDs:

```
semesters → subjects → modules → checklistItems
subjects → exams
subjects → resources (also optional moduleId)
modules → revisions, tasks, resources
tasks → studySessions
semesters → dailyActivity (by ISO date)
```

Dates are stored as ISO `YYYY-MM-DD`. Important changes carry ISO timestamps (`createdAt`, `completedAt`, `history[].at`).

## Key rules implemented

- **Module completion** is explicit. Checklist items never silently complete a module unless *Auto-complete modules* is enabled in Settings.
- **Readiness score** = `0.40 × Module completion + 0.30 × Revision completion + 0.20 × Practice completion + 0.10 × Confidence`.
  - Module completion: completed modules ÷ total modules.
  - Revision completion: completed revision stages ÷ (total modules × 3).
  - Practice completion: completed *practice-type tasks* ÷ all practice-type tasks.
  - Confidence: average module confidence (1–5) mapped to 0–100.
  - Missing data shows an **Incomplete data warning** and the score uses only recorded components with re-balanced weights. Time passing never changes the score.
- **Streak / heatmap:** a day is active only when recorded study time reaches the configurable daily goal (default 120 min). Heatmap metrics: study time, study sessions, completed modules, completed revision tasks.
- **Task completion** logs the task's planned duration as study time and one session (the timer records exact time). Reopening a task reverses this.
- **Recovery Planner:** detects missed/overdue tasks, distributes them across days before each subject's exam within the daily capacity, prioritises the earliest exam, flags overloaded days and unplaced tasks, and **only changes tasks after approval**. Moves keep task IDs and append history entries — no duplicates.
- **Exam Mode** replaces the dashboard with one subject's exam information and never modifies the schedule.
- **Backup:** JSON export with `schemaVersion` and `exportedAt`. Import validates the file, previews counts and duplicate IDs, then asks to **Merge (skip duplicates)** or **Replace all data**.

## Sample semester

On first run you can create your own semester or load the editable sample **Dec 2026** schedule:

| Date | Subject | Code | Modules | Prep target |
|------|---------|------|---------|-------------|
| 21 Dec | Environmental Science | CUTM1674 | 5 | 5 |
| 22 Dec | Gender, Human Rights & Ethics | CUTM1014 | 3 | 3 |
| 23 Dec | Probability & Statistics | CUTM1005 | 7 | 6 |
| 24 Dec | Optics and Optical Fibers | CUTM1007 | 7 | 6 |
| 26 Dec | Electronic Devices & Systems | CUTM1046 | 7 | 6 |
| 28 Dec | Job Readiness | CUTM0001 | configure | — |
| 29 Dec | Introduction to Blockchain | CUBD1091 | configure | — |
| 30 Dec | Introduction to Quantum Computing | CUTM3079 | configure | — |

Syllabus totals (7) stay separate from preparation targets (6): the 7th module can be scheduled later without changing the module count.

## Acceptance checks

| ID | Check | Where |
|----|-------|-------|
| F01 | Add subject persists after refresh | Subjects |
| F02 | Correct module count displayed | Subjects / subject detail |
| F03 | Checklist state persists | Module detail |
| F04 | Tasks appear on correct calendar dates | Planner daily/weekly/calendar |
| F05 | Completing a task updates dashboard and analytics | Dashboard / Analytics |
| F06 | Recovery Planner requires approval before applying | Planner → Recovery |
| F07 | Exam Mode shows only relevant subject info | Exam Centre → Activate |
| F08 | Readiness formula with component breakdown | Exam Centre / Subject / Dashboard |
| F09 | Heatmap reflects recorded activity | Analytics |
| F10 | Recommendation from stored data | Dashboard → Your Next Move |
| F11 | Complete JSON backup exported | Settings & Data |
| F12 | Import validated with preview and confirmation | Settings & Data |
| F13 | Core features offline | Install / load once, go offline |
| F14 | Responsive phone / tablet | Bottom nav / collapsible sidebar |
| F15 | Archive preserves history | Subjects / Settings |

## Notes

- When you change any cached file (HTML, CSS, JS, icons), increase `CACHE_VERSION` in `service-worker.js` so installed users get the "new version ready" reload prompt.
- Data lives only in this browser profile. Clearing site data or browser storage removes it — export backups regularly.
- Fonts use `Inter` when installed locally, otherwise the system sans-serif stack, so no network request is required.
- Icons are inline SVG (Lucide-style geometry) so they work offline.

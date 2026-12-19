# Handoff for Codex: test, fix and commit the Acadza + Coaching merge

Written 19 Dec 2026. Read this whole file first. Work as a senior engineer: root causes, smallest correct change, a test where logic changes, no weakened tests.

## What this project is
`acadza-schools-prototype` is the Acadza school prototype (client project). It now ALSO contains a **Coaching module**, an LMS for coaching centres, merged in as ONE app.

- Backend: `backend/` Express 5.3.0, Mongoose 9.13.6. School code is the original. Coaching code is `backend/coaching/` (routes at `/coaching/api/v1`).
- Frontend: `frontend/` Next 13 pages router, React 18, Tailwind 3. Coaching screens are `frontend/pages/coaching/**`, `frontend/components/Coaching/`, `frontend/coaching/`.
- API reference: `docs/COACHING-API.md`. Merge background: `docs/` of the LMS repo (`..\LMS_integration\docs\INTEGRATION-PLAN.md`, read only).
- Backup of the original prototype: `..\acadza-schools-prototype-backup-1219` (read only, use it to prove the school side did not change).

## The requirements (from the user, verbatim idea)
1. ONE app. Acadza school prototype keeps its **own UI, colours (primary #1254FF, secondary #E06A19), components and all original features**.
2. It gains **all LMS features** (admissions with instalments and fees, batches and centres, targets and dashboard, teacher attendance, syllabus, marks, monthly remarks, weekly parent message, report card PDF, admission form PDF).
3. **No clash** in database schema, code, routes or names. Everything coaching carries the prefix: models `Coaching*`, collections `coaching_*`, ids that point at coaching people `coaching...Id` (for example `coachingTeacherId`), coaching users in `coaching_users` with `orgType: 'coaching'`.
4. School collections `users`, `leads`, `logintracks`, `tempusers` are never renamed, re-indexed or given new fields.
5. Coaching rules that must still hold: a student is admitted only when valid payments reach the full first instalment (part payment shows "Part paid, not admitted"); staff see their own centre only and no totals; teachers see only their own batches and no phones, fees or payments; money is whole rupees; fee transactions need a MongoDB replica set.

## State right now (verified by the previous session)
- Backend `npx jest`: 53 suites, 681 tests pass.
- Frontend `npx vitest run`: 57 pass. `npx next build`: compiles.
- Done: Express 5 + Mongoose 9 upgrade, coaching backend mounted, one `/user/login` for both kinds of users (coaching users get `orgType: 'coaching'`), coaching tokens refused on school routes and the reverse, `PRODUCT=school|coaching|both` switch, 21 coaching screens in the school palette, Coaching card in `PortalHub`, login fallback rate limit (20 failures per 15 min per IP), loud warning when coaching is not mounted, `npm run db` replica set on port 27117, hydration fix in `frontend/context/auth/authProvider.js` (cookies now read in an effect).
- **Never verified:** anything in a real browser or with real data. That is your job.
- Nothing is committed. A `.git` folder that was wrongly created inside this folder was deleted; the real repo is the parent folder `acadza-schools`.

## Hard rules
- Never touch ports 3000, 5000, 27017 or any real database. Use backend 5200, frontend 3200, MongoDB on 27217 (or `mongodb-memory-server` as a replica set). Stop every process you start.
- Never read, print or commit `backend/.env` or any secret.
- Never push. Never add a remote. Do not edit `..\acadza-schools-prototype-backup-1219`, `..\LMS_integration`, or `..\acadza-schools-integrated`.
- Never edit existing school files beyond what a fix needs. Allowed school-file changes so far: `frontend/components/Admin/PortalHub.js`, `frontend/context/auth/authProvider.js`, `backend/app.js`, `backend/controllers/user.js`, `backend/utils/auth.js`, `package.json` files. Any other school change needs a stated reason.
- Do not weaken or delete a test to make it pass.

## Step 1: baseline
```
cd backend && npx jest
cd ../frontend && npx vitest run && npx next build
```
Record the numbers. If anything fails, fix it first.

## Step 2: start an isolated stack
Backend env (set in the shell, not in files): `PORT=5200`, `MONGO_DEV_URI=<throwaway replica set URI>`, `TOKEN_SECRET=<any 40 chars>`, `JWT_SECRET=<any 40 chars, different>`, `OTP_DEV_CODE=123456`, `CORS_ORIGIN=http://localhost:3200`, `PRODUCT=both`. Frontend: `NEXT_PUBLIC_API_URL=http://localhost:5200`, run `npx next dev -p 3200` (or build and start). Create the coaching owner with `node coaching/scripts/create-owner.js --username owner --name Owner` (set `OWNER_PASSWORD` first; check the script for exact flags).

## Step 3: end-to-end checks (use a real browser if possible; Playwright installed in a temp folder outside the project is fine; otherwise HTTP tests)
Record pass or fail with evidence for each.

A. School app (must be unchanged):
1. Signup with OTP `123456`, login, `/dashboard`, `/admin` hub, leads create and list, attendance desk, CBT screens load.
2. Compare login, signup and `/admin` screenshots or HTML against the backup folder's app (run the backup on other spare ports 3201/5201). Only difference allowed: the new Coaching card in the hub.
3. Signed-in reload of `/admin` shows no hydration error in the console. A one-frame flash of the sign-in form on reload is acceptable; if it is visible and ugly, fix it.

B. Coaching app:
4. Sign in as the owner through the school login page, land on `/coaching/dashboard`.
5. Create a centre, a batch (a teacher is required), a teacher user and a staff user (staff tied to a centre).
6. As staff, register a student with a first instalment. Part payment gives "Part paid, not admitted". The remaining payment admits the student. The admission form PDF downloads and is a valid PDF.
7. As the teacher: attendance for a batch, syllabus entry, a test with marks, monthly remarks.
8. As staff: weekly parent message (WhatsApp link opens correctly), report card PDF for the month (valid PDF).
9. Owner: targets and dashboard totals match the payments made.
10. Role rules: staff sees only their centre and no totals; teacher sees no phones, fees or payments; the sidebar differs per role.
11. 360 px wide phone view of teacher attendance and student list: no horizontal scroll, buttons tappable.
12. 401 handling: expire or remove the token, the next action shows the sign-in prompt and keeps unsaved entries.

C. Isolation:
13. A school token on `/coaching/api/v1/*` gets 401/403. A coaching token on `/admin/*` is refused.
14. After all flows, list every collection and index: school collections gained nothing; every new collection starts with `coaching_`; no document in a school collection carries `orgType`-less coaching data.
15. `PRODUCT=school` hides coaching routes and `PRODUCT=coaching` hides `/admin*` (smoke tests cover it; confirm once).

## Step 4: fix what fails
Smallest correct root-cause fix, a test where logic changed, rerun affected suites, then rerun the full baseline.

## Step 5: commit (only after Step 1 and Step 3 are green)
The git repo root is the PARENT folder `A:\Aditya24035\Internship\acadza\acadza-projects\acadza-schools`. Its working tree has many unrelated deleted root files that belong to the user's earlier move of the project into `acadza-schools-prototype/`: do NOT stage those deletions.
1. `git switch -c feat/coaching-integration`.
2. Stage only `acadza-schools-prototype/`. Make sure these are NOT staged: `.env`, `.env.*` except `.env.example`, `node_modules/`, `.next/`, `uploads/`, `.data/`, `coverage/`, logs. Check `git status` and `git diff --cached --stat` and scan staged files for secrets before committing.
3. Make logical commits, for example: (a) baseline school prototype files, (b) backend upgrade to Express 5 and Mongoose 9 with smoke tests, (c) coaching backend module, (d) coaching frontend module, (e) docs and env examples, (f) fixes from this test. Conventional messages (`feat(...)`, `fix(...)`, `test(...)`), each ending with the line `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>`.
4. Do not push, do not open a PR.

## Step 6: final report to the user (under 300 words)
Model used, each check A1 to C15 with pass/fail, each bug found and fixed (file and reason), anything not verifiable and why, final jest/vitest/build numbers, the branch name and commit list. Keep language simple.

## Known open items (not bugs to fix now, mention in the report)
- Coaching payments need a replica-set MongoDB (Atlas has one).
- Login rate limit is per process (in memory).
- Tamil and Bengali names print blank in PDFs.
- The plum colour of the LMS is intentionally replaced by the school palette on coaching screens.

# Coaching module inside the Acadza school app

The Acadza school prototype is one app. It keeps its own look and features and also contains a **Coaching** module (admissions, fees, batches, attendance, syllabus, marks, remarks, weekly parent message, report card). This file explains how the two fit together and how to work on them without clashes.

Branch: `feat/coaching-integration`. Written 19 Dec 2026.

## What lives where

```
acadza-schools-prototype/
  backend/                 school API (Express 5, Mongoose 9)
    app.js                 school routes + mounts coaching at /coaching/api/v1
    coaching/              the whole coaching backend (models, services, routes, scripts)
    tests/                 school smoke tests
    tests/coaching/        coaching tests
  frontend/                one Next.js 13 app (pages router, Tailwind 3)
    pages/coaching/**      coaching screens
    components/Coaching/   coaching UI kit and shell
    coaching/              coaching api client, store, utils, tests
    components/Admin/PortalHub.js   the hub, with the Coaching card
  docs/
    COACHING-API.md        coaching API reference
    DEPLOY-staging.md      staging deploy guide (Render + Vercel + Atlas)
    INTEGRATION.md         this file
```

One Express process serves both. The coaching backend is mounted as its own sub-app, so it has its own error handler, CORS and body limit, and never touches the school middleware.

## The no-clash rule

Everything coaching creates carries the word "coaching". This keeps the data and the code of the two products apart in one database and one repository.

| Thing | School | Coaching |
|---|---|---|
| Mongoose model names | `User`, `Lead`, `LoginTrack`, `TempUser` | `CoachingUser`, `CoachingCentre`, `CoachingBatch`, `CoachingStudent`, `CoachingFee`, `CoachingPayment`, ... (15, all `Coaching...`) |
| Collections | `users`, `leads`, `logintracks`, `tempusers` | `coaching_users`, `coaching_centres`, `coaching_batches`, `coaching_students`, `coaching_fees`, `coaching_payments`, `coaching_targets`, `coaching_counters`, `coaching_attendancesessions`, `coaching_syllabusentries`, `coaching_tests`, `coaching_monthlyremarks`, `coaching_messagelogs`, `coaching_settings`, `coaching_logintracks` |
| Ids that point at coaching people | n/a | `coachingTeacherId` (never `teacherId`) |
| Token claim | `orgType: 'school'` | `orgType: 'coaching'` |
| API routes | `/user`, `/admin`, `/admin/leads`, `/health` | `/coaching/api/v1/...` |
| Web pages | `/login`, `/dashboard`, `/admin` | `/coaching/...` |
| Token secret | `TOKEN_SECRET` | `JWT_SECRET` (falls back to `TOKEN_SECRET` if unset) |

Rules for new code:
- A new coaching model must be named `Coaching<Name>` with the collection `coaching_<name>`. A test (`backend/tests/coaching/unit/namespace.test.js`) fails if this is broken.
- A new field that refers to a coaching person or record is named `coaching...Id`.
- Coaching code never reads or writes a school collection, and school code never touches `coaching_*`.
- The school collections `users`, `leads`, `logintracks`, `tempusers` are never renamed, re-indexed or given new fields by coaching.
- On start, only the 15 coaching models build their indexes (`syncCoachingIndexes`). The school collections are left alone.

## Login and accounts

There is one login page and one endpoint, `POST /user/login`.
1. The school lookup runs first. School users get a normal school token (`orgType: 'school'`).
2. If no school user matches, it falls back to `coaching_users`. A coaching user gets a coaching token (`orgType: 'coaching'`, claims `sub`, `tv`, 12 hours) and the answer carries a top-level `orgType: 'coaching'`.
3. The frontend sees `orgType: 'coaching'`, stores the coaching token under `coaching_token` (local storage, never in the school cookies) and opens `/coaching`.

Isolation:
- School routes (`adminAuth`, `basicAuth`) refuse coaching tokens. Coaching routes refuse any token whose `orgType` is not `coaching`.
- A school admin who opens `/coaching` sees a notice, "This area needs a coaching account", with a sign-out button. There is no automatic access, because the accounts are separate on purpose.
- The coaching sign-in fallback allows 20 failed attempts per IP per 15 minutes (in memory, per process).

Coaching roles: `superadmin` (owner), `staff` (own centre only, no totals), `teacher` (own batches only, no phones, fees or payments). Roles are described in `docs/COACHING-API.md`.

## Switching modules on and off

`PRODUCT=school | coaching | both` (default `both`).
- `school`: no coaching routes and no coaching login fallback.
- `coaching`: `/admin*` is hidden.
- If the coaching config is invalid (for example `JWT_SECRET` or `TOKEN_SECRET` shorter than 32 characters), the server prints a loud warning and runs school-only.

## Environment variables (backend)

| Name | Needed | Meaning |
|---|---|---|
| `MONGO_DEV_URI` | yes | MongoDB connection. Coaching shares this one connection. Must be an Atlas or replica-set database, because admissions and payments use transactions. |
| `TOKEN_SECRET` | yes | School token secret. 32 or more characters. |
| `JWT_SECRET` | recommended | Coaching token secret. 32 or more characters. A different value from `TOKEN_SECRET` is better. |
| `OTP_DEV_CODE` | staging only | Fixed signup code, because no SMS provider is wired. Never set it in production. |
| `CORS_ORIGIN` | yes for coaching | Browser address allowed to call `/coaching/api/v1`, for example the Vercel address. No trailing slash. |
| `TRUST_PROXY` | behind a proxy | `1` on Render, so rate limits count real visitors. |
| `PRODUCT` | optional | See above. |
| `UPLOAD_DIR`, `BCRYPT_ROUNDS` | optional | Where logos and photos go; password hashing cost. |

Frontend: `NEXT_PUBLIC_API_URL` is the backend address with no trailing slash. The build reads `frontend/.env.production` (staging address). A value set in the hosting dashboard overrides it. Change `.env.production` or set the variable in the dashboard before a real production deploy.

## Run it locally

```
# database that supports transactions (one-node replica set on port 27117)
cd backend && npm run db          # keep this window open

# backend (needs backend/.env, see backend/.env.example)
npm start                         # http://localhost:4000

# first coaching owner
$env:OWNER_PASSWORD = "<strong password>"
node coaching/scripts/create-owner.js --username owner --name "Owner"

# frontend
cd ../frontend && npm run dev     # http://localhost:3000, NEXT_PUBLIC_API_URL=http://localhost:4000
```
Open `/login`, sign in as the owner, and you land on `/coaching/dashboard`. Then add a centre and a batch under Setup, a teacher and a staff user, and register a student.

Do not run `next build` while `next dev` is running in the same folder. It overwrites the dev files.

## Tests

```
cd backend && npx jest            # 53 suites, 681 tests (school smoke + all coaching)
cd frontend && npx vitest run     # 57 tests (coaching utils, store, services)
cd frontend && npx next build     # production build
```

## Deploying

See `docs/DEPLOY-staging.md` for Render (backend), Vercel (frontend) and a new Atlas database. Points that went wrong the first time:
- The Render and Vercel **Root Directory** must be `acadza-schools-prototype/backend` and `acadza-schools-prototype/frontend`. The repository root still contains the older school code, and a wrong root deploys it without Coaching.
- Create the coaching owner once. On Render this means running `create-owner.js` in the start command for one deploy, then restoring `node app.js` and deleting `OWNER_PASSWORD`.
- A free Render service sleeps after about 15 minutes. A cron job that calls `GET /health` every 10 minutes keeps it awake. Both the school and the coaching parts answer on `/health`.
- Uploaded logos and photos are lost on a Render restart on the free plan.

## Decisions taken (and why)

- **One app, not two.** The school prototype keeps its UI, palette and features. Coaching screens use the school palette (primary `#1254FF`, secondary `#E06A19`) and take only light layout ideas from the LMS (cards, tables, tab rows, stat tiles).
- **Backend upgraded to Express 5 and Mongoose 9.** The coaching code needs them. The school behaviour was kept with two Express 4 defaults restored (empty `req.body`, extended query parser) and verified by smoke tests that passed before and after.
- **Frontend kept on Next 13 pages router.** Coaching screens were ported to it, not the other way round, so the school UI could not change.
- **Separate accounts, separate collections.** Merging users into one collection is possible later, because every coaching user carries `orgType`.
- **Prefix over multi-tenancy.** One deployment serves one customer. If many customers are ever hosted on one server, every record also needs an owner tag, which is a separate piece of work.

## Open items

- Rename the other coaching id fields (`centreId`, `batchId`, `studentId`) with the coaching prefix. Optional.
- One-click access from a school admin to Coaching (single sign-on) needs a decision, since it mixes the two account types.
- Replace the in-memory login limit with a shared store when more than one server process runs.
- Move uploads to persistent storage before real use.
- Tamil and Bengali names print blank in the PDFs.
- Coaching payments need a replica-set MongoDB.
- Real SMS for school signup. `OTP_DEV_CODE` must not exist in production.
- Part payments of an instalment, refunds for part-paid students who leave, and bounced cheques are still open client questions.

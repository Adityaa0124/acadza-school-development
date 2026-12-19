# Coaching API (inside the Acadza school app)

The coaching features (former LMS) are a module of the school backend: same Express app, same
MongoDB connection, same deployment. Code: `backend/coaching/`. Tests: `backend/tests/coaching/`.
The sections below are the LMS API reference (`LMS_integration/docs/api`) with the base path
changed to **`/coaching/api/v1`** and the current field names (`coachingTeacherId`).

## How it fits next to the school API
| | School (unchanged) | Coaching |
|---|---|---|
| Routes | `/user/*`, `/admin/*`, `/admin/leads/*`, `/health` | `/coaching/api/v1/*` |
| Users | collection `users` | collection `coaching_users` (`orgType: 'coaching'`) |
| Other data | `leads`, `logintracks`, `tempusers` | 14 more `coaching_*` collections, models `Coaching*` |
| Token claims | `{ id, role, orgType: 'school' }`, 20 days, `TOKEN_SECRET` | `{ sub, tv, orgType: 'coaching' }`, `JWT_EXPIRES_IN` (12h), `JWT_SECRET` (falls back to `TOKEN_SECRET`) |
| Error shape | `{ isSuccessful: false, message }` | `{ isSuccessful: false, code, message, details? }` |

- School routes (`basicAuth`, `adminAuth`) answer 401 to a coaching token. Coaching routes answer 401 to a school token, including an old school token that has no `orgType`.
- Ids that point at a coaching person are named `coaching...Id` (`coachingTeacherId`). No coaching model or collection reuses a school name; `backend/tests/coaching/unit/namespace.test.js` fails if one does.
- `PRODUCT=school|coaching|both` (default `both`) chooses the modules a deployment serves. `/user` and `/health` are always on. With `school`, `/user/login` never looks at `coaching_users`.
- On start-up the coaching module creates its own collections and indexes (`coaching_*` only). The school collections are not re-indexed or changed. `npm run verify:school -- <mongoUri>` checks this read-only.

### One secret or two
`JWT_SECRET` unset means coaching signs with `TOKEN_SECRET`. That is safe because every route checks `orgType`
(school rejects `coaching`, coaching accepts only `coaching`), the claims differ (`id` vs `sub` + `tv`) and each
side looks the user up in its own collection. A separate `JWT_SECRET` (at least 32 characters) is still preferred.
If neither secret is 32+ characters, the coaching module is not mounted and the server logs
`Coaching module NOT mounted: ...`; the school app runs as before.

## Note for the frontend engineer
**Sign-in.** One screen for both. `POST /user/login { username, password }`:
1. Looks in the school `users` first. A school match behaves exactly as before: same response
   `{ isSuccessful, message, user, token }`, and the token now also carries `orgType: 'school'`.
2. Only if no school user matches, it tries `coaching_users` (username, any case, or 10-digit phone). Success returns
   `{ isSuccessful: true, message: 'Login success', user, token, orgType: 'coaching' }`. `user` is the coaching user
   (`_id, name, username, phone, role, centreId, isBlocked, orgType`; no password). Store this token as the coaching
   token (`coaching_token`) and open `/coaching`. Branch on the top-level `orgType` field (absent = school).
3. No match anywhere, or a wrong coaching password: the school's usual `{ isSuccessful: false, message: 'User not found', user: null }`.
   A blocked coaching account: `{ isSuccessful: false, message: 'This account is blocked. Please contact the owner.', user: null }`.
- If the same username or phone exists in both collections, the school account wins.
- `POST /coaching/api/v1/auth/login` still exists (rate limited: 20 failed tries per 15 min per IP) and returns `{ isSuccessful: true, data: { token, user } }`. The `/user/login` fallback has no rate limit (same as the school login today).

**Calling the coaching API.** Base `${NEXT_PUBLIC_API_URL}/coaching/api/v1`, header `Authorization: Bearer <coaching token>`.
The role is not in the token: read it from `user.role` (`superadmin` = owner, `staff`, `teacher`) or `GET /auth/me`.
A 401 means sign in again (token expired after 12h, password changed, account blocked, or a school token was sent).
CORS for the coaching API allows only `CORS_ORIGIN` (default `http://localhost:3000`) and exposes `Content-Disposition` for PDF downloads.

## Index

Base path `/coaching/api/v1`; envelope `{ isSuccessful, data }` / `{ isSuccessful: false, code, message, details }`; money in whole rupees; dates `YYYY-MM-DD` IST.

- [auth.md](#auth): sign in, current user, change own password.
- [users.md](#users): owner-only staff and teacher accounts, block, centre move, password reset.
- [settings.md](#settings): coaching name and logo (public read, owner write).
- [centres-batches.md](#centres-batches): centres and batches, with fee, teacher and active flag.
- [students.md](#students): registration, search and phone check, profile, photo, next academic year (continuation), change of batch.
- [fees.md](#fees): fee record view, instalments, discount request and owner approval, discount requests list.
- [payments.md](#payments): record a payment (idempotent), list payments, payments covering the first instalment admit the student.
- [reports.md](#reports): owner-only targets and dashboard; dues list for owner and staff.
- [teaching.md](#teaching): teacher and staff batch list and batch roster, with today's view.
- [attendance.md](#attendance): daily attendance per batch (take, fix within the window, sessions list).
- [syllabus.md](#syllabus): weekly syllabus covered per batch.
- [tests.md](#tests): tests and marks per batch (create, edit, delete).
- [remarks.md](#remarks): monthly teacher remark per student.
- [parent-updates.md](#parent-updates): weekly parent message preview and sent/failed log.
- [report-cards.md](#report-cards): monthly report card view, PDF and sent/failed log.

Teachers get 404 for batches that are not theirs. Teacher responses never contain fees or phone numbers. The same API serves the future mobile app (Bearer token, JSON).

<a id="auth"></a>

## Auth API

Base path: `/coaching/api/v1`. Success is `{ "isSuccessful": true, "data": ... }`. Errors are `{ "isSuccessful": false, "code": "...", "message": "..." }`.

| Request | Success | Errors |
|---|---|---|
| `POST /auth/login` `{ "username": "owner", "password": "…" }` (`username` may be the phone; a username match wins over a phone match) | 200 `{ data: { token, user } }` | 400 `VALIDATION_ERROR`, 401 `INVALID_CREDENTIALS`, 403 `ACCOUNT_BLOCKED`, 429 `TOO_MANY_ATTEMPTS` |
| `GET /auth/me` | 200 `{ data: { user } }` | 401 `UNAUTHENTICATED` |
| `POST /auth/change-password` `{ currentPassword, newPassword }` | 200 `{ data: { token } }` (old tokens stop working) | 400, 401, 409 `PASSWORD_CHANGED_CONCURRENTLY` (changed elsewhere at the same moment, sign in and retry), 422 `WRONG_PASSWORD` |

`user` = the User document's JSON (no `password`, no `tokenVersion`), including `_id, name, username, phone, role, centreId, isBlocked`.

JWT payload is exactly `{ sub: '<userId>', tv: <tokenVersion>, orgType: 'coaching' }`, HS256, `expiresIn` from config (`12h`). The role is not in the token.

No sign-up endpoint. The first owner is created with `OWNER_PASSWORD=... npm run create-owner -- --username owner --name "Owner Name"` (run in `backend/`, script `backend/coaching/scripts/create-owner.js`).

<a id="users"></a>

## Users API (owner only)

Base path `/coaching/api/v1/users`. Every route needs an owner token (`superadmin`). Staff and teachers get `403 FORBIDDEN`.

| Request | Success | Errors |
|---|---|---|
| `GET /users?role=staff\|teacher\|superadmin&centreId=<id>` | 200 `{ data: { users } }`, sorted by role then name | 400 |
| `POST /users` `{ name, username, password, role: 'staff'\|'teacher', centreId?, phone? }` | 201 `{ data: { user } }` | 400 (role `superadmin`/other, staff without centre, unknown keys), 404 centre missing, 409 `USERNAME_TAKEN` / `PHONE_TAKEN` (also when the username, read as a phone, is another user's phone) |
| `PATCH /users/:id` `{ name?, phone?, centreId?, isBlocked? }` (at least one key) | 200 `{ data: { user } }` | 400 (any other key, e.g. `role`, `password`), 404, 409 `PHONE_TAKEN` (also when the phone is another user's username read as a phone) / `TEACHER_HAS_BATCHES`, 422 `CANNOT_CHANGE_SELF` / `OWNER_ACCOUNT_LOCKED` |
| `POST /users/:id/reset-password` `{ newPassword }` | 200 `{ data: { user } }` | 400, 404, 422 `CANNOT_CHANGE_SELF` / `OWNER_ACCOUNT_LOCKED` |

## Rules
- `username` is trimmed and lower-cased, and must match `^[a-z0-9._-]{3,40}$`.
- `password` and `newPassword` follow the normal password rules (8 to 72 bytes).
- `phone` is normalised to 10 digits; an invalid phone is a 400. Send `phone: null` on PATCH to remove it.
- `centreId` is required for `staff` and optional for `teacher`. The centre must exist.
- The owner cannot block, move, or reset their own account here (use `/auth/change-password` for their own password). Another owner account cannot be changed here.
- Changing `isBlocked`, `centreId` or the password ends that user's sessions.
- Blocking a teacher who still teaches an active batch is 409 `TEACHER_HAS_BATCHES` (`Move JEE Batch 1 to another teacher first`). Nothing changes.
- There is no DELETE route. Blocking is the off switch.
- Responses never include `password`, `tokenVersion` or `__v`.

<a id="settings"></a>

## Settings API

Base path `/coaching/api/v1`. Coaching name and logo (owner only to change).

| Method | Path | Auth | Success | Errors |
|---|---|---|---|---|
| GET | `/settings/public` | public | 200 `{ coachingName, hasLogo }` | - |
| GET | `/settings/logo` | public | 200 image bytes (`image/png` or `image/jpeg`) | 404 `NOT_FOUND` if no logo. Sent with `Cache-Control: private, no-cache` (also student photos): browsers revalidate, so a replaced image shows at once |
| PUT | `/settings` body `{ coachingName }` (1-120 chars, trimmed) | owner | 200 `{ coachingName, hasLogo }` | 400, 401, 403 |
| POST | `/settings/logo` multipart, field `logo` | owner | 200 `{ coachingName, hasLogo: true }` | 400 no file, 401, 403, 413 `FILE_TOO_LARGE`, 415 `UNSUPPORTED_FILE`. The previous logo file is deleted unless an admission form snapshot names it; if saving fails, the new file is deleted |

Uploads: JPEG/PNG only (checked by content), max 2 MB, random file names, files are never overwritten or deleted, so admission-form snapshots keep their images.

<a id="centres-batches"></a>

## Centres and batches API

Base path `/coaching/api/v1`. All routes need a signed-in user (`Authorization: Bearer <token>`).

## Centres

| Method | Path | Roles | Success | Errors |
|---|---|---|---|---|
| GET | `/centres` | owner, staff | 200 `{ centres: [{ _id, name, address, isActive }] }` sorted by name. Staff see only their own centre. | 401, 403 `NO_CENTRE` (staff without centre) |
| POST | `/centres` `{ name, address? }` | owner | 201 `{ centre }` | 400, 409 `CENTRE_EXISTS` (name is case-insensitive) |
| PATCH | `/centres/:id` `{ name?, address?, isActive? }` | owner | 200 `{ centre }` | 400, 404, 409 `CENTRE_EXISTS` |

Centres are never deleted. Deactivate with `isActive: false`.

## Batches

| Method | Path | Roles | Success | Errors |
|---|---|---|---|---|
| GET | `/batches?centreId=&academicYear=&course=&isActive=true\|false` | owner, staff | 200 `{ batches: [BatchView] }` sorted by academicYear desc, name asc | 400, 403 |
| GET | `/batches/:id` | owner, staff | 200 `{ batch: BatchView }` | 400, 404 (also when in another centre) |
| POST | `/batches` | owner | 201 `{ batch: BatchView }` | 400, 404 (centre), 409 `BATCH_EXISTS`, 422 `INVALID_TEACHER` |
| PATCH | `/batches/:id` `{ name?, course?, grade?, coachingTeacherId?, schedule?, standardFee?, isActive? }` | owner | 200 `{ batch: BatchView }` | 400 (also `coachingTeacherId: null`), 404, 409 `BATCH_EXISTS`, 422 `INVALID_TEACHER` (also when `isActive: true` and the batch's teacher is blocked) |
| DELETE | `/batches/:id` | owner | 204 (also deletes the batch's targets) | 404, 409 `BATCH_HAS_STUDENTS` (students, fees, attendance, tests or syllabus point at it) |

Create body: `centreId`, `name`, `academicYear`, `course`, `grade`, `coachingTeacherId`, `standardFee` required; `schedule` optional. Every batch must have a teacher (from any centre).
Staff requests to `POST`/`PATCH` get 403 `FORBIDDEN`.

### BatchView

```json
{ "_id": "...", "centreId": "...", "centre": { "_id": "...", "name": "Centre A" },
  "name": "JEE Batch 1", "academicYear": "2026-27", "course": "JEE", "grade": "12",
  "coachingTeacherId": "...", "teacher": { "_id": "...", "name": "A. Mehta" },
  "schedule": { "days": ["Mon", "Wed", "Fri"], "time": "16:00" },
  "standardFee": 120000, "isActive": true,
  "studentCount": 8, "admittedCount": 6 }
```

## Rules

- Validation is strict: unknown keys (for example `centreId` or `academicYear` on PATCH) are 400.
- `name` 1-80 characters, unique per centre and academic year (case-insensitive).
- `academicYear` is `YYYY-YY` with the second part equal to the first plus one. It cannot be changed after creation.
- `course` is one of `JEE`, `NEET`, `Foundation`.
- `standardFee` is a whole-rupee integer from 1 to 1 crore. Changing it does not change existing fee records.
- `coachingTeacherId` must be an active (not blocked) user with role `teacher`, otherwise 422 `INVALID_TEACHER`. It cannot be cleared (`null` is 400); pick another teacher instead. Batches saved before this rule may still show `coachingTeacherId: null` until edited.
- `schedule.days` are from `Mon`..`Sun`, no duplicates, at most 7. `schedule.time` is `HH:MM` (24-hour) or `''`.
- `studentCount` counts students whose current batch is this batch. `admittedCount` counts admission fee records admitted into this batch. Continuation students are in `studentCount` only.
- A batch with any student or fee record (current or admitted) cannot be deleted.

<a id="students"></a>

## Students API

All endpoints require authentication and the owner or staff role. Staff access is limited to their centre; staff without a centre receive `403 NO_CENTRE`. Out-of-scope records return `404 NOT_FOUND`. Success responses use `{ isSuccessful: true, data: ... }`.

## Register

`POST /coaching/api/v1/students` accepts `name`, `grade`, `parentName`, `parentRelation`, `parentPhone`, `batchId`, `instalments` (objects with `amount` and `dueDate`), and `requestId` (UUID). Optional fields are `dob`, `school`, `phone`, `email`, `parentWhatsapp` and `discount` (`amount`, `reason`). Dates use `YYYY-MM-DD`; phone numbers are normalized to ten digits. The batch supplies the centre and course fee. The instalment total must equal the planned fee after any approved discount.

Returns 201 with `{ student, enrolment, warnings }`. A duplicate request ID returns `409 ALREADY_SAVED`. Shared parent numbers in the caller's centre (all centres for the owner) are permitted and produce a `PHONE_IN_USE` warning with `count` and `message`. Staff discounts are pending; owner discounts are approved.

An enrolment is `{ fee, summary, batch, centre }`. The fee contains its identifiers, academic year, course fee, discount, instalments, admitted date, kind and `hasAdmissionForm`; it excludes the admission snapshot and payment sequence. Batch includes `_id`, `name`, `course`, `grade`, `academicYear`; centre includes `_id` and `name`. Summary contains the calculated fee, payment, pending, status, overdue and instalment details.

## Search and profile

`GET /coaching/api/v1/students?q=&centreId=&batchId=&academicYear=&status=&page=1&limit=50` returns `{ students, total, page, limit }`. Limit is at most 100 and page at most 10000. Status filter accepts `admitted`, `awaiting_payment` (not admitted, no valid payment on the current fee) or `part_paid_not_admitted` (not admitted, at least one valid payment); search matches name, registration number or phone digits. Each row contains `_id`, `regNo`, `name`, `parentName`, `parentPhone`, `phone`, `hasPhoto`, `centre`, `batch`, `status`, `pending` and `isOverdue`.

`GET /coaching/api/v1/students/phone-check?phone=...` returns `{ matches, otherCentreCount }`; matches contain `_id`, `regNo`, `name`, `parentName`, `batchName`, `centreName`. At most ten scoped matches are returned; staff do not receive `otherCentreCount`, and the owner receives zero.

`GET /coaching/api/v1/students/:id` returns `{ student, enrolments, currentFeeId }`, with enrolments in descending academic-year order and history on the student.

`PATCH /coaching/api/v1/students/:id` accepts one or more of `name`, `dob`, `grade`, `school`, `phone`, `email`, `parentName`, `parentRelation`, `parentPhone`, `parentWhatsapp` and returns `{ student }`. Changes are recorded in history; fee records and admission snapshots are unchanged.

`POST /coaching/api/v1/students/:id/photo` accepts multipart field `photo` (JPEG or PNG, maximum 2 MB) and returns `{ student }`. `GET /coaching/api/v1/students/:id/photo` returns the image bytes, or 404 if absent or outside scope.

## Next academic year and change of batch

`POST /coaching/api/v1/students/:studentId/enrolments` (owner, staff) accepts `batchId`, `instalments` (objects with `amount` and `dueDate`) and optional `discount` (`amount`, `reason`). It gives the same student a new `continuation` fee for the batch's academic year and returns 201 with `{ student, enrolment }`; the enrolment status is `continuing`. Continuation = same student, not a new admission: no admission form, not counted. The earlier fee, its payments and its admission form are unchanged. Errors: `422 NEXT_YEAR_NOT_OPEN` (`Next year opens on 01/04/2027.`) before 1 April (IST) of the batch's academic year start year; `422 NOT_ADMITTED` if the student has never been admitted (also when part paid); `409 ENROLMENT_EXISTS` when the batch's year is later than the student's first year and a fee for that year already exists; `422 ACADEMIC_YEAR_NOT_LATER` when the batch's year is not later than the current fee's year.

`POST /coaching/api/v1/students/:studentId/change-batch` (owner, staff) accepts `batchId` and optional `reason` (max 200). It moves the student to another batch of the same academic year and returns 200 with `{ student, enrolment }`. Course fee, discount, instalments, payments and admission (`admittedBatchId`, `admittedCentreId`) do not change. The move is logged in history. Errors: `422 BATCH_SAME`, `422 ACADEMIC_YEAR_MISMATCH` (use the continuation endpoint for another year), `422 BATCH_INACTIVE`; 404 when the student or batch is outside the caller's centre.

A continuation or restart can fail with 409 `ENROLMENT_CHANGED` when the student's enrolment changed at the same moment (reload and retry). Continuation returns 422 `NOT_ADMITTED` for a student who is not admitted, 422 `EARLIER_FEE_PENDING` with `₹X pending from <year>. Collect it first.` (amount formatted like ₹5,000) when any earlier fee remains unpaid after approved discounts.

`POST /coaching/api/v1/students/:studentId/enrolments/restart-admission` accepts the same body and permissions as continuation. For a never-admitted student with no valid payments it closes the old fee and creates a new admission fee in one transaction, returning 201 `{ student, enrolment }`. A partial payment returns 422 `REFUND_OR_CARRY_OVER_REQUIRED`; an admitted student returns 422 `ALREADY_ADMITTED`; before 1 April (IST) of the new year it returns 422 `NEXT_YEAR_NOT_OPEN`, as for continuation. The closed fee remains in history with `summary.status: closed_never_paid` and zero pending.

<a id="fees"></a>

## Fees API

Base path `/coaching/api/v1`. All routes need a signed-in user. Responses follow the usual envelope (`isSuccessful`, `data`).

| Method | Path | Roles | Success | Errors |
|---|---|---|---|---|
| GET | `/fees/discount-requests` | owner | 200 `{ requests: [...] }` (pending requests, oldest first) | 403 |
| GET | `/fees/:feeId` | owner, staff | 200 `{ enrolment }` | 400, 404 |
| PUT | `/fees/:feeId/instalments` body `{ instalments: [{ amount, dueDate }] }` (1 to 3 items) | owner, staff | 200 `{ enrolment }` | 400, 404, 422 `INSTALMENT_*` / `FEE_CLOSED` |
| POST | `/fees/:feeId/discount` body `{ amount, reason }` | owner, staff | 200 `{ enrolment }` | 400, 403 `FORBIDDEN`, 404, 422 `DISCOUNT_TOO_LARGE` / `DISCOUNT_BELOW_PAID` / `FEE_CLOSED` |
| POST | `/fees/:feeId/discount/approve` | owner | 200 `{ enrolment }` | 403, 404, 422 `DISCOUNT_NOT_PENDING` / `DISCOUNT_BELOW_PAID` (approving can admit, see below) |
| POST | `/fees/:feeId/discount/reject` | owner | 200 `{ enrolment }` | 403, 404, 422 `DISCOUNT_NOT_PENDING` |

`enrolment` is the EnrolmentView: `fee` (without `admissionForm` or `paymentSeq`), `summary` (calculated: payable, paid, pending, instalments, planMismatch), `batch`, `centre`.

## Rules
- Instalments are checked against the planned payable (course fee minus approved discount). Allowed before and after admission. Each change adds a student history line: `Instalments changed: ₹40,000 due 17/12/2026; ...`. The admission form snapshot is never touched.
- A pending discount does not reduce payable or pending; `summary.discountNote` is `discount waiting for approval` while pending, otherwise null.
- Owner discount is `approved` at once. Staff discount is `pending` until the owner decides. Staff may replace a `pending` or `rejected` discount; an `approved` one can only be changed by the owner.
- Every discount set and approve checks `DISCOUNT_TOO_LARGE` and `DISCOUNT_BELOW_PAID` against the payments recorded at that moment.
- Approve and reject only work on a `pending` discount, otherwise 422 `DISCOUNT_NOT_PENDING`.
- Each write runs in a transaction that updates the fee and pushes the student history entry.
- Parked (not built): taking payment while a discount waits for approval has no special rule yet; payments are checked against the approved payable only.

`summary.status` is `part_paid_not_admitted` for partial first-instalment payment, with `summary.admissionRemaining` in rupees and `summary.admissionMessage` (`₹X more to complete admission`, amount formatted like ₹40,000). Closed unpaid fees have status `closed_never_paid`, zero pending, and reject changes with 422 `FEE_CLOSED`. Completing the first instalment by editing the plan admits the student. The amount that admits is the first instalment, capped at the payable after approved discounts (`admissionRemaining` uses the same number), so approving or giving a discount can admit a student whose payments now cover it; the admission date is the date of the payment that covered it. `summary.nextDue.amount` is never more than `summary.pending`.

<a id="payments"></a>

## Payments

All routes require an owner or staff account. Staff can access only their own centre. Responses use the standard `isSuccessful` envelope.

| Method | Route | Result |
| --- | --- | --- |
| GET | `/coaching/api/v1/fees/:feeId/payments` | `{ payments: [PaymentView] }`, ordered by `paidOn` descending, then `createdAt` descending |
| POST | `/coaching/api/v1/fees/:feeId/payments` | 201 `{ payment: PaymentView, admitted, enrolment: EnrolmentView }` |

POST accepts `{ amount, paidOn, method, reference?, requestId }`. Amount is a positive whole number of rupees up to 10000000; `paidOn` is a real `YYYY-MM-DD` date; method is `cash`, `cheque`, `transfer` or `online`; reference is at most 100 characters. `requestId` is a required UUID, reused on retry. A repeated request returns 409 `ALREADY_SAVED`. Unknown fields are rejected. PaymentView contains `_id`, `amount`, `paidOn`, `method`, `reference`, `status`, `recordedBy: { _id, name }`, and `createdAt`.

Staff may backdate by seven days; owners may enter older dates. Future dates are rejected. A payment cannot exceed the current pending balance; cancelled payments do not count toward paid. Valid payments covering the first instalment admit the student on the completing payment date and freezes the batch, centre and admission form. Continuation payments never admit the student. Payments, admission and snapshot are committed together.

Errors include 400 `VALIDATION_ERROR`, 403 `FORBIDDEN` or `NO_CENTRE`, 404 `NOT_FOUND`, 409 `ALREADY_SAVED`, and 422 `AMOUNT_EXCEEDS_PENDING`, `PAID_ON_IN_FUTURE`, `PAID_ON_TOO_OLD` or `FEE_CLOSED`.

The frozen snapshot has `version`, `coachingName`, `logo`, `regNo`, `admittedOn`, `academicYear`, `student` (name, dob, grade, school, phone, email, photo), `parent` (name, relation, phone, whatsapp), `centre` (name, address), `batch` (name, course, grade, schedule), `fee` (courseFee, approved discount and reason, payable, paidOnAdmission, pendingOnAdmission), `firstPayment` (amount, paidOn, method, reference), `instalments` (amount and dueDate), and ISO `generatedAt`.

Parked, not built: cancelling/correcting a payment, bounced cheques, refunds, late fees.

| Method | Route | Result |
| --- | --- | --- |
| GET | `/coaching/api/v1/fees/:feeId/admission-form` | 200 `application/pdf` (attachment `admission-form-<regNo>-<academicYear>.pdf`, `Cache-Control: no-store`); 409 `FORM_NOT_READY` before the first instalment is covered; 409 `NOT_AN_ADMISSION` for a continuation fee record |

The admission form PDF is built only from the stored snapshot, so it is identical on every download and never reflects later payments, edits or photo changes.

Closed never-paid fees reject payments with 422 `FEE_CLOSED`. Partial admission payments return `enrolment.summary.status: part_paid_not_admitted` and `enrolment.summary.admissionRemaining` in rupees.

<a id="reports"></a>

## Reports API: targets, dashboard, dues

Base path `/coaching/api/v1`. All routes need a signed-in user. Money is whole rupees. Responses use the usual envelope (`isSuccessful`, `data`).

| Method | Path | Roles | Success | Errors |
|---|---|---|---|---|
| GET | `/targets?month=YYYY-MM` | owner | 200 `{ month, total, centres }` | 400 (month missing or invalid), 403 |
| PUT | `/targets` body `{ month, targets: [{ batchId, target }] }` (max 200) | owner | 200, same body as GET | 400, 403, 404 (unknown batch, nothing written) |
| GET | `/dashboard?month=YYYY-MM&centreId=` | owner | 200 `{ month, today, admissions, byCentre, byBatch, fees }` | 400, 403 |
| GET | `/dues?centreId=&batchId=&academicYear=&overdueOnly=true|false&dueBy=YYYY-MM-DD` | owner, staff | 200 `{ dues: [...] }` (no other key) | 400, 403 |

## Targets
- `target` per batch per month is a whole number 0 to 10000, or `null` (no target). `0` is a real target.
- GET lists active batches plus any batch with a target that month. Centres sorted by name, batches by name.
- A centre's `target` and the `total` are the sum of their batch targets, or `null` when none is set.
- PUT with `target: null` deletes that batch's target for the month. All batch ids are checked before anything is written.

## Dashboard
- `month` defaults to the current IST month. `today` is the IST date.
- An admission counts in the month of the payment that covered the first instalment (`fees.admittedAt`), not the entry date. It is counted under `admittedBatchId` / `admittedCentreId`, so a later batch change does not move it.
- Students who are not admitted are not counted. `fees.awaitingPaymentCount` counts unadmitted admission fees with no valid payment; `fees.partPaidCount` counts those with some payment that does not yet cover the first instalment. Closed (never paid) fees are in neither.
- Continuation fees never count as admissions. Their pending and overdue are included in `fees.pendingTotal` and `fees.overdueTotal`.
- `admissions.target` / `remaining` and each row's `target` / `remaining` are `null` when no target is set. `remaining` never goes below 0.
- `fees.collectedToday` ignores the `month` parameter. Cancelled payments are excluded.
- Money totals and targets are owner only.

## Dues
- Lists admitted, continuation and part-paid (not admitted) fees with `pending > 0`. Fees with no payment yet (`awaiting_payment`), closed fees and fully paid fees are not listed.
- Each row: `feeId`, `student` (`_id`, `regNo`, `name`, `parentName`, `parentPhone`), `centre`, `batch`, `academicYear`, `status` (`admitted`, `continuing` or `part_paid_not_admitted`), `admissionRemaining` (rupees still needed to admit; 0 unless part paid), `payable`, `paid`, `pending`, `isOverdue`, `overdueAmount`, `nextDue`. A part-paid row is never overdue.
- Sort: overdue first, then larger `overdueAmount`, then earlier `nextDue.dueDate`.
- `overdueOnly=true` keeps overdue rows. `dueBy` keeps rows whose `nextDue.dueDate` is on or before the date.
- Staff see only their own centre (`?centreId` is ignored for staff). The response has no totals.

<a id="teaching"></a>

## Teaching batches API

Base path `/coaching/api/v1/teaching`. Roles: owner, staff, teacher. All responses are JSON in the usual `{ isSuccessful, data }` envelope.

Scope: owner sees all batches; staff see their own centre's batches; teachers see only batches where they are the assigned teacher; other batches return 404. Responses never contain fees or phone numbers.

## GET /teaching/batches

Query: `centreId` (optional, honoured for owner only; ignored for everyone else).

```json
{ "today": "2026-12-17", "weekday": "Thu",
  "batches": [ { "_id": "...", "name": "JEE Batch 1", "course": "JEE", "grade": "12", "academicYear": "2026-27",
                 "centre": { "_id": "...", "name": "Centre A" }, "teacher": { "_id": "...", "name": "A. Mehta" },
                 "schedule": { "days": ["Mon","Wed","Thu"], "time": "16:00" }, "isActive": true,
                 "studentCount": 3, "classToday": true, "attendanceTakenToday": false } ] }
```

- `studentCount`: admitted students in the batch on or before today.
- `classToday`: today's weekday is in `schedule.days`.
- `attendanceTakenToday`: an attendance session exists for today.
- Sort: class today first, active first, academic year descending, then name.
- `teacher` is `null` when no teacher is set.
- `truncated`: `true` only when more than 100 batches are in scope; the list then shows the first 100.

## GET /teaching/batches/:batchId

Query: `date` (optional, `YYYY-MM-DD`, default today).

```json
{ "batch": { "...same view as above" },
  "date": "2026-12-17", "canEdit": true,
  "students": [ { "_id": "...", "regNo": "2026-000123", "name": "Aarav Sharma" } ],
  "attendance": { "taken": true, "present": 2, "absent": 1, "late": 0 },
  "week": { "start": "2026-12-14", "end": "2026-12-20", "syllabusEntered": false },
  "recentTests": [ { "_id": "...", "name": "Unit Test 04", "subject": "Mathematics", "date": "2026-12-14", "maxMarks": 100 } ] }
```

- `students`: the roster for `date` (admitted on or before `date`, in this batch on `date`: current members since `students.batchFrom`, or the batch's previous members before they moved, see `previousBatchId`), sorted by name.
- `canEdit`: whether the caller may change records for `date` (7-day window for staff and teachers; any past date for owner).
- `attendance`: the session on `date`; `taken: false` and zeros when none.
- `week`: the Monday-to-Sunday week containing `date`.
- `recentTests`: the 5 latest tests of the batch by date, without marks.

## Errors

| Status | Code | When |
|---|---|---|
| 400 | `VALIDATION_ERROR` | bad batch id, or `date` is not a real date |
| 422 | `DATE_IN_FUTURE` | `date` is after today |
| 404 | `NOT_FOUND` | batch outside the caller's scope or does not exist |
| 403 | `NO_CENTRE` | staff account without a centre |

<a id="attendance"></a>

## Attendance API (Part 2, task 04)

All routes are under `/coaching/api/v1` and need a Bearer token. Roles: owner, staff (own centre), teacher (own batches only). Out-of-scope batches or students return 404 `NOT_FOUND`.

## GET /attendance?batchId&date
Owner, staff, teacher. `date` is required and must be a real date, not in the future (422 `DATE_IN_FUTURE`). Old dates can be viewed by anyone in scope.
Returns `batch`, `date`, `canEdit`, `rows` (roster, then students who left the batch with `leftBatch: true`), `session` (null if not saved yet; `takenBy`, `takenAt`, `updatedBy`, `updatedAt`, `editCount`, names only) and `summary` (`sessions`, `present`, `absent`, `late`, `attended`, `percent`, `total`, `marked`).

## PUT /attendance
Owner, staff, teacher. Body: `{ batchId, date, records: [{ studentId, status }] }` with `status` in `P | A | L` and 1-300 records (an empty list is 400: "There are no students to mark in this batch"). Strict body. Returns the same shape as GET.

Rules, in order:
1. The batch must be in scope (404).
2. The date must be real, not in the future, and within the window for teachers and staff (422 `DATE_TOO_OLD`: "Teachers and staff can change records up to 7 days back. Ask the owner for older dates.").
3. A student may appear once (422 `DUPLICATE_STUDENT`).
4. Each student must be on the roster for the date or already in the saved session (422 `STUDENT_NOT_IN_BATCH`).
5. Every rostered student must be sent (422 `ATTENDANCE_INCOMPLETE`, with `details` naming each unmarked student). A student who left the batch keeps their saved record if not sent.
6. One session per batch and date. The first save sets `takenBy` and `takenAt`; every save sets `records` and `updatedBy`; later saves add 1 to `editCount`. `centreId` and `academicYear` come from the batch.

Attendance sessions are never deleted; fixing a mark means saving again.

## GET /attendance/sessions?batchId&from&to
Owner, staff, teacher. `to` defaults to today, `from` to 30 days before `to`. `from` must not be after `to`, and the range can be at most 92 days (400 `VALIDATION_ERROR`). Returns `sessions` newest first: `date`, `total`, `present`, `absent`, `late`, `percent`, `takenBy` (name), `editCount`.

## GET /students/:studentId/attendance?academicYear
Owner and staff only (teacher 403). Staff: the student must be in their centre (404 otherwise). `academicYear` is `YYYY-YY`; the default is the academic year of the student's current fee record. Counts every session of that academic year that has a record for the student, from any batch. Returns `academicYear`, `summary` (`sessions`, `present`, `absent`, `late`, `attended`, `percent`) and `months` (`month`, `sessions`, `attended`, `percent`), oldest month first.

## Percent
`attended = P + L`. `percent = attended / sessions x 100`, rounded to 1 decimal, `null` when there are no sessions.

## Errors
| Status | Code | When |
|---|---|---|
| 400 | `VALIDATION_ERROR` | bad shape, bad date, bad range, bad academic year |
| 404 | `NOT_FOUND` | batch or student out of scope |
| 403 | `FORBIDDEN` / `NO_CENTRE` | teacher on the student profile; staff with no centre |
| 422 | `DATE_IN_FUTURE` | date in the future |
| 422 | `DATE_TOO_OLD` | teacher or staff outside the 7-day window |
| 422 | `ATTENDANCE_INCOMPLETE` | a rostered student was not marked |
| 422 | `STUDENT_NOT_IN_BATCH` | a student not on the roster and not in the saved session |
| 422 | `DUPLICATE_STUDENT` | the same student twice in one request |

<a id="syllabus"></a>

## Syllabus covered API

Base path `/coaching/api/v1/syllabus`. Roles: owner, staff, teacher. JSON in the usual `{ isSuccessful, data }` envelope.

Scope: owner sees all batches; staff see their own centre's batches; teachers see only batches where they are the assigned teacher. Other batches return 404. Responses never contain fees or phone numbers.

One entry per batch per week (week = Monday to Sunday, identified by its Monday `weekStart`).

## GET /syllabus

Query: `batchId` (required), `from` and `to` (optional `YYYY-MM-DD`; any day, turned into Mondays). Defaults: `to` = today, `from` = `to` minus 56 days (8 weeks). At most 92 days apart and `from <= to`.

```json
{ "batch": { "_id": "...", "name": "JEE Batch 1" }, "thisWeek": "2026-12-14",
  "entries": [ { "_id": "...", "weekStart": "2026-12-14", "weekEnd": "2026-12-20",
                 "topics": "Quadratic equations; sequences and series", "remarks": "",
                 "updatedBy": { "name": "A. Mehta" }, "updatedAt": "...", "canEdit": true } ] }
```

- `entries`: newest week first, only weeks whose Monday falls in the range.
- `canEdit`: whether the caller may change that week (same rule as PUT).

## PUT /syllabus

Body (no other keys allowed):

```json
{ "batchId": "...", "weekStart": "2026-12-14", "topics": "Quadratic equations; sequences and series", "remarks": "Revise at home" }
```

- `topics`: 1 to 1000 characters after trimming.
- `remarks`: optional, up to 500 characters, default `""`.
- Saving the same batch and week again replaces the text (upsert), so a double click is harmless.
- Week rules: `weekStart` must be a Monday, not in the future; teachers and staff may change weeks up to 7 days back (this week or the week before), the owner any past week.

Response `200 { entry }` with the same shape as one item in `entries`.

## Errors

| Status | Code | When |
|---|---|---|
| 400 | `VALIDATION_ERROR` | bad ids, blank or too long `topics`, extra keys, bad dates, range over 92 days or `from` after `to` |
| 422 | `NOT_A_MONDAY` | `weekStart` is not a Monday |
| 422 | `DATE_IN_FUTURE` | `weekStart` is after this week |
| 422 | `DATE_TOO_OLD` | teacher or staff outside the 7-day window |
| 404 | `NOT_FOUND` | batch outside the caller's scope or does not exist |

<a id="tests"></a>

## Tests and marks API

Base path `/coaching/api/v1/tests`. Roles: owner, staff, teacher. JSON only, `{ isSuccessful, data }` envelope.

Scope: the test's batch decides access. Owner sees all; staff their own centre; teacher only batches where they are the assigned teacher. Anything outside scope returns 404 `NOT_FOUND`. Teacher responses never contain fees or phone numbers.

Writes follow the window rule: teachers and staff may change tests dated up to 7 days back (owner any past date); nobody may use a future date. Editing or deleting an old test needs the owner.

## GET /tests

Query: `batchId` (required), `from`, `to` (`YYYY-MM-DD`). `to` defaults to today, `from` to 92 days before `to`. Range must be at most 92 days.

```json
{ "batch": { "_id": "...", "name": "JEE Batch 1" },
  "tests": [ { "_id": "...", "name": "Unit Test 04", "subject": "Mathematics", "date": "2026-12-14",
               "maxMarks": 100, "entered": 2, "absent": 1, "average": 88.5 } ] }
```

Newest date first, at most 100 rows. No marks in the list.

## GET /tests/:id

```json
{ "test": { "_id": "...", "batch": { "_id": "...", "name": "JEE Batch 1" }, "name": "Unit Test 04",
            "subject": "Mathematics", "date": "2026-12-14", "maxMarks": 100, "remark": "",
            "rows": [ { "studentId": "...", "regNo": "...", "name": "Aarav Sharma", "marks": 86, "percent": 86, "leftBatch": false } ],
            "stats": { "students": 3, "entered": 2, "absent": 1, "average": 88.5 },
            "createdBy": { "name": "A. Mehta" }, "updatedBy": { "name": "A. Mehta" },
            "updatedAt": "...", "canEdit": true } }
```

- `rows`: students on the roster on the test date, plus students who have since left the batch (`leftBatch: true`). Sorted by name, then regNo.
- `marks: null` means absent. `percent` = marks / max marks × 100, 1 decimal.
- `stats.average` = sum of marks / (entered × max marks) × 100, 1 decimal; `null` when nobody sat.
- `canEdit`: whether the caller's role may still change this test's date.

## POST /tests

Body (strict): `{ batchId, name, subject, date, maxMarks, remark?, marks: [{ studentId, marks: number | null }], requestId }`

- `name` 1–80 characters, `subject` 1–40, `maxMarks` whole number 1–1000, `remark` up to 300 (default empty).
- `marks` lists every student on the roster for that date. `null` = absent. Marks may be negative (JEE negative marking), from `-maxMarks` to `maxMarks`, at most 2 decimals.
- `requestId` is a UUID made by the client when the form opens. A repeat returns 409 `ALREADY_SAVED`.

Returns `201 { test }`.

## PUT /tests/:id

Body (strict, full replace): `{ name, subject, date, maxMarks, remark?, marks }`. No `batchId`, no `requestId`. Students who left the batch keep their saved mark if not sent. Returns `200 { test }`.

## DELETE /tests/:id

Returns `204`.

## Errors

| Status | Code | When |
|---|---|---|
| 400 | `VALIDATION_ERROR` | bad field, or list range over 92 days |
| 404 | `NOT_FOUND` | test or batch outside scope or missing |
| 409 | `ALREADY_SAVED` | repeated `requestId` |
| 422 | `DATE_IN_FUTURE` | date in the future |
| 422 | `DATE_TOO_OLD` | teacher or staff, date more than 7 days back |
| 422 | `DUPLICATE_STUDENT` | same student twice |
| 422 | `STUDENT_NOT_IN_BATCH` | student not on the roster and not already in the saved marks |
| 422 | `MARKS_INCOMPLETE` | a rostered student has no entry; `details` names each one |
| 422 | `NO_MARKS` | every box is empty on a batch with students ("Enter at least one mark, or add the test when marks are ready") |
| 422 | `MARKS_OUT_OF_RANGE` | mark outside `-maxMarks..maxMarks` or more than 2 decimals, including a mark kept for a student who left the batch when `maxMarks` is lowered; `details` names each one |

<a id="remarks"></a>

## Monthly teacher remarks

Roles: owner, staff, teacher (all under `/coaching/api/v1`, Bearer token). Teachers see only their own batches; staff only their centre (other batches return 404).

## GET /remarks?batchId=&month=YYYY-MM
Any past month may be viewed. A future month returns 422 `DATE_IN_FUTURE`; a bad month returns 400.

Rows are the batch roster on the last day of the month (or today, if that day is still ahead). Each row carries the student's remark for that month, or `text: ''` and `updatedBy: null`.

Response `data`:
- `batch`: `{ _id, name }`
- `month`: `YYYY-MM`
- `canEdit`: whether the caller may change this month
- `rows`: `[{ studentId, regNo, name, text, updatedBy: { name } | null, updatedAt }]`

## PUT /remarks
Body: `{ batchId, month, remarks: [{ studentId, text }] }` (1 to 300 items, `text` trimmed, 0 to 500 characters). Strict: any other field is rejected.

- Empty `text` deletes that student's remark for the month.
- Students not in the list are left unchanged.
- Returns 200 with the GET shape.

Errors:
- 404 `NOT_FOUND`: batch outside the caller's scope.
- 422 `DATE_TOO_OLD`: teacher or staff asking for a month before the previous month.
- 422 `DATE_IN_FUTURE`: a future month.
- 422 `DUPLICATE_STUDENT`: the same student twice in one request.
- 422 `STUDENT_NOT_IN_BATCH`: a student not on that month's roster.
- 400 `VALIDATION_ERROR`: bad body, bad month, or text over 500 characters.

<a id="parent-updates"></a>

## Parent updates

Both endpoints require a bearer token for an owner or staff member. Staff can access only their centre. Responses use the standard `{ isSuccessful, data }` envelope.

## GET /coaching/api/v1/parent-updates/weekly

Query: `batchId` (required), `weekStart` (optional Monday in `YYYY-MM-DD`; defaults to the current week). Future weeks are rejected; any past week can be viewed. The response contains `week` (`start`, `end`), `batch` (`_id`, `name`, `centre`), `counts` (`total`, `sent`, `failed`, `notSent`) and `items`. Each item has `studentId`, `regNo`, `name`, `parentName`, `to`, `link`, `text`, and `lastLog` (null or `status`, `at`, `by`, `note`). The most recent log determines the status.

The weekly message format is:

```text
Weekly update from <coaching name>
Student: <student name> (<batch name>)
Week: <DD/MM/YYYY> to <DD/MM/YYYY>

Classes attended: <attended> of <sessions> [(<late> late)]
Syllabus covered: <topics>
Teacher's note: <remarks>
Tests:
- <name>, <subject>, <DD/MM/YYYY>: <marks>/<maximum> (<percent>%)
```

The teacher's note appears only when supplied. An absent test shows `absent`. When no data is available, the lines are `Classes attended: no classes were marked this week`, `Syllabus covered: not entered this week`, and `Tests: no tests this week`. At most ten tests are printed, followed by a count of the remainder.

## POST /coaching/api/v1/message-logs

Send a strict JSON body with `kind` (`weekly` or `report_card`), `studentId`, `batchId`, `period` (Monday date for weekly; `YYYY-MM` for report card), `status` (`sent` or `failed`), optional `note` (up to 200 characters), and a unique UUID `requestId`. Future periods are rejected. The server rebuilds and stores the text; a repeated request ID returns `409 ALREADY_SAVED`; a student who is not admitted returns `422 NOT_ADMITTED`; a weekly log for a student not on the batch's roster at the week's end (as on the weekly screen) returns `422 STUDENT_NOT_IN_BATCH`. A successful response is `201` with `data.log` containing `_id`, `kind`, `period`, `status`, `note`, `at`, and `by.name`.

Report card message: `Report card of <student name> for <Month YYYY> from <coaching name>. The PDF is attached.`

Part 2 sends nothing automatically. The link opens WhatsApp with the text filled in; staff send it and mark the result. Later an automatic sender will write the same log rows with channel `whatsapp_cloud`.

<a id="report-cards"></a>

## Monthly report card API

Base path `/coaching/api/v1/report-cards`. Roles: owner, staff. Teachers get 403. JSON in the usual `{ isSuccessful, data }` envelope, except the PDF download.

Scope: owner sees every centre; staff see only students and batches of their own centre. Anything outside that returns 404. Month is `YYYY-MM`; any past month is allowed; a future month returns 422 `DATE_IN_FUTURE`.

The report card is built fresh from the records every time; nothing is stored. Parent phone numbers are only used for the WhatsApp link.

A WhatsApp link cannot carry a file. Download the PDF first, open WhatsApp with the link, attach the PDF, then send and mark it as sent (`POST /message-logs` with `kind: report_card`).

## GET /report-cards

Query: `batchId` (required), `month` (required). One row per student on the batch roster for that month (admitted on or before the month's end, or today for the current month).

```json
{ "batch": { "_id": "...", "name": "JEE Batch 1", "academicYear": "2026-27" }, "month": "2026-12",
  "counts": { "total": 4, "sent": 1, "failed": 0, "notSent": 3 },
  "students": [ { "studentId": "...", "regNo": "2026-000001", "name": "Aarav Sharma", "attendancePercent": 100,
                  "testsSat": 1, "testsTotal": 2, "hasRemark": true,
                  "lastLog": { "status": "sent", "at": "...", "by": { "name": "Staff A" }, "note": "" } } ] }
```

- `attendancePercent`: `null` when no classes were marked.
- `testsTotal`: tests dated in the month with a line for the student; `testsSat` counts those with marks.
- `counts`: `sent` and `failed` count students whose newest report card message has that status; `notSent` is the rest.

## GET /report-cards/:studentId

Query: `month` (required).

```json
{ "reportCard": { "month": "2026-12", "monthLabel": "December 2026", "generatedOn": "2026-12-17",
                  "coachingName": "Test Coaching", "logo": null,
                  "student": { "_id": "...", "name": "Aarav Sharma", "regNo": "2026-000001", "grade": "12", "photo": null },
                  "batch": { "_id": "...", "name": "JEE Batch 1", "academicYear": "2026-27" },
                  "centre": { "name": "Centre A" },
                  "attendance": { "sessions": 3, "present": 2, "absent": 0, "late": 1, "attended": 3, "percent": 100 },
                  "tests": [ { "name": "Unit Test 04", "subject": "Mathematics", "date": "2026-12-14", "maxMarks": 100, "marks": 86, "percent": 86 } ],
                  "subjects": [ { "subject": "Mathematics", "tests": 1, "sat": 1, "marks": 86, "maxMarks": 100, "percent": 86 } ],
                  "overall": { "sat": 1, "marks": 86, "maxMarks": 100, "percent": 86 },
                  "remark": { "text": "Consistent effort. Revise mechanics weekly.", "by": { "name": "A. Mehta" } } },
  "message": { "to": "9876500001", "link": "https://wa.me/919876500001?text=...",
               "text": "Report card of Aarav Sharma for December 2026 from Test Coaching. The PDF is attached." },
  "lastLog": null }
```

- Attendance counts every class in the month (any batch) where the student has a mark. Late counts as attended.
- Percentages are marks obtained out of maximum marks, one decimal. There are no grade labels.
- `remark` is `null` when the teacher wrote none for the month.

## GET /report-cards/:studentId/pdf

Query: `month` (required). Returns `application/pdf` as an attachment named `report-card-<regNo>-<month>.pdf`, with `Cache-Control: no-store`.

## Errors

| Status | Code | When |
|---|---|---|
| 400 | `VALIDATION_ERROR` | `month` missing or not `YYYY-MM`, bad id |
| 403 | `FORBIDDEN` | teacher |
| 404 | `NOT_FOUND` | student or batch outside the caller's centre |
| 422 | `DATE_IN_FUTURE` | month after the current month |
| 422 | `NOT_ADMITTED` | the student is not admitted (card and PDF) |


# Audit report, 26 December 2026

## Readiness: NOT ready for deployment
The app has never been built or run in a browser, and documented core features are missing.

## Found and fixed
- studentdata had no row-level security (critical). Policies sd_admin, sd_own added; anonymous rights revoked.
- Helper functions callable by visitors: revoked; policies limited to signed-in users (c_public added for visitors).
- Unneeded truncate/references/trigger rights revoked.
- 14 foreign keys had no index: added (speed gain not measured; tables are empty).
- Dashboard crashed if an enrolled course was unpublished; enrolling twice raised an error. Fixed, not yet run.
- Added: lesson editing.

## Tested (live database, temporary users, rolled back)
Passed: instructor authoring; visitor course query; visitor denied studentdata and exams; lessons only after enrolment; keys hidden; quiz and exam marking; certificate issue and verify; students cannot change studentdata or roles; other users see no private records; admin role change and audit.
Not tested: real sign-up and email, the browser UI, playground sandbox, exam time expiry, attempt limit.

## Documentation requirements
| Status | Items |
|---|---|
| Database verified, UI not | Enrolment, quizzes, theory exams, certificate check, roles, audit of exams and role changes |
| Needs external configuration | Registration, email verification, password reset; live classes (outside meeting tool); videos (outside hosting) |
| Blocked by dependency | Cyber range, terminal, labs, flags, lab authoring: need VM/microVM hosts and orchestrator |
| Not implemented (not yet built) | Practical exams, assignments, reports, rubrics, analytics, export, institutions, MFA, PDF/QR certificates, video upload, built-in live video, gamification, notifications, question types beyond single choice, code checking and other languages, course/module editing and deletion, accessibility audit |

## Outstanding risks
No MFA for staff; no automated tests or lint setup; exam answers can be seen by any instructor who owns that course; dependency versions are ranges with no lockfile.

## Phase 2 update (replaces conflicting statements above)
Nothing is marked COMPLETE: no screen has been built or run in a browser.

| Feature | Before | Status | Now, and what remains |
|---|---|---|---|
| Assignments and submissions | Not built | PARTIALLY COMPLETE | Text/file, versions, deadlines, grading, CSV; no instructor attachments or student report |
| Video upload | Not built | PARTIALLY COMPLETE | Private storage, playback, delete; no progress bar or transcoding |
| MFA (TOTP) | Not built | PARTIALLY COMPLETE | Supabase Auth, QR, staff rights need code; no recovery codes, not mandatory, login limits are Supabase defaults only |
| Cyber range, terminal, labs | Blocked | BLOCKED | Needs virtualisation hosts; no integration code written |
| Practical exams | Not built | NOT IMPLEMENTED | |
| Analytics | Not built | NOT IMPLEMENTED | Only per-assignment CSV |
| PDF certificates, revocation | Partial | NOT IMPLEMENTED | Web verification only |
| Built-in live video | External links | NOT IMPLEMENTED | Needs a media server such as LiveKit or Jitsi and join-token code |

Tested in the database (rolled back): submission versions, late rejection, students cannot grade or edit, file and video access rules, outsider sees nothing, staff MFA rule. Not tested: real file transfer, TOTP enrolment, any UI.

## Phase 2 correction update (current; replaces earlier status for these rows)
| Item | Status | Evidence and remaining work |
|---|---|---|
| Hosting decision | COMPLETE as a recommendation | INFRASTRUCTURE.md; owner approval needed |
| Cyber range and terminal | BLOCKED | Database tables, `labs` function (deployed, never invoked) and screen written. No server, provisioner, gateway, templates or isolation tests |
| Vercel configuration | PARTIALLY COMPLETE | vercel.json added; never built or deployed |
| Practical exams, analytics, PDF certificates, built-in live video | NOT IMPLEMENTED | Not addressed in this pass |
| Assignments, video upload, MFA | PARTIALLY COMPLETE | Unchanged |

Tested in the database (rolled back): lab claim, one lab per student, enrolment check, capacity, session privacy, direct claim denied. Phase 2 is NOT complete and the application is NOT ready for production.

## Access and interface update
Signed-out visitors can only see Home, course overviews, certificate checks and sign-in. New super_admin role (one only) manages admins; tested in the database. Home, lesson and Studio use a video-site layout; the code editor runs JavaScript only. UI not tested in a browser.

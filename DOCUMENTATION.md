# CyberLab Academy: technical documentation

**Purpose:** cybersecurity learning platform (courses, quizzes, exams, certificates).
**Architecture:** Ionic React 8 + Vite single-page app → Supabase (Auth, REST, database functions) → PostgreSQL. No custom server or other integrations.

## Source
App.tsx routes; lib.tsx client and layout; Account.tsx sign-in; Learn.tsx catalogue, course, lesson, dashboard; Teach.tsx authoring; More.tsx library, exams, certificates, admin, playground.

## Routes
`/` catalogue, `/account`, `/course/:id`, `/lesson/:id`, `/dashboard`, `/teach`, `/admin`, `/code`, `/verify/:code`.

## Roles and security
| Role | May |
|---|---|
| Visitor | See published courses and module titles; verify a certificate by code |
| Student | Enrol, read enrolled lessons, take quizzes and exams, see own results |
| Instructor | Also manage own courses and see their results |
| Admin | Also manage any course, roles, audit log and studentdata |

Row-level security is on for every public table. Answer keys are readable only by course owners; marking happens in database functions. Privileged functions use a fixed search_path. The browser holds only the publishable key; never ship the service-role key. studentdata: admins full access, students read the row matching their confirmed email.

## Workflows
Register → confirm email → enrol → lessons → quiz → exam (3 attempts, server time limit) → certificate. Instructor: draft course → modules, lessons, questions → publish.

## Setup and deployment
1. `cp .env.example .env` (VITE_SUPABASE_URL, VITE_SUPABASE_ANON_KEY).
2. `npm install && npm run build`; host `dist/` with all paths served by index.html.
3. Supabase Auth: keep email confirmation on; add your `/account` URL to redirects.
4. Fresh database: run schema.sql, 002_features.sql, 003_security.sql in order (003 expects the studentdata table). The current project already has them.
5. Super admin: see supabase/006_super_admin.sql. Only the super admin can create admins.
Use a separate Supabase project for development.

## Operations
Back up before every migration (`supabase db dump`); check your plan's automatic backup and recovery options and rehearse a restore. Review security advisors and the audit log monthly. Connections go through Supabase's API, so the app manages no pool.

## Troubleshooting
"permission denied for function": signed out while calling a signed-in feature. Empty lessons: not enrolled. No email: check Auth email settings. Blank app: missing .env values.

## Assignments, uploads and two-factor login
Work.tsx holds these. Students submit text or a file; course owners grade and export CSV. Files open through short-lived signed links. TOTP is set up on the Account page; once a staff member enrols, staff rights require the code. MFA is optional, not forced. Lost authenticator: a project owner removes the factor in Supabase Auth.
Configuration: TOTP must be enabled in Supabase Auth. Fresh database: run 004 after 003.

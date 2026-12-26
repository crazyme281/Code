# Database reference (PostgreSQL 17, Supabase)
Generated from supabase/*.sql. Types, defaults, checks and foreign keys are shown as declared.

## profiles
User name and role

| Column or constraint | Definition |
|---|---|
| id | uuid primary key references auth.users on delete cascade |
| name | text not null default '' |
| role | text not null default 'student' check(role in('student','instructor','admin')) |

## courses
Courses

| Column or constraint | Definition |
|---|---|
| id | uuid primary key default gen_random_uuid() |
| title | text not null |
| level | int not null check(level between 1 and 5) |
| description | text not null default '' |
| published | boolean not null default false |
| author_id | uuid not null default auth.uid() references profiles |

## modules
Course sections

| Column or constraint | Definition |
|---|---|
| id | uuid primary key default gen_random_uuid() |
| course_id | uuid not null references courses on delete cascade |
| title | text not null |
| position | int not null default 1 |

## lessons
Lesson content

| Column or constraint | Definition |
|---|---|
| id | uuid primary key default gen_random_uuid() |
| module_id | uuid not null references modules on delete cascade |
| title | text not null |
| content | text not null default '' |
| video_url | text |
| estimated_minutes | int not null default 15 |
| position | int not null default 1 |

## questions
Quiz questions and answers

| Column or constraint | Definition |
|---|---|
| id | uuid primary key default gen_random_uuid() |
| lesson_id | uuid not null references lessons on delete cascade |
| prompt | text not null |
| options | jsonb not null |
| answer | int not null |
| explanation | text not null default '' |

## enrollments
Who is enrolled

| Column or constraint | Definition |
|---|---|
| user_id | uuid default auth.uid() references profiles on delete cascade |
| course_id | uuid references courses on delete cascade |
| primary | key(user_id,course_id) |

## completions
Completed lessons

| Column or constraint | Definition |
|---|---|
| user_id | uuid default auth.uid() references profiles on delete cascade |
| lesson_id | uuid references lessons on delete cascade |
| primary | key(user_id,lesson_id) |

## attempts
Quiz results

| Column or constraint | Definition |
|---|---|
| id | uuid primary key default gen_random_uuid() |
| user_id | uuid not null references profiles on delete cascade |
| lesson_id | uuid not null references lessons on delete cascade |
| score | int not null |
| total | int not null |
| created_at | timestamptz not null default now() |

## videos
Lecture links

| Column or constraint | Definition |
|---|---|
| id | uuid primary key default gen_random_uuid() |
| course_id | uuid not null references courses on delete cascade |
| title | text not null |
| url | text not null check(url like 'https://%') |

## live_classes
Scheduled meetings

| Column or constraint | Definition |
|---|---|
| id | uuid primary key default gen_random_uuid() |
| course_id | uuid not null references courses on delete cascade |
| title | text not null |
| starts_at | timestamptz not null |
| join_url | text not null check(join_url like 'https://%') |

## exams
Exam settings

| Column or constraint | Definition |
|---|---|
| id | uuid primary key default gen_random_uuid() |
| course_id | uuid not null references courses on delete cascade |
| title | text not null |
| minutes | int not null default 30 check(minutes between 1 and 180) |
| pass_mark | int not null default 60 check(pass_mark between 1 and 100) |

## exam_keys
Exam questions and answers

| Column or constraint | Definition |
|---|---|
| exam_id | uuid primary key references exams on delete cascade |
| questions | jsonb not null default '[]' |

## exam_attempts
Timed exam sittings

| Column or constraint | Definition |
|---|---|
| id | uuid primary key default gen_random_uuid() |
| exam_id | uuid not null references exams on delete cascade |
| user_id | uuid not null references profiles on delete cascade |
| started_at | timestamptz not null default now() |
| submitted_at | timestamptz |
| score | int |

## certificates
Issued certificates

| Column or constraint | Definition |
|---|---|
| code | uuid primary key default gen_random_uuid() |
| user_id | uuid not null references profiles on delete cascade |
| course_id | uuid not null references courses on delete cascade |
| issued_at | timestamptz not null default now() |
| unique(user_id,course_id) | unique(user_id,course_id) |

## audit_logs
Exam and role events

| Column or constraint | Definition |
|---|---|
| id | bigint generated always as identity primary key |
| user_id | uuid |
| event | text not null |
| created_at | timestamptz not null default now() |

## studentdata (existing table, not used by the app)
| Column | Definition |
|---|---|
| student_id | integer, primary key, sequence |
| first_name | varchar, nullable |
| last_name | varchar, nullable |
| email | varchar, nullable |
| phone_number | varchar, nullable |
| course_code | varchar, nullable |

## Indexes
Primary keys and unique(user_id,course_id) on certificates, plus one index on each foreign key listed at the end of 003_security.sql, for joins and policy checks.

## Functions, triggers, views
Policy helpers: is_staff, is_admin, owns_course, enrolled, module_course, lesson_course, my_confirmed_email. App calls: get_quiz, submit_quiz, start_exam, submit_exam, verify_certificate, admin_users, admin_set_role. Trigger: on_signup creates a profile. No views or storage buckets.

## Added by 004_work_video_mfa.sql
- assignments: coursework with a due time and late rule. submissions: versioned answers, file path, grade, feedback. videos gained `path` (url now optional). Column definitions are in the SQL file.
- Trigger `prepare` sets owner, version and late flag. Function mfa_ok feeds is_staff and is_admin.
- Private storage buckets: submissions (10 MB), videos (50 MB, MP4/WebM).

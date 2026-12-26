# CyberLab Academy (Stage 1)
Ionic React + Supabase (Auth, PostgreSQL, RLS).

1. Database: `supabase/schema.sql` then `supabase/002_features.sql` (already applied to project eafzteecqkdparedvmap).
   Super admin: see supabase/006_super_admin.sql.
2. Auth settings: keep "Confirm email" on; add `http://localhost:5173/account` (and your live URL) to redirect URLs.
3. `cp .env.example .env` and fill in the URL and anon key (never the service role key).
4. `npm install && npm run dev` (`npm run build` for production; host `dist/` with all paths served by index.html).
5. Register, then: `update profiles set role='instructor' where id=(select id from auth.users where email='you@example.com');`
6. Optional sample course: run `supabase/seed.sql`.

# ChurchFlow

Task and workflow coordination for a church: organization tree, assignments, review, blockers,
templates, workflows, notifications and web push. Next.js (App Router), Drizzle, Postgres, better-auth.

## Local development

```bash
npm install
cp .env.example .env.local   # fill in the Supabase values
npm run db:migrate
npm run dev
```

## Architecture

- **Auth:** Supabase Auth (email + password, email confirmation, password reset). Sessions are cookies
  refreshed by `src/proxy.ts`; the server verifies them with `getClaims()` in `src/lib/session.ts`.
- **Data:** Supabase Postgres, accessed only from the server with Drizzle (`DATABASE_URL`). The browser never
  talks to the Data API; migration `0009` turns on row-level security with no policies so the public key can
  read nothing. Any table you add later needs `ALTER TABLE ... ENABLE ROW LEVEL SECURITY` too.
- **Profiles:** `public.users.id` is the Supabase user id; the row is created on first sign-in.
- **Authorization:** all permission rules live on the server (`src/server/access.ts`).

## Going live

1. In Supabase **Authentication > URL Configuration**: set *Site URL* to your public URL and add
   `https://YOUR-DOMAIN/auth/callback` (and `http://localhost:3000/auth/callback` for dev) to *Redirect URLs*.
2. In **Authentication > Sign In / Providers > Email**: keep *Confirm email* on for production. For real
   volume, configure custom SMTP (the built-in sender is heavily rate limited).
3. Apply migrations: `npm run db:migrate` (uses `DIRECT_URL`).
4. Set the variables from `.env.example` on your host, then `npm run build && npm start`.
   Health probe: `GET /api/health`.
5. Open the site, create an account and set up your church. Any church can do the same: each one is
   a separate, isolated organization.

## Notes

- Multi-church: anyone can sign up and start a church (they become its administrator) or join one by
  invitation link. Every unit carries `organization_id`; all reads are scoped to the viewer's church.
- One account belongs to one church.
- Events (calendar, RSVP, coverage) are not part of this release; the schema exists but there is no API.

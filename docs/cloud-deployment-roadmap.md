# Cloud Deployment Roadmap

## Completed In This Step

- Added the initial PostgreSQL migration in `migrations/001_initial_schema.sql`.
- Added server-side demo role checks in `lib/auth.ts`.
- Guarded Admin-only workflow actions:
  - save layout;
  - start AI processing run;
  - create reviewer assignment.
- Added a Reviewer-only assigned-records endpoint.
- Deployed the first Cloud Run service:
  `https://church-register-platform-220122764758.asia-south1.run.app`

## Database Scope

The first migration supports:

- Google Drive references for authoritative original pages;
- private Cloud Storage preview object references;
- page-specific layout versions and boundaries;
- marriage records as one record per marriage entry;
- standard marriage field definitions;
- AI readings and uncertainty;
- reviewer suggestions and notes;
- Final Approved Value;
- reviewer assignments;
- review submissions;
- approval/reject/reopen actions;
- immutable record snapshots;
- field audit history;
- correction examples approved for future reuse;
- export jobs;
- background processing jobs.

## Auth Scope

Local development still uses demo users so the UI stays easy to test.

Production replacement:

1. Add Google OAuth or Firebase/Identity Platform.
2. Store signed-in users in `app_users`.
3. Store Admin/Reviewer membership in `user_roles`.
4. Replace `getCurrentUser()` in `lib/auth.ts`.
5. Keep the same `requireRole()` checks around protected backend actions.

## Next Cloud Steps

1. Add a real database client and migration command.
2. Create a Cloud SQL PostgreSQL instance or choose a temporary Supabase PostgreSQL database.
3. Add Google login credentials.
4. Connect Google Drive intake folder for originals.
5. Connect Cloud Storage buckets for generated previews.
6. Add background AI processing jobs.
7. Deploy the container to Cloud Run.

## Decisions Needed Before Real Deployment

- Google Cloud project ID.
- Production region.
- First Admin email addresses.
- First Reviewer email addresses.
- Google Drive folder ID for original images.
- Cloud SQL versus temporary Supabase PostgreSQL for today.
- First live AI provider to connect.

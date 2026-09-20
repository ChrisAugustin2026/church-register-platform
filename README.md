# Historical Church Register Digitisation Platform

Cloud-ready Next.js scaffold for a web application that helps Admins digitise historical church marriage registers with AI extraction, human review, strict version history, and approved-value exports.

This folder is intentionally separate from the existing workspace apps.

## What is included

- `docs/product-specification.md`: copied source-of-truth project specification.
- `docs/milestone-0-plan.md`: architecture, business rules, diagrams, database recommendation, risks, and open blockers.
- `docs/test-strategy.md`: milestone-level testing plan.
- `docs/cloud-deployment-roadmap.md`: current cloud handoff checklist and open decisions.
- `.env.example`: configuration shape without secrets.
- `migrations/001_initial_schema.sql`: initial PostgreSQL schema for Cloud SQL.
- `lib/auth.ts`: server-side demo role checks to be replaced by Google login.
- `Dockerfile`: production container shape for Cloud Run-style hosting.
- `app/admin`: Admin route for upload/layout, AI processing, and Admin review.
- `app/reviewer`: Reviewer-only route for assigned record correction.
- `app/api/workflow/*`: mock workflow contracts that will be backed by Google Drive, Cloud Storage, database tables, and AI providers.
- `public/assets/*`: supplied sample image plus generated header and record preview crops.

## Run Locally

Install dependencies:

```bash
npm install
```

Start the app:

```bash
npm run dev
```

Open:

- `http://localhost:3000/admin`
- `http://localhost:3000/reviewer`

## Verify

```bash
npm run typecheck
npm run build
npm run db:check
```

Apply migrations when `DATABASE_URL` points at a real PostgreSQL database:

```bash
npm run db:migrate
```

## Workflow Contracts

These endpoints are intentionally mocked today, but their request and response shapes match the planned cloud implementation:

- `GET /api/workflow/status`: project, page queue, saved layout, AI model options, latest run, and assignment.
- `GET /api/health/database`: database status, or mock-mode status when no real `DATABASE_URL` is configured.
- `GET /api/workflow/next-page`: next unprocessed Google Drive intake image.
- `POST /api/workflow/layout`: page-specific header and record boundary save.
- `POST /api/workflow/processing-runs`: selected AI provider/model processing run.
- `POST /api/workflow/assignments`: reviewer assignment for a full page or selected records.
- `GET /api/reviewer/assigned-records`: Reviewer-only assigned record list.

## Cloud Deployment Direction

The intended production path is:

1. Google login restricts access by Admin or Reviewer role.
2. Google Drive intake folder supplies originals.
3. Cloud Storage stores private originals, generated header crops, and record crops.
4. Database stores page status, layout boundaries, AI runs, field outputs, reviewer suggestions, notes, and Admin-approved values.
5. AI processing is queued per page using the selected provider and model.
6. Reviewers only see assigned crops and editable review fields.
7. Admin approves final values and exports approved rows.

Manual Cloud Run deployment helper:

```bash
GOOGLE_CLOUD_PROJECT=your-project-id GOOGLE_CLOUD_REGION=asia-south1 ./scripts/deploy-cloud-run.sh
```

## Guardrails Already Reflected

- One uploaded page is the AI processing unit.
- One processing action uses one Admin-selected model.
- Reviewers cannot select models, process pages, approve records, export, or access unassigned records.
- Each marriage record contains both parties and becomes one export row.
- Every Reviewer record view shows the page-specific header crop and selected record crop together.
- Final export is based on Admin-approved Final Approved Values only.

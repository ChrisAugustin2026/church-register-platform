# Milestone 0 Plan

## Understanding

The application digitises historical church marriage-register pages. An Admin uploads a complete page, defines page-specific layout boundaries, deliberately starts one AI processing run against one selected model, and then manages human review. Reviewers receive only assigned, preprocessed records and may correct, suggest, mark uncertainty, comment, save drafts, and submit. Admins approve each marriage record individually. Only Admin-approved Final Approved Values are exported.

## Confirmed Business Rules

- One complete uploaded page is the AI processing unit.
- One processing action calls exactly one selected model.
- Only Admins select providers, select models, and initiate AI processing.
- Reviewers do not compare models, process pages, approve records, export, or see unrestricted source links.
- One marriage record contains both parties and becomes one database record and one export row.
- Party 1 and Party 2 fields remain separate in storage and export.
- Every record review view must show the page-specific header crop and the selected record crop from the same original page.
- Header and selected record previews must remain horizontally aligned.
- Originals are authoritative in Google Drive; Cloud Storage holds private regenerable previews.
- Cloud Run local disk is temporary only.
- Original documents cannot be deleted through the application.
- Version history and audit history are mandatory.
- Reviewer corrections and rejected submissions are preserved.
- Only Admin-approved corrections can assist future processing.
- No automatic multi-model comparison, judge model, or provider switching.
- Final standard export contains Final Approved Values only.

## Architecture Diagram

```mermaid
flowchart LR
  Admin["Admin Browser"] --> App["Cloud Run Next.js App"]
  Reviewer["Reviewer Browser"] --> App
  App --> Auth["Invitation Auth"]
  App --> DB[("PostgreSQL")]
  App --> Drive["Google Drive Originals"]
  App --> GCS["Private Cloud Storage Previews"]
  App --> SM["Secret Manager"]
  App --> Jobs["Cloud Tasks / Worker Endpoint"]
  Jobs --> App
  App --> Provider["Vision Provider Adapter"]
  Provider --> OpenAI["OpenAI"]
  Provider --> Gemini["Gemini"]
  Provider --> Claude["Claude"]
```

## Proposed Technology Choices

- Frontend and backend: Next.js with TypeScript.
- UI: React plus a maintained component library, with custom image-layout tools.
- Database: PostgreSQL with Prisma or Drizzle migrations.
- Runtime validation: Zod.
- Image processing: Sharp.
- Export: a maintained `.xlsx` library such as ExcelJS.
- Deployment: Docker container on Cloud Run.
- Background jobs: Cloud Tasks calling protected Cloud Run endpoints for the first production implementation.
- Secrets: Google Secret Manager references only in configuration.
- Storage: Google Drive for authoritative originals, private Cloud Storage for previews and temporary exports.

## Database Recommendation

Use Cloud SQL for PostgreSQL for the production target because this is a Google Cloud-first architecture and keeps Cloud Run, Storage, Drive integration, Secret Manager, IAM, backups, and network controls in one operational environment.

Supabase PostgreSQL remains acceptable for a fast MVP only if authentication and development speed are more important than Google Cloud operational consolidation. Do not run both production databases.

### Database ADR Summary

| Factor | Cloud SQL PostgreSQL | Supabase PostgreSQL |
| --- | --- | --- |
| Cost | Predictable but instance-based | Quick start, can be lower early |
| Authentication | Pair with Firebase or Identity Platform | Integrated Auth available |
| Operations | More GCP setup, strong IAM fit | Less setup, separate platform |
| Backups | Managed Cloud SQL backups | Managed Supabase backups by plan |
| Local dev | Standard PostgreSQL locally | Standard PostgreSQL locally |
| Cloud Run | Native private connectivity options | External connection management |
| Recommendation | Production target | MVP shortcut if needed |

## Entity Relationship Diagram

```mermaid
erDiagram
  USERS ||--o{ USER_ROLES : has
  PROJECTS ||--o{ COLLECTIONS : contains
  COLLECTIONS ||--o{ REGISTERS : contains
  REGISTERS ||--o{ VOLUMES : contains
  VOLUMES ||--o{ PAGES : contains
  PAGES ||--o{ PAGE_LAYOUTS : has
  PAGE_LAYOUTS ||--o{ SOURCE_COLUMNS : defines
  PAGE_LAYOUTS ||--o{ RECORD_REGIONS : defines
  RECORD_TEMPLATES ||--o{ FIELD_DEFINITIONS : defines
  PAGES ||--o{ MARRIAGE_RECORDS : contains
  MARRIAGE_RECORDS ||--o{ RECORD_FIELD_VALUES : has
  FIELD_DEFINITIONS ||--o{ RECORD_FIELD_VALUES : shapes
  PAGES ||--o{ PROCESSING_RUNS : has
  PROCESSING_RUNS ||--o{ PROCESSING_RUN_RECORDS : returns
  PROVIDER_CONFIGURATIONS ||--o{ MODEL_CONFIGURATIONS : offers
  MARRIAGE_RECORDS ||--o{ REVIEWER_ASSIGNMENTS : assigned
  REVIEWER_ASSIGNMENTS ||--o{ REVIEW_SUBMISSIONS : submits
  MARRIAGE_RECORDS ||--o{ APPROVAL_ACTIONS : receives
  MARRIAGE_RECORDS ||--o{ RECORD_VERSIONS : snapshots
  RECORD_FIELD_VALUES ||--o{ FIELD_AUDIT_EVENTS : changes
  PAGES ||--o{ PREVIEW_OBJECTS : stores
  RECORD_FIELD_VALUES ||--o{ CORRECTION_EXAMPLES : may_create
  PROJECTS ||--o{ EXPORT_JOBS : exports
  USERS ||--o{ APPLICATION_AUDIT_EVENTS : creates
  BACKGROUND_JOBS }o--|| PAGES : operates_on
```

## Role-Permission Matrix

| Capability | Admin | Reviewer |
| --- | --- | --- |
| Sign in | Yes | Yes |
| Create projects/registers/volumes | Yes | No |
| Upload page originals | Yes | No |
| Define header, row, column boundaries | Yes | No |
| Configure provider/model | Yes | No |
| Start AI processing | Yes | No |
| Inspect processing runs | Yes | No |
| See assigned records | Yes | Yes, assigned only |
| Edit AI-prefilled fields | Yes | Yes, assigned active records only |
| Mark uncertainty/add suggestions/comments | Yes | Yes |
| Submit to Admin | No | Yes |
| Request Changes | Yes | No |
| Approve/reopen records | Yes | No |
| Export | Yes | No |
| Delete original documents | No | No |
| See provider credentials | No | No |

## Page Workflow

```mermaid
stateDiagram-v2
  [*] --> Uploaded
  Uploaded --> LayoutRequired
  LayoutRequired --> LayoutReady
  LayoutReady --> Processing
  Processing --> AIProcessed
  Processing --> ProcessingFailed
  AIProcessed --> PreliminaryAdminReview
  PreliminaryAdminReview --> PartiallyAssigned
  PreliminaryAdminReview --> Assigned
  Assigned --> ReviewerWorkInProgress
  ReviewerWorkInProgress --> PartiallySubmitted
  PartiallySubmitted --> Submitted
  Submitted --> PartiallyApproved
  PartiallyApproved --> Complete
```

## Record Workflow

```mermaid
stateDiagram-v2
  [*] --> AIProcessed
  AIProcessed --> AdminPreliminaryReview
  AdminPreliminaryReview --> ReadyForAssignment
  ReadyForAssignment --> Assigned
  Assigned --> ReviewerDraft
  ReviewerDraft --> SubmittedToAdmin
  SubmittedToAdmin --> ChangesRequested
  ChangesRequested --> ReviewerDraft
  SubmittedToAdmin --> Approved
  Approved --> Reopened
  Reopened --> AdminPreliminaryReview
```

## Proposed Repository Structure

```text
church-register-platform/
  app/
    api/
    admin/
    reviewer/
  src/
    auth/
    projects/
    registers/
    pages/
    layouts/
    previews/
    records/
    assignments/
    reviews/
    approvals/
    ai-providers/
    correction-library/
    exports/
    audit/
    storage/
    drive/
    jobs/
  prisma/
  tests/
  docs/
  public/
```

Milestone 1 currently uses `public/` as a static prototype. Later milestones should migrate it into the Next.js `app/` structure.

## Milestone Plan

1. Milestone 0: product spec, architecture plan, diagrams, ADR, env template, Dockerfile, test strategy.
2. Milestone 1: static UI prototype with mock data and supplied sample page.
3. Milestone 2: database, invitation auth, roles, server-side authorisation, versions, audit.
4. Milestone 3: Google Drive originals, Cloud Storage previews, signed access, preview generation.
5. Milestone 4: mock processing pipeline, provider interface, structured schema validation, processing-run history.
6. Milestone 5: assignment, review, approval, request changes, reopening, immutable snapshots.
7. Milestone 6: approved-only `.xlsx` and `.csv` export.
8. Milestone 7: first live AI provider.
9. Milestone 8: additional providers one at a time.
10. Milestone 9: correction-assisted transcription.

## Risks And Mitigations

- Handwriting and faint lines may defeat automation: keep Admin-controlled boundaries mandatory.
- Duplicate paid AI calls: use processing jobs, idempotency keys, and immutable runs.
- Reviewer data leakage: enforce assignment checks server-side before issuing preview access.
- Preview alignment drift: store normalised page coordinates and shared horizontal crop ranges.
- Spreadsheet injection: escape risky exported text values.
- Overbuilding early: keep Milestone 1 static and mock-only.
- Secrets exposure: use Secret Manager references and redact logs.
- Historical ambiguity: preserve uncertainty states and alternatives instead of forcing false certainty.

## Questions That Block Later Implementation

- Which authentication provider should be selected for Milestone 2: Firebase/Google Identity Platform or Supabase Auth?
- Should production target Cloud SQL immediately, or is a Supabase MVP preferred for speed?
- Which Google account or Workspace owns the authoritative Drive folder?
- Which India region should be preferred after checking service availability and cost?
- What maximum upload size and image dimension limits should be enforced initially?
- Who are the first Admin and Reviewer accounts for invitation-only access?

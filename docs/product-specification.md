Below is a complete master instruction you can provide to Codex. It consolidates the workflow, roles, Google Cloud architecture, image handling, AI-provider design, correction-assisted transcription, version history, security, exports, and development sequence discussed so far.

The architecture uses Cloud Run as the stateless application backend, Cloud Storage for private preview objects, Google Drive for the authoritative original scans, and Secret Manager for credentials. Cloud Run’s local filesystem is disposable, so no permanent files should depend on it. Cloud Storage signed URLs provide time-limited access to specific private objects, while the Drive API supports upload and download of the original archival files. ([Google Cloud Documentation][1])

---

# Master Codex Instruction

## Project title

**Historical Church Register Digitisation and Human Review Platform**

## Your role

Act as the senior software architect and implementation engineer for this project.

Build the application incrementally. Do not attempt to implement the entire production system in one uncontrolled pass.

Before changing code:

1. Read this entire specification.
2. Create an implementation plan.
3. Identify assumptions, risks and unresolved technical decisions.
4. Inspect the existing repository, if one exists.
5. Do not silently change any confirmed business rule.
6. Do not introduce additional AI processing, model comparison, automatic approval or automatic correction features that are not specified here.
7. Prefer simple, maintainable and testable implementation over unnecessary complexity.

The application will be primarily used on laptops and desktop browsers. It is a web application, not an Android application.

---

# 1. Purpose of the application

The application is intended to digitise old handwritten church registers, beginning with historical marriage registers.

The source material consists of photographed or scanned register pages containing:

* printed or handwritten column headers;
* faint table lines;
* multiple marriage entries on one page;
* difficult historical handwriting;
* names, ages, professions, residences and family details;
* signatures, marks, witnesses and officiant information;
* potentially different page formats across registers;
* occasional Tamil or other writing that does not need to be included in the final export unless the Admin deliberately enters it as a final value.

AI vision will create an initial transcription of a complete uploaded page.

AI output will not be treated as automatically correct. Human users must be able to review and correct each individual marriage entry.

The system must support:

* Admin-controlled AI processing;
* prefilled editable transcription fields;
* limited Reviewer correction;
* individual marriage-record approval;
* correction-assisted transcription for later pages;
* strict version history;
* Excel export of final approved data.

---

# 2. Core business definitions

## 2.1 Page

A **Page** is one complete uploaded photograph or scan of a register page.

One complete page is the unit sent to an AI model in one processing request.

## 2.2 Marriage record

A **Marriage Record** is one complete marriage entry, including both parties and associated information.

One marriage record:

* may occupy more than one physical handwritten line;
* contains both Party 1 and Party 2;
* contains the related parents, witnesses, signatures, officiant and notes;
* becomes one database record;
* becomes one row in the final Excel export.

Do not treat each physical handwritten line as an independent marriage record.

## 2.3 Source layout

The **source layout** is the visible arrangement of headers, rows and columns in the scanned page.

The source layout may differ between pages and registers.

## 2.4 Standard marriage schema

The **standard marriage schema** is the consistent set of database and export fields into which every source register format is converted.

The source layout may vary, but the final standard schema must remain consistent.

## 2.5 AI Reading

**AI Reading** is the value initially returned by the selected AI model.

## 2.6 Reviewer Correction

**Reviewer Correction** is a correction or suggestion entered by an assigned Reviewer.

## 2.7 Final Approved Value

**Final Approved Value** is the value selected or edited and approved by an Admin.

Only the Final Approved Value is used in the standard final export.

Do not use confusing technical terminology such as “normalised value” in the normal user interface. Internally, a database column may use a technical name, but the user-facing label must be:

> Final Approved Value

---

# 3. User roles

Support only two user roles:

1. Admin
2. Reviewer

There may initially be approximately two Admin users.

One Admin’s personal Google account will own the main Google Drive folder containing the original register images.

## 3.1 Admin permissions

An Admin can:

* sign in;
* create and manage projects;
* create registers and volumes;
* upload original register pages;
* organise original files in Google Drive;
* define or adjust header boundaries;
* define or adjust marriage-record row boundaries;
* define or adjust visible column boundaries;
* define source-column mappings;
* confirm the expected number of marriage records on a page;
* configure available AI providers and models;
* choose the AI model for processing;
* initiate AI processing;
* test different models through separate deliberate processing runs;
* inspect AI responses;
* select which processing run becomes the working version;
* edit AI-extracted fields;
* approve corrections for reuse as future examples;
* assign a complete page to one Reviewer;
* assign individual marriage records to Reviewers;
* change or revoke assignments;
* review Reviewer corrections and suggestions;
* edit the Final Approved Value;
* approve or reject each marriage record individually;
* reopen approved records;
* see full audit and version history;
* export approved records;
* revoke Reviewer access;
* manage relevant project settings.

## 3.2 Reviewer permissions

A Reviewer can only:

* sign in;
* see pages or marriage records assigned to them;
* open an assigned marriage record;
* see the source header image for that page;
* see the selected marriage-entry image;
* see AI-prefilled editable fields;
* correct the prefilled text;
* mark a field as uncertain;
* provide an alternative suggestion;
* add comments;
* save a draft;
* submit a record to an Admin;
* respond to an Admin rejection by creating a new revision.

A Reviewer must not be allowed to:

* upload pages;
* select an AI provider;
* select an AI model;
* initiate an AI request;
* reprocess a page;
* compare models;
* see token consumption;
* see provider credentials;
* modify page headers;
* modify row boundaries;
* modify column boundaries;
* modify source-field mappings;
* approve records;
* delete source files;
* delete previews;
* delete corrections;
* delete previous versions;
* export project data;
* directly open unrestricted Google Drive links;
* access pages or records not assigned to them;
* see another Reviewer’s unassigned work.

These restrictions must be enforced server-side. Do not rely only on hiding buttons in the frontend.

---

# 4. End-to-end workflow

Implement the following workflow.

## 4.1 Project setup

1. Admin creates a project.
2. Admin creates or selects a register.
3. Admin creates or selects a volume.
4. Admin selects the record template.
5. Initially, the available template is Marriage Register.
6. Baptism Register support will be added later after a sample baptism page is supplied.
7. Do not invent the baptism schema now.

Recommended hierarchy:

```text
Project
└── Collection or Church
    └── Register
        └── Volume
            └── Page
                └── Marriage Record
```

Do not require every hierarchy level if it adds unnecessary friction, but the database should support this organisation.

## 4.2 Page upload

1. Admin uploads one complete register-page image.
2. Accept common formats such as JPEG, PNG and WebP.
3. PDF support may be added later unless already straightforward.
4. Validate file type and size.
5. Store the original file in the configured Google Drive folder.
6. The original file is the authoritative archival source.
7. Store the Google Drive file ID and relevant metadata in the database.
8. Do not expose a public Drive link.
9. Do not permanently store the authoritative original file on Cloud Run.
10. Do not allow the Admin or Reviewer to delete the original file through the application.

Store:

* original filename;
* Drive file ID;
* MIME type;
* image width;
* image height;
* upload timestamp;
* uploaded-by user;
* checksum where practical;
* register and volume association;
* page number;
* archival status.

## 4.3 Page preparation

After upload, show the complete page to the Admin.

Provide image controls for:

* zoom;
* pan;
* rotate;
* straighten or deskew if practical;
* brightness;
* contrast;
* reset to original;
* full-screen view.

Image adjustments used only for display or AI preparation must not overwrite the authoritative original.

The Admin must define or confirm:

* the page-specific header region;
* the horizontal boundaries of every marriage record;
* the horizontal image range that should be displayed;
* visible column boundaries;
* expected marriage-record count;
* optional source-column labels or mappings.

The application may suggest boundaries, but the Admin remains in control.

Do not assume faint printed lines can always be detected automatically.

## 4.4 Page-specific header

Every uploaded page has its own header region.

The header is not universal.

Even pages in the same register may have different:

* alignment;
* crop;
* perspective;
* curvature;
* heading position;
* column widths;
* damage;
* page format.

Store one header coordinate set for each page.

Do not use the visual header crop from one page for a marriage record from another page.

## 4.5 Record boundaries

Store one coordinate set for each marriage record on the page.

Coordinates should preferably use a stable representation, such as normalised values relative to the original image dimensions:

```text
x: 0.05
y: 0.32
width: 0.91
height: 0.08
```

Normalised coordinates are preferable because previews may use different resolutions.

Also store the original image width and height.

Allow the Admin to:

* add a record boundary;
* resize a boundary;
* remove an incorrectly suggested boundary;
* split a boundary;
* merge boundaries;
* reorder record numbers;
* confirm the final number of records.

A record boundary includes the complete marriage entry, including both parties.

## 4.6 Column boundaries and field mapping

Allow the Admin to define page-specific visible column boundaries.

Where practical, allow each source column to be mapped to one or more standard fields.

Example:

```text
Source column: Name of Parties
Maps to:
- Party 1 Given Name
- Party 1 Surname
- Party 2 Given Name
- Party 2 Surname
```

Another example:

```text
Source column: Father’s Name and Surname
Maps to:
- Party 1 Father Given Name
- Party 1 Father Surname
- Party 2 Father Given Name
- Party 2 Father Surname
```

Do not require perfect mapping before the first prototype, but design the data model to support it.

---

# 5. AI processing rules

## 5.1 Processing unit

The processing unit is:

> One complete uploaded page.

One AI-processing action sends one complete page to one selected model.

The model should be given:

* the complete page image;
* the confirmed page header location;
* confirmed record boundaries;
* confirmed record count;
* visible column information if available;
* the standard marriage schema;
* selected correction examples when available;
* strict structured-output instructions.

Do not make one paid model call per field.

Do not make one paid model call per record during standard page processing unless an Admin explicitly requests a future feature.

## 5.2 Admin-only model selection

Only an Admin can select the provider and model.

Reviewers receive already processed text and have no role in model selection.

## 5.3 Single-model guardrail

One processing action must call exactly one selected AI model.

The application must never automatically:

* call multiple providers;
* call a second model for verification;
* call a judge model;
* compare model results;
* retry with a different provider;
* process the same image with multiple models;
* allow a Reviewer to initiate processing.

If the Admin wants to test another model, the Admin must deliberately start a new processing run.

Before initiating a paid request, show:

* provider;
* model;
* page;
* processing-run number;
* estimated or known action type;
* confirmation button.

Use wording such as:

> Process Page 12 using the selected model?

Do not pretend to provide an exact cost estimate unless pricing data is available and maintained.

## 5.4 Processing runs

Every AI attempt must create a separate immutable processing-run record.

Store:

* processing-run ID;
* page ID;
* provider;
* model identifier;
* provider model version if available;
* prompt version;
* selected reference-example IDs;
* start time;
* completion time;
* status;
* raw provider response;
* parsed structured output;
* validation result;
* error details;
* Admin who initiated it;
* token or usage metadata returned by the provider;
* request correlation ID where available.

Never overwrite an earlier model run.

An Admin may select one completed run as the active working run.

Only the selected working run should be used to prefill the editable records or be sent to Reviewers.

## 5.5 Modular provider architecture

Do not hard-code the system to one AI provider.

Implement a provider-adapter interface.

Initial architecture should support future adapters for:

* OpenAI;
* Google Gemini;
* Anthropic Claude;
* other vision-capable providers added later.

A provider adapter should expose a consistent interface, such as:

```typescript
interface VisionTranscriptionProvider {
  providerKey: string;

  listConfiguredModels(): Promise<ModelConfiguration[]>;

  processPage(input: ProcessPageInput): Promise<ProcessPageResult>;

  validateConfiguration(): Promise<ProviderHealthResult>;
}
```

Do not hard-code temporary model names throughout the application.

Store model configuration in a database or controlled configuration layer.

Provider credentials must be loaded from Google Secret Manager and must never be:

* committed to the repository;
* included in frontend JavaScript;
* returned through public APIs;
* logged;
* stored in ordinary database fields.

Secret Manager is designed for sensitive values such as API keys and credentials. ([Google Cloud Documentation][2])

## 5.6 AI response format

Require structured JSON output matching a versioned schema.

Do not directly trust provider output.

Validate:

* valid JSON;
* schema version;
* page identifier;
* record count;
* record ordering;
* required field names;
* value types;
* uncertainty values;
* empty-field representation;
* duplicate record IDs.

If the Admin-confirmed number of marriage records is six and the AI returns five or seven, mark the processing run as:

> Completed with validation warning

Do not silently create or remove records.

## 5.7 AI uncertainty

For each field, the AI may return:

* proposed reading;
* uncertainty state;
* alternative readings;
* short note where necessary.

Do not treat an AI confidence percentage as scientifically reliable.

Use simple categories:

* High
* Medium
* Low
* Not provided

The human user remains the final judge.

## 5.8 No automatic finalisation

AI output must never automatically become a Final Approved Value.

The initial Final Approved Value may be prefilled from the AI Reading for convenience, but it must remain unapproved until an Admin approves it.

---

# 6. Correction-assisted transcription

## 6.1 Mandatory correction storage

Every meaningful correction must be stored.

The system must preserve:

* original AI Reading;
* Admin preliminary edit;
* Reviewer Correction;
* Admin Final Approved Value;
* previous values;
* editor;
* timestamp;
* reason or comment where provided;
* approval state.

Do not overwrite the AI Reading when a user changes a field.

## 6.2 Purpose

Corrections should assist later AI processing so the selected model does not rely only on its general knowledge.

This is not automatic fine-tuning.

Use the term:

> Correction-assisted transcription

The application should retrieve relevant Admin-approved examples and include them as context when processing later pages.

## 6.3 Eligible examples

Only examples explicitly approved by an Admin may assist future AI requests.

Do not use:

* Reviewer drafts;
* unsubmitted corrections;
* rejected suggestions;
* unresolved disagreements;
* unapproved Admin edits;
* records marked uncertain without final approval.

## 6.4 Example content

An approved reusable example may include:

* source page ID;
* field type;
* relevant source crop coordinates;
* approved value;
* AI’s earlier incorrect reading;
* register;
* volume;
* nearby page number;
* source format;
* recurring surname;
* recurring place;
* recurring profession;
* recurring officiant;
* handwriting grouping where later supported.

## 6.5 Relevance order

Prefer examples in this order:

1. same register;
2. same volume;
3. nearby pages;
4. same page format;
5. same apparent handwriting;
6. same field type;
7. same recurring terminology;
8. same recurring name or place.

Do not retrieve examples from unrelated projects indiscriminately.

## 6.6 Example limit

Keep the number of examples deliberately small.

Initial configurable defaults:

* up to three complete approved marriage-record examples;
* up to ten field-specific examples;
* apply provider context-size limits;
* avoid redundant examples;
* record exactly which examples were sent.

These numbers are starting defaults, not fixed business rules.

## 6.7 Admin control

Before processing, the Admin should be able to see a compact list of suggested examples and:

* accept them;
* remove individual examples;
* disable all examples;
* proceed with the selected model.

The system may suggest examples automatically, but it must not change the Admin-selected model.

## 6.8 Approved-example lifecycle

An Admin can:

* mark an approved record or field as eligible for reuse;
* remove an example from future reuse without deleting its history;
* inspect where an example was previously used.

Removing reuse eligibility must not alter previous processing runs.

---

# 7. Standard marriage schema

Create a versioned and configurable Marriage Register schema.

Initial fields should include the following.

## 7.1 Record identification

* Project
* Collection or Church
* Register
* Volume
* Page Number
* Marriage Record Number
* Source Reference
* Record Status

## 7.2 Date

* Marriage Year
* Marriage Month
* Marriage Day
* Full Marriage Date, derived where valid

Preserve separate year, month and day fields because historical registers may not contain a complete machine-readable date.

## 7.3 Party 1

* Party 1 Given Name
* Party 1 Surname
* Party 1 Age
* Party 1 Marital Condition
* Party 1 Profession
* Party 1 Residence
* Party 1 Father Given Name
* Party 1 Father Surname
* Party 1 Father Profession, where present
* Party 1 Signature or Mark
* Party 1 Notes

## 7.4 Party 2

* Party 2 Given Name
* Party 2 Surname
* Party 2 Age
* Party 2 Marital Condition
* Party 2 Profession
* Party 2 Residence
* Party 2 Father Given Name
* Party 2 Father Surname
* Party 2 Father Profession, where present
* Party 2 Signature or Mark
* Party 2 Notes

## 7.5 Ceremony

* Marriage by Banns or Licence
* Ceremony Place
* Officiant
* Officiant Role
* General Ceremony Notes

## 7.6 Witnesses

* Witness 1
* Witness 2
* Additional Witnesses
* Witness Notes

## 7.7 General

* Original Notes
* Reviewer Notes
* Admin Notes
* Uncertainty Summary

Avoid combining Party 1 and Party 2 values into the same final Excel cell unless the field is genuinely shared.

## 7.8 Configurability

Do not permanently hard-code all fields into the frontend.

Use a template definition that can later support:

* different marriage formats;
* baptism registers;
* additional register types.

However, do not overbuild a full no-code form designer in the first milestone.

A versioned JSON field-definition structure is acceptable.

---

# 8. Field data model

Each field value should preserve multiple layers.

Recommended internal structure:

```typescript
type RecordFieldValue = {
  fieldDefinitionId: string;
  aiReading: string | null;
  aiConfidence: "HIGH" | "MEDIUM" | "LOW" | "NOT_PROVIDED";
  aiAlternatives: string[];
  adminPreliminaryValue: string | null;
  reviewerCorrection: string | null;
  reviewerSuggestion: string | null;
  finalApprovedValue: string | null;
  uncertaintyState: UncertaintyState | null;
  reviewerComment: string | null;
  adminComment: string | null;
  sourceColumnId: string | null;
  currentVersion: number;
};
```

Do not assume this exact structure must be used if a more relational database structure is cleaner.

## 8.1 Uncertainty states

Support distinct values for:

* Empty in original
* Illegible
* Damaged
* Uncertain
* Not applicable
* Ditto from previous record
* Partially readable

These states are not interchangeable.

A blank field must not automatically mean illegible.

## 8.2 Suggestions

A Reviewer should be able to write:

> Possibly “Solomon”

without being forced to replace the current value.

Provide separate controls for:

* correction;
* suggestion;
* uncertainty state;
* comment.

---

# 9. Page and record statuses

## 9.1 Page statuses

Suggested page statuses:

* Uploaded
* Layout Required
* Layout Ready
* Processing
* AI Processed
* Preliminary Admin Review
* Partially Assigned
* Assigned
* Reviewer Work in Progress
* Partially Submitted
* Submitted
* Partially Approved
* Complete
* Processing Failed

## 9.2 Record statuses

Suggested marriage-record statuses:

* AI Processed
* Admin Preliminary Review
* Ready for Assignment
* Assigned
* Reviewer Draft
* Submitted to Admin
* Changes Requested
* Approved
* Reopened

Keep status transitions explicit and validated.

## 9.3 Approval level

AI processes a complete page.

Admin approval occurs separately for each individual marriage record.

A page becomes Complete only when all required marriage records are approved.

---

# 10. Assignment workflow

## 10.1 Whole-page assignment

An Admin may assign an entire page to one Reviewer.

This creates an assignment for every eligible marriage record on that page.

The Reviewer still edits each marriage record separately.

Provide:

* Previous Record;
* Next Record;
* record list;
* per-record status;
* page progress such as `4 of 7 submitted`.

## 10.2 Individual-record assignment

An Admin may assign individual marriage records to different Reviewers.

Each record may have only one active Reviewer assignment at a time.

## 10.3 Assignment protection

A Reviewer can edit only:

* an assigned record;
* while the assignment is active;
* while the record is not locked for Admin review.

Do not allow two Reviewers to actively edit the same record.

## 10.4 Submission locking

When a Reviewer submits a record:

* create a submission snapshot;
* preserve the submitted content;
* make the record read-only for the Reviewer;
* notify or surface it to the Admin;
* keep it locked until the Admin approves or requests changes.

## 10.5 Rejection

Use the user-facing phrase:

> Request Changes

rather than only “Reject,” where appropriate.

Requesting changes must:

* preserve the Reviewer’s submitted version;
* preserve Admin comments;
* create a new editable Reviewer revision;
* never restore an older version destructively;
* never delete corrections.

---

# 11. Version history

Version history is mandatory.

## 11.1 Required snapshots

Create durable snapshots at major events:

* AI processing completed;
* active processing run selected;
* Admin preliminary edit completed;
* record assigned;
* Reviewer submitted;
* Admin requested changes;
* Reviewer resubmitted;
* Admin approved;
* approved record reopened.

Do not create an immutable full version for every keystroke.

## 11.2 Draft autosave

Autosave Reviewer and Admin drafts.

Use:

* debounced autosave;
* explicit Save Draft button;
* visible saved status;
* conflict protection;
* last-saved timestamp.

## 11.3 Version contents

A version snapshot should include:

* record values;
* status;
* source run;
* assignment;
* comments;
* uncertainty states;
* created-by user;
* timestamp;
* version reason;
* parent version.

## 11.4 Reopening approved records

When an Admin reopens an approved record:

1. preserve the previously approved version;
2. create a new working version;
3. change status to Reopened;
4. exclude it from the default approved-only export until reapproved;
5. retain the prior approval in history;
6. require a new Admin approval.

---

# 12. Image-storage architecture

## 12.1 Authoritative original

Store the original uploaded page in Google Drive.

The Drive file remains the authoritative source.

The Drive API supports upload, download and file metadata operations. ([Google for Developers][3])

## 12.2 Review previews

Use a private Google Cloud Storage bucket for regenerable review previews.

Store:

* page display preview;
* one page-specific header preview;
* one compressed preview for each marriage record;
* optional enhanced previews;
* temporary generated Excel files where useful.

Cloud Storage preview objects are cache objects, not authoritative archival files.

## 12.3 Do not use Cloud Run disk permanently

Cloud Run instances have disposable filesystems and may shut down or be replaced. Never depend on Cloud Run local storage for originals, previews, exports or application state. ([Google Cloud Documentation][1])

Temporary local files may be used during a request, but must be removed after success or failure.

Prefer streaming and in-memory processing where safe.

## 12.4 Object structure

Use deterministic object paths such as:

```text
review-previews/
  project-{projectId}/
    register-{registerId}/
      volume-{volumeId}/
        page-{pageId}/
          page-preview.webp
          header.webp
          records/
            record-{recordId}.webp
```

Do not use personal names in object paths.

## 12.5 Preview generation

After the Admin confirms the page layout:

1. retrieve the original from Drive;
2. create a compressed full-page display preview;
3. crop the page-specific header region;
4. create one compressed record preview for each confirmed marriage record;
5. save previews to the private Cloud Storage bucket;
6. store object paths and generation version in the database;
7. remove local temporary files.

## 12.6 Header and record alignment

The header crop and selected record crop are both images from the same original page.

They must:

* use the same horizontal crop start;
* use the same horizontal crop end;
* preserve the same aspect relationship;
* be displayed at the same rendered width;
* keep source columns aligned.

The header and record may be separate image objects but should visually appear as one review panel.

Example:

```text
┌──────────────────────────────────────────────┐
│ PAGE-SPECIFIC HEADER IMAGE                   │
│ Date | Names | Age | Profession | Residence │
├──────────────────────────────────────────────┤
│ SELECTED MARRIAGE RECORD IMAGE               │
│ handwritten marriage-entry content          │
└──────────────────────────────────────────────┘
```

Do not generate one ordinary rectangular crop containing the header and all rows between the header and selected record.

Use two aligned crops.

## 12.7 Cache invalidation

If the Admin changes:

* the header boundary;
* a record boundary;
* horizontal crop range;
* rotation;
* image enhancement settings;

invalidate only the affected preview objects and regenerate them.

Use a preview-generation version or content hash to avoid stale browser cache.

## 12.8 Reviewer latency

Preload:

* the current record preview;
* previous record preview;
* next record preview;
* page header preview.

Reuse one header preview across all records on the same page.

Use browser caching with secure URLs where possible.

## 12.9 Private access

The Cloud Storage bucket must remain private.

Generate short-lived V4 signed URLs or use an authenticated backend image endpoint.

Signed URLs provide time-limited access to a specific Cloud Storage resource, but anyone possessing an active signed URL may use it until expiry. Therefore:

* keep expiry short;
* authorise the user before issuing it;
* issue access only for assigned resources;
* do not log full signed URLs;
* do not store signed URLs permanently;
* regenerate them when needed. ([Google Cloud Documentation][4])

## 12.10 Download restrictions

Do not show download controls to Reviewers.

Do not expose:

* unrestricted Drive URLs;
* permanent public object URLs;
* bucket-listing access;
* storage credentials.

Acknowledge through design and documentation that a browser application cannot completely prevent screenshots or photographs of the screen.

Optional deterrents may include:

* visible Reviewer watermark;
* user name or email watermark;
* timestamp;
* access logging;
* disabled context-menu actions.

Do not claim that these measures guarantee prevention of copying.

---

# 13. Google Cloud architecture

Use Google Cloud infrastructure where appropriate.

## 13.1 Recommended services

### Cloud Run

Use Cloud Run for:

* backend API;
* application server;
* authorisation enforcement;
* page-processing orchestration;
* image-preview generation;
* AI-provider calls;
* export generation;
* signed-URL issuance.

Cloud Run is a managed container platform and its local filesystem is disposable, so persistent state must live elsewhere. ([Google Cloud Documentation][1])

### Google Cloud Storage

Use private Cloud Storage for:

* regenerable preview images;
* cached record crops;
* cached header crops;
* temporary downloadable exports.

### Google Drive

Use the owning Admin’s Google Drive for:

* authoritative original page images;
* archival folder organisation.

### Secret Manager

Use Secret Manager for:

* AI provider API keys;
* Google OAuth credentials where applicable;
* Drive integration secrets;
* database credentials where not supplied through managed identity;
* signing-related secrets where required.

### Database

Prefer one of the following and document the choice:

* Google Cloud SQL for PostgreSQL, for a more fully Google-hosted architecture;
* Supabase PostgreSQL, if faster initial development and integrated authentication are preferred.

Do not run both without a clear reason.

For a Google Cloud-first production architecture, Cloud SQL for PostgreSQL is the preferred target.

For an MVP, Supabase may be acceptable if this substantially reduces implementation time.

Before implementation, write an architecture decision record comparing:

* cost;
* authentication;
* operational complexity;
* database backups;
* migrations;
* local development;
* Cloud Run connection management.

Do not begin by creating duplicate production databases.

## 13.2 Authentication

Use secure application authentication.

Possible initial options:

* Google Identity Platform;
* Firebase Authentication;
* Supabase Auth if Supabase is selected.

Support invitation-only accounts.

Do not allow public registration.

Each account must have an application role stored server-side.

Revoking a Reviewer must:

* prevent future login or access;
* invalidate active sessions where practical;
* preserve all previous corrections;
* preserve audit history;
* preserve submitted versions;
* preserve attribution.

## 13.3 Service accounts and IAM

Use dedicated service accounts.

Apply least privilege.

Separate identities where practical for:

* Cloud Run runtime;
* deployment;
* preview generation;
* Drive access;
* signed-URL generation.

Do not give Reviewer users direct Cloud Storage or Drive IAM access.

The application backend mediates access.

## 13.4 Regions

Use one primary region for:

* Cloud Run;
* Cloud Storage;
* database.

Choose a India region based on availability, cost and organisational requirements.

Do not hard-code a region throughout the source code. Use deployment configuration.

## 13.5 Background processing

Page processing and preview generation may exceed a normal interactive request time.

Design a background-job mechanism.

Possible implementation:

* Cloud Tasks invoking a protected Cloud Run endpoint;
* Pub/Sub and a worker;
* Cloud Run Jobs for suitable batch work.

For the first implementation, prefer the simplest reliable approach.

The UI should:

* create the processing request;
* return a job ID;
* display status;
* poll or subscribe for progress;
* allow safe retry after failure;
* never initiate duplicate paid model calls due to browser refresh.

Use idempotency keys.

---

# 14. Suggested application stack

Use:

* Next.js with TypeScript;
* React;
* a well-maintained component library;
* PostgreSQL;
* Prisma or Drizzle ORM;
* Zod for runtime validation;
* Google Cloud client libraries;
* Sharp or an equivalent maintained image-processing library;
* a reliable `.xlsx` generation library;
* Docker;
* Cloud Run deployment;
* automated database migrations;
* unit and integration tests.

Do not introduce microservices unless they solve a clear requirement.

A modular monolith is appropriate for the first release.

Suggested internal modules:

```text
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
```

---

# 15. Admin interface

## 15.1 Admin dashboard

Show:

* projects;
* register and volume;
* page counts;
* pages awaiting layout;
* pages awaiting processing;
* records awaiting Admin review;
* records assigned;
* Reviewer progress;
* approved-record count;
* failed processing jobs.

## 15.2 Page preparation screen

Layout suggestion:

```text
┌───────────────────────────────────────────────────────────────┐
│ Project | Register | Volume | Page | Status                  │
├──────────────────────────────────────────┬────────────────────┤
│                                          │ Layout controls    │
│ Complete uploaded page                   │ Header region      │
│                                          │ Record boundaries  │
│ Editable overlays                        │ Column boundaries  │
│                                          │ Expected records   │
│ Zoom / rotate / brightness / contrast    │ Save layout        │
│                                          │ Generate previews  │
└──────────────────────────────────────────┴────────────────────┘
```

The Admin can preview exactly what a Reviewer will see.

Require Admin confirmation that:

* the complete header is visible;
* all relevant headings are included;
* the selected record includes both parties;
* header and record columns align;
* the crop is readable.

## 15.3 Processing screen

Show:

* selected page;
* selected provider;
* selected model;
* selected approved examples;
* expected record count;
* Start Processing;
* processing status;
* validation warnings;
* processing-run history.

## 15.4 Admin record workspace

Show:

* page-specific header image;
* selected marriage-record image;
* model and processing-run metadata;
* AI Reading;
* Reviewer Correction;
* Final Approved Value;
* Reviewer suggestion;
* uncertainty;
* Reviewer comments;
* Admin comments;
* field-level differences;
* version history;
* assignment controls;
* Request Changes;
* Approve;
* Reopen.

Allow the Admin to edit Final Approved Values before approval.

Use clear visual distinction between:

* AI Reading;
* Reviewer Correction;
* Final Approved Value.

Do not rely only on colour to convey meaning.

---

# 16. Reviewer interface

The Reviewer interface should be simpler than the Admin interface.

## 16.1 Reviewer dashboard

Show only:

* assigned pages;
* assigned records;
* due or priority information if introduced;
* progress;
* status;
* last saved time.

## 16.2 Reviewer record workspace

Show:

```text
┌───────────────────────────────────────────────────────────────┐
│ Register | Page | Record 3 of 7 | Assignment status          │
├───────────────────────────────────┬───────────────────────────┤
│ Page-specific header image        │ AI-prefilled fields       │
├───────────────────────────────────┤                           │
│ Selected marriage-entry image     │ Party 1                  │
│                                   │ Party 2                  │
│ Zoom / pan / contrast             │ Parents                  │
│                                   │ Witnesses                │
│                                   │ Notes                    │
│                                   │                           │
│                                   │ Save Draft               │
│                                   │ Submit to Admin          │
└───────────────────────────────────┴───────────────────────────┘
```

## 16.3 Required Reviewer context

Never show a marriage-record crop without its page-specific source header.

The Reviewer must always see:

* complete relevant multiline header;
* selected marriage entry;
* AI-prefilled fields.

## 16.4 Field-source highlighting

Where source-column mapping exists:

* clicking an editable field highlights the corresponding source column;
* highlight the selected marriage-record row;
* preserve readable contrast;
* allow the Reviewer to turn highlighting off.

## 16.5 Reviewer actions

For every field, support:

* accept prefilled value;
* edit value;
* mark uncertain;
* provide alternative suggestion;
* comment.

Provide:

* autosave;
* Save Draft;
* Submit to Admin;
* Previous Record;
* Next Record.

Do not show model or AI-processing controls.

---

# 17. Export requirements

## 17.1 Formats

Primary export:

* `.xlsx`

Additional export:

* `.csv`

## 17.2 Row definition

One marriage record becomes one export row.

Party 1 and Party 2 values must be in separate columns.

## 17.3 Exported values

The default final export must contain only:

* latest Admin-approved Final Approved Values;
* record identification;
* appropriate approval metadata;
* a lightweight source reference.

Do not export:

* embedded images;
* full AI response;
* Reviewer draft text;
* previous versions;
* crop binary data;
* unnecessary Tamil text;
* image coordinates by default.

## 17.4 Source link

Include a column named:

> Source Record

This should be a lightweight hyperlink to the application, not an embedded image and preferably not a direct Google Drive link.

The link should:

* require authentication;
* enforce current permissions;
* open the appropriate page;
* highlight the relevant marriage record;
* display the page-specific header and record image.

Example conceptual route:

```text
/app/projects/{projectId}/pages/{pageId}/records/{recordId}
```

## 17.5 Export filters

Allow Admin to export:

* all approved records;
* approved records within a register;
* approved records within a volume;
* selected approved pages;
* selected approved records.

Optionally allow a clearly labelled administrative export containing incomplete records, but do not mix it with the standard final export.

## 17.6 Reopened records

Exclude Reopened records from the default approved export until reapproved.

## 17.7 Excel usability

The generated workbook should include:

* clear column headings;
* frozen top row;
* autofilter;
* sensible column widths;
* text wrapping where helpful;
* date cells where valid;
* plain-text preservation where dates are incomplete or uncertain;
* Unicode support;
* hyperlink formatting for Source Record.

Do not include images in Excel.

---

# 18. Audit and security

## 18.1 Audit events

Record important actions:

* login;
* upload;
* page-layout change;
* preview generation;
* AI processing started;
* AI processing completed;
* processing failure;
* active run selected;
* Admin edit;
* assignment;
* reassignment;
* Reviewer draft saved;
* Reviewer submission;
* Admin requested changes;
* Admin approval;
* approved record reopened;
* export created;
* account revoked;
* provider configuration changed.

## 18.2 Audit integrity

Users must not be able to edit or delete audit events through the normal application.

## 18.3 Sensitive logging

Never log:

* API keys;
* access tokens;
* refresh tokens;
* signed URLs in full;
* image binary content;
* raw credentials.

Use request IDs and redacted metadata.

## 18.4 Input security

Validate:

* uploads;
* filenames;
* MIME type;
* image dimensions;
* JSON responses;
* route parameters;
* database identifiers;
* role permissions;
* assignment permissions.

Protect against:

* unauthorised record access;
* insecure direct object references;
* cross-site scripting;
* request forgery where relevant;
* malicious uploads;
* accidental duplicate processing;
* formula injection in CSV and Excel.

When exporting text that begins with spreadsheet formula characters such as `=`, `+`, `-` or `@`, escape it safely unless it is deliberately generated as a hyperlink formula by trusted server code.

## 18.5 Deletion policy

Neither Admins nor Reviewers may delete authoritative original documents through the application.

If a correction must be undone:

* preserve the earlier version;
* create another version;
* do not hard-delete history.

Implement soft-deactivation where necessary.

---

# 19. Database design

Create a proposed entity relationship diagram before writing migrations.

Likely entities include:

* users;
* user_roles;
* projects;
* collections;
* registers;
* volumes;
* pages;
* page_layouts;
* page_headers;
* source_columns;
* record_regions;
* record_templates;
* field_definitions;
* marriage_records;
* record_field_values;
* processing_runs;
* processing_run_records;
* provider_configurations;
* model_configurations;
* correction_examples;
* reviewer_assignments;
* review_submissions;
* approval_actions;
* record_versions;
* field_audit_events;
* preview_objects;
* export_jobs;
* application_audit_events;
* background_jobs.

Use foreign keys and appropriate unique constraints.

Examples of important constraints:

* one active header layout per page;
* unique record order within a page;
* one active Reviewer assignment per record;
* one selected working processing run per page;
* immutable processing-run provider metadata;
* no approved record without an approving Admin;
* no Reviewer assignment to an inactive user.

Do not store large image binary content in PostgreSQL.

Store object identifiers and metadata.

---

# 20. Error handling

Handle the following explicitly:

* Google Drive upload failed;
* original file cannot be retrieved;
* Cloud Storage preview upload failed;
* preview generation failed;
* unsupported image;
* image too large;
* invalid page dimensions;
* AI provider unavailable;
* provider timeout;
* invalid API credential;
* model no longer available;
* invalid structured AI response;
* AI record count differs from expected count;
* duplicate processing request;
* background job failure;
* Reviewer loses assignment while editing;
* stale record version;
* export generation failure;
* signed-URL failure;
* database failure.

User-facing errors must be understandable and must not expose stack traces or credentials.

Paid AI calls must use idempotency protection so a browser retry does not accidentally repeat the request.

Do not automatically retry a paid AI request unless:

* it is the same selected provider and model;
* retry behaviour is clearly defined;
* the Admin can see that a retry occurred;
* duplicate billing risk is controlled.

Never automatically switch providers.

---

# 21. Testing requirements

## 21.1 Unit tests

Include tests for:

* role permission checks;
* page-coordinate validation;
* AI-response schema validation;
* status transitions;
* assignment rules;
* version creation;
* approved-example eligibility;
* export field selection;
* formula-injection escaping;
* preview object-path generation.

## 21.2 Integration tests

Include tests for:

* Admin uploads page;
* Admin saves layout;
* previews are generated;
* Admin starts mock processing;
* structured records are created;
* Admin assigns page;
* Reviewer edits record;
* Reviewer submits;
* Admin requests changes;
* Reviewer resubmits;
* Admin approves;
* approved record appears in Excel export;
* reopened record is excluded from approved export;
* revoked Reviewer cannot access assigned record.

## 21.3 End-to-end tests

Use browser automation for the main workflow.

At minimum:

1. Admin sign-in.
2. Create project.
3. Upload supplied sample marriage-register image.
4. Define header.
5. Define multiple records.
6. Generate previews.
7. Run mock AI processing.
8. Assign page to Reviewer.
9. Reviewer edits a field.
10. Reviewer submits.
11. Admin approves one record.
12. Export approved record.
13. Open source-record link.

## 21.4 Security tests

Test:

* Reviewer cannot call AI endpoint;
* Reviewer cannot access another assignment;
* Reviewer cannot issue signed URL for an unassigned record;
* Reviewer cannot export;
* revoked account loses access;
* API key never appears in browser response;
* direct object IDs do not bypass authorisation.

---

# 22. Initial development milestones

Do not connect live AI providers immediately.

## Milestone 0: Architecture and repository preparation

Deliver:

* assumptions;
* architecture diagram;
* entity relationship diagram;
* role-permission matrix;
* workflow state diagram;
* architecture decision record for database choice;
* initial repository structure;
* environment-variable template;
* local-development instructions;
* Dockerfile;
* test strategy.

Do not include real secrets.

## Milestone 1: Static UI prototype

Build with mock data:

* Admin dashboard;
* page preparation screen;
* editable header and record boundaries;
* page-specific header preview;
* record preview;
* Admin record workspace;
* Reviewer record workspace;
* AI-prefilled sample fields;
* assignment screens;
* version-history display;
* status controls.

Use the supplied sample marriage-register image.

At this stage, no real AI call is required.

## Milestone 2: Database and authentication

Implement:

* invitation-only users;
* Admin and Reviewer roles;
* project hierarchy;
* page metadata;
* record regions;
* assignments;
* record values;
* statuses;
* version history;
* audit events;
* server-side authorisation.

## Milestone 3: Google Drive and Cloud Storage

Implement:

* original upload to Google Drive;
* Drive file metadata storage;
* private Cloud Storage preview bucket;
* preview generation;
* page-specific header crop;
* record crops;
* preview invalidation;
* signed access;
* preloading.

Use test credentials and document setup.

## Milestone 4: Mock processing pipeline

Implement:

* processing job creation;
* single-model guardrail at API level;
* mock provider adapter;
* structured response validation;
* processing-run history;
* selected working run;
* mismatch warnings;
* prefilled record fields.

## Milestone 5: Review and approval workflow

Implement:

* page and individual-record assignment;
* Reviewer draft;
* submission;
* locking;
* Request Changes;
* resubmission;
* Admin Final Approved Value;
* individual approval;
* reopening;
* immutable snapshots.

## Milestone 6: Excel and CSV export

Implement:

* approved-only `.xlsx`;
* optional `.csv`;
* one record per row;
* separate Party 1 and Party 2 columns;
* Source Record hyperlink;
* export filters;
* export audit;
* formula-injection protection.

## Milestone 7: First live AI provider

Only after earlier milestones are reviewed:

* implement one provider adapter;
* store credential in Secret Manager;
* test on sample pages;
* validate JSON;
* record usage;
* confirm one-page/one-model call guardrail;
* prevent Reviewer access.

Do not add the second provider until the first integration is stable.

## Milestone 8: Additional providers

Add providers one at a time through the adapter interface.

Do not automatically compare them.

The Admin may deliberately create separate processing runs for testing.

## Milestone 9: Correction-assisted transcription

Implement:

* approved-example library;
* eligibility controls;
* same-register retrieval;
* suggested-example display;
* Admin removal or disable controls;
* prompt inclusion;
* processing-run record of examples used.

---

# 23. Acceptance criteria for the first working release

The first working release is acceptable only when all of the following are true:

1. An Admin can upload a complete page.
2. The original is stored in Google Drive.
3. The Admin can define a page-specific header crop.
4. The Admin can define multiple marriage-record regions.
5. Header and record previews are stored privately in Cloud Storage.
6. The header displayed with a record always comes from the same page.
7. Header and record columns remain aligned.
8. One complete page is processed in one AI action.
9. Only an Admin can initiate AI processing.
10. One processing action calls exactly one model.
11. A different model requires a new deliberate Admin action.
12. Processing runs are preserved separately.
13. AI output prefills standard marriage fields.
14. A complete page can be assigned to one Reviewer.
15. Individual marriage records can be assigned separately.
16. Reviewer sees the page-specific header, selected record and prefilled fields.
17. Reviewer cannot see or choose an AI model.
18. Reviewer can save corrections and suggestions.
19. Reviewer submission is preserved as a version.
20. Requesting changes does not delete Reviewer work.
21. Admin approves each marriage record individually.
22. Approved records become locked.
23. Reopening creates a new version.
24. Previous approved versions remain visible.
25. Only Final Approved Values are included in the normal export.
26. One marriage record becomes one Excel row.
27. Party 1 and Party 2 use separate columns.
28. Images are not embedded in Excel.
29. Source Record opens the corresponding authenticated application view.
30. No original image or preview depends on Cloud Run local storage.
31. Revoking a Reviewer does not remove their earlier work.
32. No user can delete original documents through the application.
33. API keys are server-side and stored in Secret Manager.
34. Reviewer authorisation is enforced on the backend.
35. Audit records exist for all important workflow events.

---

# 24. Instructions for Codex’s first response

Do not immediately generate the whole application.

First respond with:

1. your understanding of the system;
2. the confirmed business rules;
3. a proposed architecture diagram;
4. the proposed technology choices;
5. database recommendation;
6. entity relationship diagram;
7. role-permission matrix;
8. page and record workflow;
9. proposed repository structure;
10. milestone plan;
11. risks and mitigations;
12. questions that genuinely block implementation.

Do not ask again about requirements already confirmed in this specification.

After presenting the plan, begin only **Milestone 0 and Milestone 1** unless explicitly instructed to continue further.

---

# 25. Non-negotiable guardrails

These requirements must not be weakened or reinterpreted:

* One complete uploaded page is the AI processing unit.
* One processing action uses one selected model.
* Only Admins select and call AI models.
* Reviewers receive preprocessed text only.
* Reviewers correct and suggest; they do not approve.
* Admin approves each marriage record individually.
* One marriage record contains both parties.
* One marriage record becomes one Excel row.
* Party 1 and Party 2 have separate fields and columns.
* Every Reviewer record view includes the page-specific header image.
* The header and selected record are image crops from the same page.
* Header and record previews must remain horizontally aligned.
* Original page images are authoritative and stored in Google Drive.
* Cloud Storage stores private, regenerable review previews.
* Cloud Run local storage is not permanent storage.
* Original documents cannot be deleted through the application.
* Reviewer corrections and rejected submissions must never be lost.
* Version history is mandatory.
* Only Admin-approved corrections may assist future AI processing.
* The application must remain modular across AI providers.
* No automatic multi-model comparison.
* No automatic judge model.
* No automatic provider switching.
* No Reviewer export.
* No unrestricted Drive or Cloud Storage links.
* Final standard export contains Final Approved Values only.
* The application must be laptop-first and easy for non-technical volunteers.

This instruction is intended to be the project’s initial source of truth. Codex should create a project specification file such as `docs/product-specification.md` from it and refer to that file before implementing later milestones.

[1]: https://docs.cloud.google.com/run/docs/overview/what-is-cloud-run?utm_source=chatgpt.com "What is Cloud Run"
[2]: https://docs.cloud.google.com/secret-manager/docs/overview?utm_source=chatgpt.com "Secret Manager overview"
[3]: https://developers.google.com/workspace/drive/api/guides/about-sdk?utm_source=chatgpt.com "Google Drive API overview"
[4]: https://docs.cloud.google.com/storage/docs/access-control/signed-urls?utm_source=chatgpt.com "Signed URLs | Cloud Storage"

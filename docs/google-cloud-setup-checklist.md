# Google Cloud Setup Checklist

Keep this MVP lean until real production traffic exists.

## 1. Budget

- Create a project-scoped budget alert first.
- Recommended initial monthly budget: INR 5,000.
- Alerts: 25%, 50%, 75%, 90%, 100%.

## 2. Cloud SQL

Recommended MVP settings:

- PostgreSQL 15 or 16.
- Enterprise edition, not Enterprise Plus.
- Single zone.
- Small/shared-core instance such as `db-g1-small`.
- 10 GB SSD.
- High availability off.
- Data cache off.
- Backups on once real data starts.

After the instance exists:

- Database: `church_registers`
- User: `church_register_app`
- Save the generated password securely.
- Copy the instance connection name, for example:
  `project-id:asia-south1:church-register-db`

## 3. Secret Manager

Create a secret named:

```text
database-url
```

Secret value format for Cloud Run with Cloud SQL connector:

```text
postgresql://church_register_app:YOUR_PASSWORD@/church_registers?host=/cloudsql/PROJECT_ID:asia-south1:INSTANCE_ID
```

Do not paste the password into chat.

## 4. Cloud Run

Use lean settings:

- Minimum instances: `0`
- Maximum instances: `2` to start
- CPU: `1`
- Memory: `1Gi`
- Cloud SQL connection: attach the SQL instance.
- Secret env var:
  - `DATABASE_URL` from Secret Manager secret `database-url:latest`

## 5. Migration

After database access is ready, apply:

```bash
npm run db:migrate
```

Then check:

```bash
npm run db:check
```

## 6. Information To Share With Codex

Safe to share:

- Google Cloud project ID.
- Region.
- Cloud SQL instance connection name.
- Database name.
- Database username.

Do not share:

- Database password.
- OAuth client secret.
- API keys.

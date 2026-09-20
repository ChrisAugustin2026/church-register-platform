#!/usr/bin/env bash
set -euo pipefail

PROJECT_ID="${PROJECT_ID:-church-register-mvp-budget}"
REGION="${REGION:-asia-south1}"
SERVICE_NAME="${SERVICE_NAME:-church-register-platform}"
SERVICE_URL="${SERVICE_URL:-https://church-register-platform-220122764758.asia-south1.run.app}"
CLOUD_SQL_CONNECTION_NAME="${CLOUD_SQL_CONNECTION_NAME:-church-register-mvp-budget:asia-south1:churchregister2026}"
GOOGLE_CLIENT_ID="${GOOGLE_CLIENT_ID:-220122764758-27jgnb6t8oom07t2k1tem5saohvbit2b.apps.googleusercontent.com}"
ADMIN_EMAILS="${ADMIN_EMAILS:-crystalsameelan@gmail.com,jaugustinthangaraj@gmail.com}"
REVIEWER_EMAILS="${REVIEWER_EMAILS:-crystalsameelan.uk@gmail.com}"
DRIVE_INTAKE_FOLDER_ID="${DRIVE_INTAKE_FOLDER_ID:-1BoCO1-I2d8ZBJTK76sWoIsCXev1XKP3M}"
CLOUD_RUN_SERVICE_ACCOUNT="${CLOUD_RUN_SERVICE_ACCOUNT:-220122764758-compute@developer.gserviceaccount.com}"
PREVIEW_BUCKET_NAME="${PREVIEW_BUCKET_NAME:-church-register-page-previews-220122764758}"
GEMINI_MODEL="${GEMINI_MODEL:-gemini-3.6-flash}"
OPENAI_MODEL="${OPENAI_MODEL:-gpt-4.1}"
ANTHROPIC_MODEL="${ANTHROPIC_MODEL:-claude-sonnet-4-6}"

gcloud config set project "${PROJECT_ID}"
gcloud services enable drive.googleapis.com
gcloud services enable storage.googleapis.com
gcloud services enable aiplatform.googleapis.com

SECRET_ENV="DATABASE_URL=database-url:latest,AUTH_SECRET=auth-secret:latest,GOOGLE_CLIENT_SECRET=google-client-secret:latest,GEMINI_API_KEY=gemini-api-key:latest"

if gcloud secrets describe openai-api-key >/dev/null 2>&1; then
  SECRET_ENV="${SECRET_ENV},OPENAI_API_KEY=openai-api-key:latest"
fi

if gcloud secrets describe anthropic-api-key >/dev/null 2>&1; then
  SECRET_ENV="${SECRET_ENV},ANTHROPIC_API_KEY=anthropic-api-key:latest"
fi

gcloud run deploy "${SERVICE_NAME}" \
  --source . \
  --region "${REGION}" \
  --platform managed \
  --allow-unauthenticated \
  --port 3000 \
  --memory 1Gi \
  --cpu 1 \
  --min-instances 0 \
  --max-instances 2 \
  --add-cloudsql-instances "${CLOUD_SQL_CONNECTION_NAME}" \
  --set-env-vars "^|^NODE_ENV=production|AUTH_PROVIDER=google|AUTH_URL=${SERVICE_URL}|NEXTAUTH_URL=${SERVICE_URL}|GOOGLE_CLOUD_PROJECT=${PROJECT_ID}|GOOGLE_CLOUD_REGION=${REGION}|CLOUD_SQL_CONNECTION_NAME=${CLOUD_SQL_CONNECTION_NAME}|DATABASE_SSL=false|GOOGLE_CLIENT_ID=${GOOGLE_CLIENT_ID}|ADMIN_EMAILS=${ADMIN_EMAILS}|REVIEWER_EMAILS=${REVIEWER_EMAILS}|DRIVE_INTAKE_FOLDER_ID=${DRIVE_INTAKE_FOLDER_ID}|CLOUD_RUN_SERVICE_ACCOUNT=${CLOUD_RUN_SERVICE_ACCOUNT}|PREVIEW_BUCKET_NAME=${PREVIEW_BUCKET_NAME}|GEMINI_MODEL=${GEMINI_MODEL}|OPENAI_MODEL=${OPENAI_MODEL}|ANTHROPIC_MODEL=${ANTHROPIC_MODEL}" \
  --set-secrets "${SECRET_ENV}"

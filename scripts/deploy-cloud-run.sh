#!/usr/bin/env bash
set -euo pipefail

SERVICE_NAME="${SERVICE_NAME:-church-register-platform}"
REGION="${GOOGLE_CLOUD_REGION:-asia-south1}"
PROJECT_ID="${GOOGLE_CLOUD_PROJECT:?GOOGLE_CLOUD_PROJECT is required}"
CLOUD_SQL_CONNECTION_NAME="${CLOUD_SQL_CONNECTION_NAME:?CLOUD_SQL_CONNECTION_NAME is required}"
DATABASE_URL_SECRET="${DATABASE_URL_SECRET:-DATABASE_URL:database-url:latest}"
IMAGE="gcr.io/${PROJECT_ID}/${SERVICE_NAME}:latest"

gcloud config set project "${PROJECT_ID}"
gcloud builds submit --tag "${IMAGE}"
gcloud run deploy "${SERVICE_NAME}" \
  --image "${IMAGE}" \
  --region "${REGION}" \
  --platform managed \
  --allow-unauthenticated \
  --port 3000 \
  --memory 1Gi \
  --cpu 1 \
  --max-instances 5 \
  --add-cloudsql-instances "${CLOUD_SQL_CONNECTION_NAME}" \
  --set-env-vars "NODE_ENV=production,GOOGLE_CLOUD_PROJECT=${PROJECT_ID},GOOGLE_CLOUD_REGION=${REGION},CLOUD_SQL_CONNECTION_NAME=${CLOUD_SQL_CONNECTION_NAME},DATABASE_SSL=false" \
  --set-secrets "${DATABASE_URL_SECRET}"

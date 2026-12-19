#!/usr/bin/env bash
# Deploy the static frontend to a plain S3 bucket (S3 static hosting, no CloudFront).
#
#   S3_BUCKET=asyncubg API_BASE=https://async-backend.onrender.com bash deploy/deploy-s3.sh
#
# Needs the AWS CLI with credentials that may write to the bucket (env AWS_ACCESS_KEY_ID /
# AWS_SECRET_ACCESS_KEY / AWS_REGION, or an AWS profile). API_BASE is the public HTTPS URL
# of the Node backend; it is written into /app-config.js so the S3-hosted app knows where
# /api, /stream and /firefox-vm live. Leave API_BASE empty only if you do not need the API.
#
# What ends up in the bucket:
#   /index.html, /app-dist/**              the React app (built with base /app-dist/)
#   /app-config.js                          window.__ASYNC_CONFIG__ = { apiBase }
#   /static /js /css /fonts /icons /widgetbot /games   legacy static pages' files
#
# The Firefox-in-WASM VM (/firefox-vm/) is NOT on S3: it needs COOP/COEP headers and a
# Wisp WebSocket, so the Node backend serves it.
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"

BUCKET="${S3_BUCKET:-asyncubg}"
REGION="${AWS_REGION:-${AWS_DEFAULT_REGION:-us-east-1}}"
API_BASE="${API_BASE:-}"
API_BASE="${API_BASE%/}"

if [ "${REBUILD:-1}" = "1" ]; then
  if [ ! -d client/node_modules ]; then npm --prefix client ci --no-audit --no-fund; fi
  npm --prefix client run build
fi
if [ ! -f public/app-dist/index.html ]; then
  echo "public/app-dist/index.html is missing - build the client first (npm --prefix client run build)." >&2
  exit 1
fi

TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT
printf 'window.__ASYNC_CONFIG__ = {"apiBase":"%s"};\n' "$API_BASE" > "$TMP/app-config.js"
echo "==> app-config.js -> apiBase = '${API_BASE}'"

# ---------- bucket must exist and allow public reads ----------
if ! aws s3api head-bucket --bucket "$BUCKET" 2>/dev/null; then
  echo "==> Creating bucket s3://$BUCKET ($REGION)"
  if [ "$REGION" = "us-east-1" ]; then
    aws s3api create-bucket --bucket "$BUCKET" --region us-east-1 >/dev/null
  else
    aws s3api create-bucket --bucket "$BUCKET" --region "$REGION" \
      --create-bucket-configuration LocationConstraint="$REGION" >/dev/null
  fi
fi
if ! aws s3api put-public-access-block --bucket "$BUCKET" \
  --public-access-block-configuration BlockPublicAcls=false,IgnorePublicAcls=false,BlockPublicPolicy=false,RestrictPublicBuckets=false; then
  echo "ERROR: could not change the bucket's Block Public Access settings." >&2
  echo "  - The IAM user needs s3:PutBucketPublicAccessBlock (see deploy/github-actions-s3-policy.json)." >&2
  echo "  - If your AWS account blocks public access account-wide, open S3 console -> Block Public Access settings for this account -> Edit and untick the options." >&2
  exit 1
fi
sed "s/__BUCKET__/$BUCKET/g" deploy/s3-public-read-policy.json > "$TMP/policy.json"
if ! aws s3api put-bucket-policy --bucket "$BUCKET" --policy "file://$TMP/policy.json" >/dev/null; then
  echo "ERROR: could not set the public-read bucket policy." >&2
  echo "  The IAM user needs s3:PutBucketPolicy, and account-level 'Block Public Access' must allow public bucket policies." >&2
  exit 1
fi
echo "==> Bucket policy: public read-only"

# ---------- React app ----------
# 1) under /app-dist/ (the asset paths inside index.html point at /app-dist/assets/...)
aws s3 sync public/app-dist "s3://$BUCKET/app-dist" --delete --only-show-errors
# 2) at the bucket root so https://<bucket>.s3.amazonaws.com/index.html opens the app.
#    Keep every other root folder and app-config.js untouched.
aws s3 sync public/app-dist "s3://$BUCKET" --delete --only-show-errors \
  --exclude "app-config.js" --exclude "app-dist/*" \
  --exclude "static/*" --exclude "js/*" --exclude "css/*" --exclude "fonts/*" \
  --exclude "icons/*" --exclude "widgetbot/*" --exclude "games/*" --exclude "deploy/*"

# ---------- runtime config + legacy static pages ----------
aws s3 cp "$TMP/app-config.js" "s3://$BUCKET/app-config.js" \
  --content-type "application/javascript; charset=utf-8" --cache-control "no-store" --only-show-errors
for d in static js css fonts icons widgetbot games; do
  if [ -d "public/$d" ]; then
    aws s3 sync "public/$d" "s3://$BUCKET/$d" --delete --only-show-errors
  fi
done
for f in favicon.png logo-a.png manifest.webmanifest sw-app.js; do
  if [ -f "public/$f" ]; then
    aws s3 cp "public/$f" "s3://$BUCKET/$f" --only-show-errors
  fi
done

echo
echo "==> Deployed. Open:  https://$BUCKET.s3.amazonaws.com/index.html"
if [ -n "$API_BASE" ]; then
  echo "    API calls go to:  $API_BASE  (make sure the backend is running and PUBLIC_API_BASE is not hiding it)"
fi

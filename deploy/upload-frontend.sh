#!/usr/bin/env bash
# Upload the static frontend (parts of public/) to the S3 bucket CloudFront serves from.
# Run from the project root on any machine with the AWS CLI (AWS CloudShell is fine):
#   bash deploy/upload-frontend.sh            # bucket = BucketName output of the async-site stack
#   bash deploy/upload-frontend.sh my-bucket  # or pass the bucket name
# Set REBUILD=1 to rebuild the React client first (needs Node + client dependencies).
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"

STACK="${STACK_NAME:-async-site}"
BUCKET="${1:-${BUCKET:-}}"
if [ -z "$BUCKET" ]; then
  BUCKET="$(aws cloudformation describe-stacks --stack-name "$STACK" \
    --query "Stacks[0].Outputs[?OutputKey=='BucketName'].OutputValue | [0]" \
    --output text 2>/dev/null || true)"
fi
if [ -z "$BUCKET" ] || [ "$BUCKET" = "None" ]; then
  echo "No bucket found. Deploy deploy/aws-cloudfront.yaml first, or pass the bucket name."
  echo "  bash deploy/upload-frontend.sh <bucket-name>"
  exit 1
fi

if [ "${REBUILD:-0}" = "1" ] || [ ! -f public/app-dist/index.html ]; then
  echo "==> Building the React client"
  if [ ! -d client/node_modules ]; then npm --prefix client ci; fi
  npm --prefix client run build
fi

# Only the folders CloudFront routes to S3 (see deploy/aws-cloudfront.yaml).
# /assets/* and /games/* stay on the Node server because they can proxy missing files.
DIRS="app-dist static js css fonts icons widgetbot"

echo "==> Uploading static frontend to s3://$BUCKET"
for d in $DIRS; do
  if [ -d "public/$d" ]; then
    aws s3 sync "public/$d" "s3://$BUCKET/$d" --delete --only-show-errors
    echo "    public/$d/ -> s3://$BUCKET/$d/"
  else
    echo "    (skip public/$d/ - not present)"
  fi
done

echo "==> Done. CloudFront serves the frontend at https://<distribution-domain>/app"

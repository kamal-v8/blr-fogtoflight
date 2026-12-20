#!/usr/bin/env bash
set -euo pipefail

# One-command AWS CloudFormation deploy for BLR FogToFlight.
# Usage:
#   AWS_REGION=ap-south-1 ./infra/deploy.sh

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT_DIR="$(cd "${SCRIPT_DIR}/.." && pwd)"
STACK_NAME="${STACK_NAME:-blr-fogtoflight}"
REGION="${AWS_REGION:-ap-south-1}"

echo "==> Checking AWS identity (region: ${REGION})..."
ACCOUNT_ID="$(aws sts get-caller-identity --query Account --output text)"
echo "    Account: ${ACCOUNT_ID}"

ARTIFACTS_BUCKET="${ARTIFACTS_BUCKET:-${STACK_NAME}-artifacts-${ACCOUNT_ID}-${REGION}}"
FRONTEND_BUCKET="${FRONTEND_BUCKET:-${STACK_NAME}-web-${ACCOUNT_ID}-${REGION}}"
BUILD_DIR="${SCRIPT_DIR}/build"
LAMBDA_ZIP="${BUILD_DIR}/lambda.zip"
CODE_KEY="releases/lambda-$(date +%Y%m%d%H%M%S).zip"

mkdir -p "${BUILD_DIR}"

echo "==> Ensuring artifacts bucket s3://${ARTIFACTS_BUCKET}..."
if ! aws s3api head-bucket --bucket "${ARTIFACTS_BUCKET}" --region "${REGION}" 2>/dev/null; then
  if [ "${REGION}" = "us-east-1" ]; then
    aws s3api create-bucket --bucket "${ARTIFACTS_BUCKET}" --region "${REGION}" >/dev/null
  else
    aws s3api create-bucket \
      --bucket "${ARTIFACTS_BUCKET}" \
      --region "${REGION}" \
      --create-bucket-configuration "LocationConstraint=${REGION}" >/dev/null
  fi
fi

echo "==> Packaging backend Lambdas..."
rm -f "${LAMBDA_ZIP}"
(cd "${ROOT_DIR}/backend" && zip -r "${LAMBDA_ZIP}" shared.py ingest_lambda.py api_lambda.py >/dev/null)
aws s3 cp "${LAMBDA_ZIP}" "s3://${ARTIFACTS_BUCKET}/${CODE_KEY}" --region "${REGION}" >/dev/null

echo "==> Deploying CloudFormation stack ${STACK_NAME}..."
aws cloudformation deploy \
  --template-file "${SCRIPT_DIR}/template.yaml" \
  --stack-name "${STACK_NAME}" \
  --region "${REGION}" \
  --capabilities CAPABILITY_NAMED_IAM \
  --parameter-overrides \
    "ArtifactsBucket=${ARTIFACTS_BUCKET}" \
    "LambdaCodeKey=${CODE_KEY}" \
    "FrontendBucketName=${FRONTEND_BUCKET}"

API_URL="$(aws cloudformation describe-stacks --stack-name "${STACK_NAME}" --region "${REGION}" --query "Stacks[0].Outputs[?OutputKey=='ApiBaseUrl'].OutputValue" --output text)"
WEB_URL="$(aws cloudformation describe-stacks --stack-name "${STACK_NAME}" --region "${REGION}" --query "Stacks[0].Outputs[?OutputKey=='FrontendWebsiteUrl'].OutputValue" --output text)"
INGEST_FN="$(aws cloudformation describe-stacks --stack-name "${STACK_NAME}" --region "${REGION}" --query "Stacks[0].Outputs[?OutputKey=='IngestFunctionName'].OutputValue" --output text)"

echo "==> Triggering initial Open-Meteo ingest into DynamoDB..."
aws lambda invoke --function-name "${INGEST_FN}" --region "${REGION}" "${BUILD_DIR}/ingest-out.json" >/dev/null
cat "${BUILD_DIR}/ingest-out.json"
echo ""

echo "==> Building frontend with VITE_API_BASE=${API_URL}..."
(cd "${ROOT_DIR}/app" && VITE_API_BASE="${API_URL}" npm run build)

echo "==> Uploading frontend build to s3://${FRONTEND_BUCKET}..."
aws s3 sync "${ROOT_DIR}/app/dist/" "s3://${FRONTEND_BUCKET}/" --delete --region "${REGION}" >/dev/null

echo ""
echo "================================================================"
echo "  BLR FogToFlight deployed!"
echo "  Live App: ${WEB_URL}"
echo "  API URL : ${API_URL}"
echo "  Health  : ${API_URL}/health"
echo "================================================================"

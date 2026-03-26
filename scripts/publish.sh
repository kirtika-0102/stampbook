#!/usr/bin/env bash
set -e
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
gh repo create stampbook --public \
  --description "StampBook — On-chain location check-ins via geohash. Permanent proof of presence on Stellar." \
  --source "${ROOT}" --remote origin --push
ENV="${ROOT}/frontend/.env"
CONTRACT_ID=$(grep VITE_CONTRACT_ID "$ENV" | cut -d= -f2 | tr -d '[:space:]')
ADMIN=$(grep VITE_ADMIN_ADDRESS "$ENV" | cut -d= -f2 | tr -d '[:space:]')
USER=$(gh api user -q .login)
gh secret set VITE_CONTRACT_ID   --body "$CONTRACT_ID" --repo "$USER/stampbook"
gh secret set VITE_ADMIN_ADDRESS --body "$ADMIN"        --repo "$USER/stampbook"
cd "${ROOT}/frontend" && vercel --prod --yes
echo "✓ StampBook published!"

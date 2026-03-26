#!/usr/bin/env bash
set -e
GREEN='\033[0;32m'; YELLOW='\033[1;33m'; CYAN='\033[0;36m'; NC='\033[0m'

echo -e "${CYAN}STAMPBOOK — DEPLOY${NC}"

NETWORK="${STELLAR_NETWORK:-testnet}"
NETWORK_PASSPHRASE="${STELLAR_NETWORK_PASSPHRASE:-Test SDF Network ; September 2015}"
RPC_URL="${STELLAR_RPC_URL:-https://soroban-testnet.stellar.org}"
# Testnet can be congested; higher inclusion fee helps avoid timeouts.
INCLUSION_FEE="${STELLAR_INCLUSION_FEE:-10000}"
QUIET_ARGS=(--quiet)

run_with_retry() {
  local max_attempts="${1:?max_attempts required}"; shift
  local attempt=1
  local backoff_s=2

  while true; do
    set +e
    local out
    out="$("$@" 2>&1)"
    local code=$?
    set -e

    if [[ $code -eq 0 ]]; then
      printf '%s' "$out"
      return 0
    fi

    if echo "$out" | grep -qiE "submission timeout|timed out|timeout|502|503|504|gateway|temporarily unavailable|connection.*(reset|refused)|dns|TLS|handshake"; then
      if [[ $attempt -lt $max_attempts ]]; then
        echo -e "${YELLOW}⚠️  Transient network/RPC error (attempt ${attempt}/${max_attempts}). Retrying in ${backoff_s}s…${NC}" >&2
        sleep "$backoff_s"
        attempt=$((attempt + 1))
        backoff_s=$((backoff_s * 2))
        continue
      fi
    fi

    echo "$out" >&2
    return "$code"
  done
}

stellar keys generate --global admin   --network "$NETWORK" 2>/dev/null || true
stellar keys generate --global traveler --network "$NETWORK" 2>/dev/null || true
stellar keys fund admin    --network "$NETWORK"
stellar keys fund traveler --network "$NETWORK"
ADMIN=$(stellar keys address admin)
TRAVELER=$(stellar keys address traveler)
echo -e "${GREEN}✓ Admin   : ${ADMIN}${NC}"
echo -e "${GREEN}✓ Traveler: ${TRAVELER}${NC}"

cd contract
cargo build --target wasm32-unknown-unknown --release
WASM="target/wasm32-unknown-unknown/release/stampbook.wasm"
cd ..

WASM_HASH=$(run_with_retry 6 stellar "${QUIET_ARGS[@]}" contract upload \
  --network "$NETWORK" --rpc-url "$RPC_URL" --network-passphrase "$NETWORK_PASSPHRASE" \
  --inclusion-fee "$INCLUSION_FEE" --source admin --wasm contract/${WASM})
WASM_HASH="$(echo "$WASM_HASH" | tr -d '[:space:]')"
CONTRACT_ID=$(run_with_retry 6 stellar "${QUIET_ARGS[@]}" contract deploy \
  --network "$NETWORK" --rpc-url "$RPC_URL" --network-passphrase "$NETWORK_PASSPHRASE" \
  --inclusion-fee "$INCLUSION_FEE" --source admin --wasm-hash "${WASM_HASH}")
CONTRACT_ID="$(echo "$CONTRACT_ID" | tr -d '[:space:]')"
echo -e "${GREEN}✓ CONTRACT_ID: ${CONTRACT_ID}${NC}"

# Initialize
run_with_retry 6 stellar "${QUIET_ARGS[@]}" contract invoke \
  --network "$NETWORK" --rpc-url "$RPC_URL" --network-passphrase "$NETWORK_PASSPHRASE" \
  --inclusion-fee "$INCLUSION_FEE" --source admin --id ${CONTRACT_ID} \
  -- initialize --admin ${ADMIN} 2>&1 || true

# Register landmark places
run_with_retry 6 stellar "${QUIET_ARGS[@]}" contract invoke \
  --network "$NETWORK" --rpc-url "$RPC_URL" --network-passphrase "$NETWORK_PASSPHRASE" \
  --inclusion-fee "$INCLUSION_FEE" --source admin --id ${CONTRACT_ID} \
  -- register_place --admin ${ADMIN} \
  --geohash '"u4pruyd"' --name '"Eiffel Tower, Paris"' --category '"Landmark"' 2>&1 || true

run_with_retry 6 stellar "${QUIET_ARGS[@]}" contract invoke \
  --network "$NETWORK" --rpc-url "$RPC_URL" --network-passphrase "$NETWORK_PASSPHRASE" \
  --inclusion-fee "$INCLUSION_FEE" --source admin --id ${CONTRACT_ID} \
  -- register_place --admin ${ADMIN} \
  --geohash '"dr5regw"' --name '"Times Square, New York"' --category '"Landmark"' 2>&1 || true

run_with_retry 6 stellar "${QUIET_ARGS[@]}" contract invoke \
  --network "$NETWORK" --rpc-url "$RPC_URL" --network-passphrase "$NETWORK_PASSPHRASE" \
  --inclusion-fee "$INCLUSION_FEE" --source admin --id ${CONTRACT_ID} \
  -- register_place --admin ${ADMIN} \
  --geohash '"w3gv9f"' --name '"Tokyo Tower, Japan"' --category '"Landmark"' 2>&1 || true

run_with_retry 6 stellar "${QUIET_ARGS[@]}" contract invoke \
  --network "$NETWORK" --rpc-url "$RPC_URL" --network-passphrase "$NETWORK_PASSPHRASE" \
  --inclusion-fee "$INCLUSION_FEE" --source admin --id ${CONTRACT_ID} \
  -- register_place --admin ${ADMIN} \
  --geohash '"gcpvj0"' --name '"Colosseum, Rome"' --category '"Landmark"' 2>&1 || true

run_with_retry 6 stellar "${QUIET_ARGS[@]}" contract invoke \
  --network "$NETWORK" --rpc-url "$RPC_URL" --network-passphrase "$NETWORK_PASSPHRASE" \
  --inclusion-fee "$INCLUSION_FEE" --source admin --id ${CONTRACT_ID} \
  -- register_place --admin ${ADMIN} \
  --geohash '"tgmmr"' --name '"Sydney Opera House"' --category '"Landmark"' 2>&1 || true

# Proof check-in from traveler
TX_RESULT=$(run_with_retry 6 stellar "${QUIET_ARGS[@]}" contract invoke \
  --network "$NETWORK" --rpc-url "$RPC_URL" --network-passphrase "$NETWORK_PASSPHRASE" \
  --inclusion-fee "$INCLUSION_FEE" --source traveler --id ${CONTRACT_ID} \
  -- check_in \
  --wallet ${TRAVELER} \
  --geohash '"u4pruyd"' \
  --note '"First stamp collected! The Eiffel Tower on Stellar."' 2>&1)

TX_HASH=$(echo "$TX_RESULT" | grep -oP '[0-9a-f]{64}' | head -1)
echo -e "${GREEN}✓ Proof TX: ${TX_HASH}${NC}"

cat > frontend/.env << EOF
VITE_CONTRACT_ID=${CONTRACT_ID}
VITE_ADMIN_ADDRESS=${ADMIN}
VITE_NETWORK_PASSPHRASE=${NETWORK_PASSPHRASE}
VITE_SOROBAN_RPC_URL=${RPC_URL}
EOF

echo ""
echo -e "${CYAN}CONTRACT : ${CONTRACT_ID}${NC}"
echo -e "${CYAN}PROOF TX : ${TX_HASH}${NC}"
echo -e "${CYAN}EXPLORER : https://stellar.expert/explorer/testnet/contract/${CONTRACT_ID}${NC}"
echo "Next: cd frontend && npm install && npm run dev"

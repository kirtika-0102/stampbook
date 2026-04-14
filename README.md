# StampBook

On-chain location check-ins using geohash strings. Collect permanent stamps in your blockchain passport. Admin registers named places. Anyone can check in to any geohash — named or custom. Each wallet can only check in once per geohash. All stamps are on-chain forever.

## Live Links

| | |
|---|---|
| **Frontend** | `https://stampbook-app.vercel.app` |
| **Contract** | `https://stellar.expert/explorer/testnet/contract/CCPE7S3UN3PBT36LUONQM76HDFXHWBV3WFBSGZKFVSNXNWXWSIGZ325X` |

## How It Works

1. Admin registers named places with a geohash (e.g. `u4pruyd` = Paris Eiffel Tower area)
2. Users connect Freighter wallet
3. Users call `check_in(geohash, note)` to collect a stamp at any location
4. Each wallet can only stamp each geohash once — enforced by `DataKey::HasCheckedIn(wallet, geohash)`
5. Named place visitor counts increment globally on each check-in

## Geohash

Geohash encodes a geographic location as a short string. Find any location's geohash at [geohash.softeng.co](https://geohash.softeng.co). Precision scales with length: 2 chars = region, 6 chars = neighbourhood, 12 chars = centimetre.

## Why This Project Matters

This project turns a familiar real-world workflow into a verifiable on-chain primitive on Stellar: transparent state transitions, user-authenticated actions, and deterministic outcomes.

## Architecture

- **Smart Contract Layer**: Soroban contract enforces business rules, authorization, and state transitions.
- **Client Layer**: React + Vite frontend handles wallet UX, transaction composition, and real-time status views.
- **Wallet/Auth Layer**: Freighter signs every state-changing action so operations are attributable and non-repudiable.
- **Infra Layer**: Stellar Testnet + Soroban RPC for execution; Vercel for frontend hosting.
## Contract Functions

```rust
initialize(admin)
register_place(admin, geohash, name, category) -> u32
check_in(wallet, geohash, note)
get_checkins(wallet) -> Vec<CheckIn>
get_place(place_id) -> Place
has_visited(wallet, geohash) -> bool
get_all_place_ids() -> Vec<u32>
place_count() -> u32
total_checkins() -> u64
```

## Stack

| Layer | Tech |
|---|---|
| Contract | Rust + Soroban SDK v22 |
| Network | Stellar Testnet |
| Frontend | React 18 + Vite |
| Wallet | Freighter API 6.0.1 |
| Stellar SDK | 14.6.1 |
| Hosting | Vercel |

## Run Locally

```bash
chmod +x scripts/deploy.sh && ./scripts/deploy.sh
cd frontend && npm install && npm run dev
```



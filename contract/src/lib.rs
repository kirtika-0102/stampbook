#![no_std]
use soroban_sdk::{
    contract, contractimpl, contracttype, symbol_short,
    Address, Env, String, Vec,
};

// Players submit a geohash string (e.g. "u4pruydqqvj") as proof of presence.
// Each unique geohash can only be stamped once per wallet.
// Admin can register named places. Anyone can check in to any geohash.

const MAX_GEOHASH:   u32 = 12;   // geohash precision
const MAX_PLACE_NAME:u32 = 60;
const MAX_NOTE:      u32 = 140;
const MAX_CHECKINS_PER_WALLET: u32 = 200;

#[contracttype]
#[derive(Clone)]
pub struct Place {
    pub id:       u32,
    pub geohash:  String,    // e.g. "u4pru" (city-level) or "u4pruydqqvj" (precise)
    pub name:     String,    // display name
    pub category: String,    // "City", "Landmark", "Restaurant", etc
    pub checker_count: u32,  // total unique wallets who checked in
    pub created_at: u32,
}

#[contracttype]
#[derive(Clone)]
pub struct CheckIn {
    pub wallet:   Address,
    pub geohash:  String,
    pub place_id: Option<u32>,   // None = custom geohash, Some = named place
    pub note:     String,
    pub ledger:   u32,
}

#[contracttype]
pub enum DataKey {
    Admin,
    Place(u32),
    PlaceCount,
    PlaceByHash(String),          // geohash → place_id
    CheckIns(Address),            // wallet → Vec<CheckIn>
    HasCheckedIn(Address, String),// wallet+geohash → bool
    TotalCheckins,
    PlaceList,                    // Vec<u32> all place IDs
}

#[contract]
pub struct StampBookContract;

#[contractimpl]
impl StampBookContract {
    pub fn initialize(env: Env, admin: Address) {
        admin.require_auth();
        assert!(!env.storage().instance().has(&DataKey::Admin), "Already initialized");
        env.storage().instance().set(&DataKey::Admin, &admin);
    }

    /// Admin registers a named place at a geohash
    pub fn register_place(
        env: Env,
        admin: Address,
        geohash: String,
        name: String,
        category: String,
    ) -> u32 {
        admin.require_auth();
        let stored_admin: Address = env.storage().instance()
            .get(&DataKey::Admin).expect("Not initialized");
        assert!(stored_admin == admin, "Not admin");
        assert!(geohash.len() >= 2 && geohash.len() <= MAX_GEOHASH, "Geohash 2-12 chars");
        assert!(name.len() > 0 && name.len() <= MAX_PLACE_NAME, "Name 1-60 chars");
        assert!(category.len() > 0 && category.len() <= MAX_PLACE_NAME, "Category required");
        assert!(
            !env.storage().persistent().has(&DataKey::PlaceByHash(geohash.clone())),
            "Place already registered at this geohash"
        );

        let count: u32 = env.storage().instance()
            .get(&DataKey::PlaceCount).unwrap_or(0u32);
        let id = count + 1;

        let place = Place {
            id,
            geohash: geohash.clone(),
            name,
            category,
            checker_count: 0,
            created_at: env.ledger().sequence(),
        };

        env.storage().persistent().set(&DataKey::Place(id), &place);
        env.storage().persistent().set(&DataKey::PlaceByHash(geohash), &id);
        env.storage().instance().set(&DataKey::PlaceCount, &id);

        let mut list: Vec<u32> = env.storage().instance()
            .get(&DataKey::PlaceList).unwrap_or(Vec::new(&env));
        list.push_back(id);
        env.storage().instance().set(&DataKey::PlaceList, &list);

        env.events().publish((symbol_short!("place"),), (id, admin));
        id
    }

    /// Check in to a geohash — can be a named place or custom location
    pub fn check_in(
        env: Env,
        wallet: Address,
        geohash: String,
        note: String,
    ) {
        wallet.require_auth();
        assert!(geohash.len() >= 2 && geohash.len() <= MAX_GEOHASH, "Geohash 2-12 chars");
        assert!(note.len() <= MAX_NOTE, "Note max 140 chars");

        // Each wallet can only check in once per geohash
        let checkin_key = DataKey::HasCheckedIn(wallet.clone(), geohash.clone());
        assert!(
            !env.storage().persistent().has(&checkin_key),
            "Already checked in at this location"
        );

        // Look up if it's a named place
        let place_id: Option<u32> = env.storage().persistent()
            .get(&DataKey::PlaceByHash(geohash.clone()));

        // If named place, increment checker count
        if let Some(pid) = place_id {
            let mut place: Place = env.storage().persistent()
                .get(&DataKey::Place(pid)).unwrap();
            place.checker_count += 1;
            env.storage().persistent().set(&DataKey::Place(pid), &place);
        }

        let checkin = CheckIn {
            wallet: wallet.clone(),
            geohash: geohash.clone(),
            place_id,
            note,
            ledger: env.ledger().sequence(),
        };

        // Append to wallet's check-in list
        let mut checkins: Vec<CheckIn> = env.storage().persistent()
            .get(&DataKey::CheckIns(wallet.clone()))
            .unwrap_or(Vec::new(&env));
        assert!(checkins.len() < MAX_CHECKINS_PER_WALLET, "Max check-ins reached");
        checkins.push_back(checkin);
        env.storage().persistent().set(&DataKey::CheckIns(wallet.clone()), &checkins);

        // Mark as visited
        env.storage().persistent().set(&checkin_key, &true);

        // Global counter
        let total: u64 = env.storage().instance()
            .get(&DataKey::TotalCheckins).unwrap_or(0u64);
        env.storage().instance().set(&DataKey::TotalCheckins, &(total + 1));

        env.events().publish(
            (symbol_short!("checkin"),),
            (wallet, geohash, place_id),
        );
    }

    // ── Reads ──────────────────────────────────────────────────────────────
    pub fn get_checkins(env: Env, wallet: Address) -> Vec<CheckIn> {
        env.storage().persistent()
            .get(&DataKey::CheckIns(wallet))
            .unwrap_or(Vec::new(&env))
    }

    pub fn get_place(env: Env, place_id: u32) -> Place {
        env.storage().persistent()
            .get(&DataKey::Place(place_id)).expect("Not found")
    }

    pub fn get_place_by_hash(env: Env, geohash: String) -> Option<u32> {
        env.storage().persistent().get(&DataKey::PlaceByHash(geohash))
    }

    pub fn has_visited(env: Env, wallet: Address, geohash: String) -> bool {
        env.storage().persistent()
            .has(&DataKey::HasCheckedIn(wallet, geohash))
    }

    pub fn get_all_place_ids(env: Env) -> Vec<u32> {
        env.storage().instance()
            .get(&DataKey::PlaceList).unwrap_or(Vec::new(&env))
    }

    pub fn place_count(env: Env) -> u32 {
        env.storage().instance().get(&DataKey::PlaceCount).unwrap_or(0)
    }

    pub fn total_checkins(env: Env) -> u64 {
        env.storage().instance().get(&DataKey::TotalCheckins).unwrap_or(0)
    }

    pub fn checkin_count(env: Env, wallet: Address) -> u32 {
        let checkins: Vec<CheckIn> = env.storage().persistent()
            .get(&DataKey::CheckIns(wallet))
            .unwrap_or(Vec::new(&env));
        checkins.len()
    }
}

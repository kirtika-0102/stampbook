import * as StellarSdk from '@stellar/stellar-sdk'
import { isConnected, requestAccess, signTransaction } from '@stellar/freighter-api'

const CONTRACT_ID   = (import.meta.env.VITE_CONTRACT_ID    || '').trim()
const ADMIN_ADDRESS = (import.meta.env.VITE_ADMIN_ADDRESS  || '').trim()
const NET           = (import.meta.env.VITE_NETWORK_PASSPHRASE || 'Test SDF Network ; September 2015').trim()
const RPC_URL       = (import.meta.env.VITE_SOROBAN_RPC_URL || 'https://soroban-testnet.stellar.org').trim()
const DUMMY         = 'GAAZI4TCR3TY5OJHCTJC2A4QSY6CJWJH5IAJTGKIN2ER7LBNVKOCCWN'

export const rpc = new StellarSdk.rpc.Server(RPC_URL)

export async function connectWallet() {
  const { isConnected: connected } = await isConnected()
  if (!connected) throw new Error('Freighter not installed.')
  const { address, error } = await requestAccess()
  if (error) throw new Error(error)
  return address
}

async function sendTx(publicKey, op) {
  const account = await rpc.getAccount(publicKey)
  const tx = new StellarSdk.TransactionBuilder(account, {
    fee: StellarSdk.BASE_FEE, networkPassphrase: NET,
  }).addOperation(op).setTimeout(60).build()
  const sim = await rpc.simulateTransaction(tx)
  if (StellarSdk.rpc.Api.isSimulationError(sim)) throw new Error(sim.error)
  const prepared = StellarSdk.rpc.assembleTransaction(tx, sim).build()
  const result = await signTransaction(prepared.toXDR(), { networkPassphrase: NET })
  if (result.error) throw new Error(result.error)
  const signed = StellarSdk.TransactionBuilder.fromXDR(result.signedTxXdr, NET)
  const sent = await rpc.sendTransaction(signed)
  return pollTx(sent.hash)
}

async function pollTx(hash) {
  for (let i = 0; i < 30; i++) {
    const r = await rpc.getTransaction(hash)
    if (r.status === 'SUCCESS') return hash
    if (r.status === 'FAILED')  throw new Error('Transaction failed on-chain')
    await new Promise(r => setTimeout(r, 2000))
  }
  throw new Error('Transaction timed out')
}

async function readContract(op) {
  const dummy = new StellarSdk.Account(DUMMY, '0')
  const tx = new StellarSdk.TransactionBuilder(dummy, {
    fee: StellarSdk.BASE_FEE, networkPassphrase: NET,
  }).addOperation(op).setTimeout(30).build()
  const sim = await rpc.simulateTransaction(tx)
  return StellarSdk.scValToNative(sim.result.retval)
}

const tc = () => new StellarSdk.Contract(CONTRACT_ID)

export async function checkIn(wallet, geohash, note) {
  return sendTx(wallet, tc().call(
    'check_in',
    StellarSdk.Address.fromString(wallet).toScVal(),
    StellarSdk.xdr.ScVal.scvString(geohash),
    StellarSdk.xdr.ScVal.scvString(note),
  ))
}

export async function registerPlace(admin, geohash, name, category) {
  return sendTx(admin, tc().call(
    'register_place',
    StellarSdk.Address.fromString(admin).toScVal(),
    StellarSdk.xdr.ScVal.scvString(geohash),
    StellarSdk.xdr.ScVal.scvString(name),
    StellarSdk.xdr.ScVal.scvString(category),
  ))
}

export async function getCheckins(wallet) {
  try {
    const list = await readContract(tc().call(
      'get_checkins',
      StellarSdk.Address.fromString(wallet).toScVal(),
    ))
    return Array.isArray(list) ? list : []
  } catch { return [] }
}

export async function getPlace(placeId) {
  try {
    return await readContract(tc().call(
      'get_place',
      StellarSdk.xdr.ScVal.scvU32(placeId),
    ))
  } catch { return null }
}

export async function getAllPlaceIds() {
  try {
    const ids = await readContract(tc().call('get_all_place_ids'))
    return Array.isArray(ids) ? ids.map(Number) : []
  } catch { return [] }
}

export async function hasVisited(wallet, geohash) {
  try {
    return await readContract(tc().call(
      'has_visited',
      StellarSdk.Address.fromString(wallet).toScVal(),
      StellarSdk.xdr.ScVal.scvString(geohash),
    ))
  } catch { return false }
}

export async function getPlaceCount() {
  try { return Number(await readContract(tc().call('place_count'))) }
  catch { return 0 }
}

export async function getTotalCheckins() {
  try { return Number(await readContract(tc().call('total_checkins'))) }
  catch { return 0 }
}

// Geohash → rough bounding box centre (approximate, good enough for display)
export function geohashToLatLng(hash) {
  const BASE32 = '0123456789bcdefghjkmnpqrstuvwxyz'
  let even = true
  let lat = [-90, 90], lng = [-180, 180]
  for (const c of hash) {
    const bits = BASE32.indexOf(c)
    for (let i = 4; i >= 0; i--) {
      const bit = (bits >> i) & 1
      if (even) { const mid = (lng[0]+lng[1])/2; lng[bit ? 0 : 1] = mid }
      else       { const mid = (lat[0]+lat[1])/2; lat[bit ? 0 : 1] = mid }
      even = !even
    }
  }
  return { lat: (lat[0]+lat[1])/2, lng: (lng[0]+lng[1])/2 }
}

export const short = a => a ? `${a.toString().slice(0,5)}…${a.toString().slice(-4)}` : '—'
export { CONTRACT_ID, ADMIN_ADDRESS }

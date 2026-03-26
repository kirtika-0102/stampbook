import { useState, useEffect } from 'react'
import {
  connectWallet, checkIn, registerPlace,
  getCheckins, getPlace, getAllPlaceIds,
  hasVisited, getPlaceCount, getTotalCheckins,
  geohashToLatLng, short, CONTRACT_ID, ADMIN_ADDRESS,
} from './lib/stellar'

const CATEGORY_EMOJI = {
  Landmark:   '🏛️',
  City:       '🌆',
  Restaurant: '🍽️',
  Park:       '🌳',
  Museum:     '🎨',
  Beach:      '🏖️',
  Mountain:   '⛰️',
  Airport:    '✈️',
  Hotel:      '🏨',
  default:    '📍',
}
const catEmoji = c => CATEGORY_EMOJI[c] || CATEGORY_EMOJI.default

// ── Stamp card ─────────────────────────────────────────────────────────────
function StampCard({ checkin, place, isNew }) {
  const { lat, lng } = geohashToLatLng(checkin.geohash)
  const placeName = place?.name || checkin.geohash
  const category  = place?.category || 'Location'
  const emoji     = catEmoji(category)

  return (
    <div className={`stamp-card ${isNew ? 'stamp-new' : ''}`}>
      <div className="stamp-inner">
        <div className="stamp-circle">
          <div className="stamp-emoji">{emoji}</div>
          <div className="stamp-place-name">{placeName}</div>
          <div className="stamp-geohash">{checkin.geohash}</div>
        </div>
        <div className="stamp-meta">
          <div className="sm-coords">
            {lat.toFixed(3)}°, {lng.toFixed(3)}°
          </div>
          {checkin.note && <div className="sm-note">"{checkin.note}"</div>}
          <div className="sm-ledger">Ledger #{checkin.ledger?.toString()}</div>
        </div>
      </div>
    </div>
  )
}

// ── Place listing ──────────────────────────────────────────────────────────
function PlaceRow({ place, visited, onCheckIn, busy }) {
  const emoji = catEmoji(place.category)
  return (
    <div className={`place-row ${visited ? 'pr-visited' : ''}`}>
      <div className="pr-emoji">{emoji}</div>
      <div className="pr-info">
        <div className="pr-name">{place.name}</div>
        <div className="pr-detail">
          <span className="pr-cat">{place.category}</span>
          <span className="pr-hash">{place.geohash}</span>
          <span className="pr-count">{place.checker_count?.toString()} visits</span>
        </div>
      </div>
      <div className="pr-action">
        {visited
          ? <div className="pr-stamped">✓ STAMPED</div>
          : <button className="btn-stamp-place" disabled={busy}
              onClick={() => onCheckIn(place.geohash, place.name)}>
              Stamp
            </button>
        }
      </div>
    </div>
  )
}

// ── Check-in form ──────────────────────────────────────────────────────────
function CheckInForm({ wallet, onCheckedIn }) {
  const [geohash, setGeohash] = useState('')
  const [note,    setNote]    = useState('')
  const [busy,    setBusy]    = useState(false)
  const [err,     setErr]     = useState('')
  const [preview, setPreview] = useState(null)

  const handleGeohashChange = (v) => {
    setGeohash(v.toLowerCase().replace(/[^0-9bcdefghjkmnpqrstuvwxyz]/g,''))
    if (v.length >= 2) {
      try { setPreview(geohashToLatLng(v)) } catch { setPreview(null) }
    } else { setPreview(null) }
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    setBusy(true); setErr('')
    try {
      const hash = await checkIn(wallet, geohash, note)
      onCheckedIn(hash, geohash)
      setGeohash(''); setNote(''); setPreview(null)
    } catch (e) { setErr(e.message) }
    finally { setBusy(false) }
  }

  return (
    <form className="checkin-form" onSubmit={handleSubmit}>
      <div className="cf-title">STAMP A LOCATION</div>
      <div className="cf-field">
        <label>GEOHASH</label>
        <input value={geohash} onChange={e => handleGeohashChange(e.target.value)}
          placeholder="e.g. u4pruyd (Paris) or dr5regw (NYC)"
          minLength={2} maxLength={12} required disabled={busy} />
        <span className="cf-hint">
          Use <a href="https://geohash.softeng.co" target="_blank" rel="noreferrer">geohash.softeng.co</a> to find any location's geohash.
          Minimum 2 chars (region), up to 12 (precise).
        </span>
      </div>
      {preview && (
        <div className="cf-preview">
          📍 {preview.lat.toFixed(4)}°, {preview.lng.toFixed(4)}°
        </div>
      )}
      <div className="cf-field">
        <label>NOTE (optional)</label>
        <input value={note} onChange={e => setNote(e.target.value)}
          placeholder="What brought you here?"
          maxLength={140} disabled={busy} />
        <span className="cf-chars">{note.length}/140</span>
      </div>
      {err && <p className="cf-err">{err}</p>}
      <button type="submit" className="btn-checkin"
        disabled={busy || geohash.length < 2}>
        {busy ? 'Stamping…' : '✈ Collect Stamp'}
      </button>
    </form>
  )
}

// ── Admin: register place form ─────────────────────────────────────────────
function RegisterPlaceForm({ wallet, onRegistered }) {
  const [geohash,  setGeohash]  = useState('')
  const [name,     setName]     = useState('')
  const [category, setCategory] = useState('Landmark')
  const [busy,     setBusy]     = useState(false)
  const [err,      setErr]      = useState('')
  const CATS = ['Landmark','City','Restaurant','Park','Museum','Beach','Mountain','Airport','Hotel']

  const handleSubmit = async (e) => {
    e.preventDefault()
    setBusy(true); setErr('')
    try {
      const hash = await registerPlace(wallet, geohash.toLowerCase(), name, category)
      onRegistered(hash)
      setGeohash(''); setName('')
    } catch (e) { setErr(e.message) }
    finally { setBusy(false) }
  }

  return (
    <form className="checkin-form" onSubmit={handleSubmit}>
      <div className="cf-title">REGISTER PLACE</div>
      <div className="cf-field">
        <label>GEOHASH</label>
        <input value={geohash} onChange={e => setGeohash(e.target.value)}
          placeholder="u4pruyd" minLength={2} maxLength={12}
          required disabled={busy} />
      </div>
      <div className="cf-field">
        <label>PLACE NAME</label>
        <input value={name} onChange={e => setName(e.target.value)}
          placeholder="Eiffel Tower, Paris" maxLength={60}
          required disabled={busy} />
      </div>
      <div className="cf-field">
        <label>CATEGORY</label>
        <div className="cat-select">
          {CATS.map(c => (
            <button key={c} type="button"
              className={`cat-opt ${category === c ? 'cat-active' : ''}`}
              onClick={() => setCategory(c)}>
              {catEmoji(c)} {c}
            </button>
          ))}
        </div>
      </div>
      {err && <p className="cf-err">{err}</p>}
      <button type="submit" className="btn-checkin" disabled={busy || !geohash || !name}>
        {busy ? 'Registering…' : 'Register Place'}
      </button>
    </form>
  )
}

// ── Main ───────────────────────────────────────────────────────────────────
export default function App() {
  const [wallet,        setWallet]        = useState(null)
  const [myCheckins,    setMyCheckins]    = useState([])
  const [places,        setPlaces]        = useState([])
  const [placeMap,      setPlaceMap]      = useState({})  // geohash → Place
  const [visitedSet,    setVisitedSet]    = useState(new Set())
  const [placeCount,    setPlaceCount]    = useState(0)
  const [totalCheckins, setTotalCheckins] = useState(0)
  const [loading,       setLoading]       = useState(true)
  const [tab,           setTab]           = useState('passport')
  const [toast,         setToast]         = useState(null)
  const [newStamp,      setNewStamp]      = useState(null)
  const [busyPlace,     setBusyPlace]     = useState(false)

  const isAdmin = wallet && wallet === ADMIN_ADDRESS

  const loadPlaces = async () => {
    const [ids, pc, tc] = await Promise.all([
      getAllPlaceIds(), getPlaceCount(), getTotalCheckins()
    ])
    setPlaceCount(pc); setTotalCheckins(tc)
    const loaded = await Promise.allSettled(ids.map(id => getPlace(id)))
    const valid = loaded.filter(r => r.status === 'fulfilled' && r.value).map(r => r.value)
    setPlaces(valid)
    const map = {}
    valid.forEach(p => { map[p.geohash] = p })
    setPlaceMap(map)
  }

  const loadMyStamps = async (addr) => {
    setLoading(true)
    const checkins = await getCheckins(addr)
    setMyCheckins([...checkins].reverse())
    const visited = new Set(checkins.map(c => c.geohash))
    setVisitedSet(visited)
    setLoading(false)
  }

  useEffect(() => { loadPlaces() }, [])
  useEffect(() => { if (wallet) loadMyStamps(wallet) }, [wallet])

  const handleConnect = async () => {
    try { setWallet(await connectWallet()) }
    catch (e) { showToast(false, e.message) }
  }

  const showToast = (ok, msg, hash) => {
    setToast({ ok, msg, hash })
    setTimeout(() => setToast(null), 6000)
  }

  const handleCheckedIn = (hash, geohash) => {
    showToast(true, `✈ Stamp collected! ${geohash}`, hash)
    setNewStamp(geohash)
    setTimeout(() => setNewStamp(null), 4000)
    if (wallet) loadMyStamps(wallet)
    loadPlaces()
    setTab('passport')
  }

  const handleStampPlace = async (geohash, placeName) => {
    if (!wallet) return
    setBusyPlace(true)
    try {
      const hash = await checkIn(wallet, geohash, '')
      showToast(true, `✈ ${placeName} stamped!`, hash)
      setNewStamp(geohash)
      setTimeout(() => setNewStamp(null), 4000)
      if (wallet) loadMyStamps(wallet)
      loadPlaces()
      setTab('passport')
    } catch (e) { showToast(false, e.message) }
    finally { setBusyPlace(false) }
  }

  const handleRegistered = (hash) => {
    showToast(true, 'Place registered!', hash)
    loadPlaces()
  }

  return (
    <div className="app">
      {/* ── Header ── */}
      <header className="header">
        <div className="brand">
          <div className="brand-stamp">✈</div>
          <div>
            <div className="brand-name">StampBook</div>
            <div className="brand-tag">on-chain passport · stellar</div>
          </div>
        </div>

        <nav className="nav">
          {[
            { id:'passport', label:'My Passport' },
            { id:'places',   label:'Places'       },
            { id:'checkin',  label:'+ Stamp'       },
            ...(isAdmin ? [{ id:'admin', label:'Admin' }] : []),
          ].map(t => (
            <button key={t.id}
              className={`nav-btn ${tab === t.id ? 'nav-active' : ''}`}
              onClick={() => setTab(t.id)}>
              {t.label}
            </button>
          ))}
        </nav>

        <div className="header-right">
          <div className="hstats">
            <span>{placeCount} places</span>
            <span className="hst-sep">·</span>
            <span>{totalCheckins} stamps</span>
          </div>
          {wallet
            ? <div className="wallet-pill"><span className="wdot"/>{short(wallet)}</div>
            : <button className="btn-connect" onClick={handleConnect}>Connect</button>
          }
        </div>
      </header>

      {/* ── Toast ── */}
      {toast && (
        <div className={`toast ${toast.ok ? 'toast-ok' : 'toast-err'}`}>
          <span>{toast.msg}</span>
          {toast.hash && (
            <a href={`https://stellar.expert/explorer/testnet/tx/${toast.hash}`}
              target="_blank" rel="noreferrer" className="toast-link">TX ↗</a>
          )}
        </div>
      )}

      <main className="main">
        {/* ── Passport tab ── */}
        {tab === 'passport' && (
          <div className="passport-page">
            {!wallet ? (
              <div className="passport-cover">
                <div className="pc-emblem">✈</div>
                <div className="pc-title">STELLAR PASSPORT</div>
                <div className="pc-sub">Collect on-chain stamps from places around the world. Each check-in is permanently recorded on the Stellar blockchain.</div>
                <button className="btn-connect-lg" onClick={handleConnect}>Connect Freighter</button>
              </div>
            ) : (
              <>
                <div className="passport-header">
                  <div className="ph-emblem">✈</div>
                  <div className="ph-info">
                    <div className="ph-title">STELLAR PASSPORT</div>
                    <div className="ph-addr">{wallet}</div>
                    <div className="ph-stats">
                      <strong>{myCheckins.length}</strong> stamps collected
                    </div>
                  </div>
                  <a className="ph-link"
                    href={`https://stellar.expert/explorer/testnet/account/${wallet}`}
                    target="_blank" rel="noreferrer">View on Stellar ↗</a>
                </div>

                {loading ? (
                  <div className="loading-stamps">
                    <div className="ls-spinner">✈</div>
                    <p>Loading stamps…</p>
                  </div>
                ) : myCheckins.length === 0 ? (
                  <div className="no-stamps">
                    <div className="ns-icon">🌍</div>
                    <p>No stamps yet. Start collecting!</p>
                    <button className="btn-first-stamp" onClick={() => setTab('places')}>
                      Explore Places
                    </button>
                  </div>
                ) : (
                  <div className="stamps-grid">
                    {myCheckins.map((c, i) => (
                      <StampCard
                        key={i}
                        checkin={c}
                        place={placeMap[c.geohash]}
                        isNew={newStamp === c.geohash}
                      />
                    ))}
                  </div>
                )}
              </>
            )}
          </div>
        )}

        {/* ── Places tab ── */}
        {tab === 'places' && (
          <div className="places-page">
            <div className="places-header">
              <h2 className="places-title">Stamp Locations</h2>
              <p className="places-sub">{placeCount} named places registered on-chain. Check in to collect your stamp.</p>
            </div>
            <div className="places-list">
              {places.map(p => (
                <PlaceRow
                  key={p.id?.toString()}
                  place={p}
                  visited={visitedSet.has(p.geohash)}
                  onCheckIn={handleStampPlace}
                  busy={busyPlace}
                />
              ))}
              {places.length === 0 && <p className="places-empty">No places registered yet.</p>}
            </div>
          </div>
        )}

        {/* ── Custom check-in ── */}
        {tab === 'checkin' && (
          <div className="form-page">
            {!wallet
              ? <div className="connect-prompt-sm">
                  <div className="cps-icon">✈</div>
                  <p>Connect your wallet to stamp a location.</p>
                  <button className="btn-connect-lg" onClick={handleConnect}>Connect</button>
                </div>
              : <CheckInForm wallet={wallet} onCheckedIn={handleCheckedIn} />
            }
          </div>
        )}

        {/* ── Admin ── */}
        {tab === 'admin' && isAdmin && (
          <div className="form-page">
            <RegisterPlaceForm wallet={wallet} onRegistered={handleRegistered} />
          </div>
        )}
      </main>

      <footer className="footer">
        <span>StampBook · Stellar Testnet · Soroban</span>
        <a href={`https://stellar.expert/explorer/testnet/contract/${CONTRACT_ID}`}
          target="_blank" rel="noreferrer">Contract ↗</a>
      </footer>
    </div>
  )
}

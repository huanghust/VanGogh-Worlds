import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Canvas, useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { Bird, Settings, Send, Menu } from 'lucide-react'
import { MovementStick } from './controls/movementStick'
import { FlightButtons } from './controls/FlightButtons'
import { HeldDirection } from './controls/heldDirection'
import { useChatViewport } from './controls/useChatViewport'
import { watchPointerUnlock } from './controls/pointerUnlock'
import { useTouchDevice } from './hooks/use-touch-device'
import { audio } from './audio/engine'
import { VanGoghSky } from './scene/VanGoghSky'
import { NestSky } from './scene/NestSky'
import { NestBowl } from './scene/NestBowl'
import { NestTree } from './scene/NestTree'
import { NestCrystal, CRYSTAL_POS } from './scene/NestCrystal'
import { NestFlower } from './scene/NestFlower'
import { BASE_R, CUP_Y, FLOOR_R, RIM_R, RIM_Y } from './scene/nestSpec'
import { Ground } from './scene/Ground'
import { WheatField } from './scene/WheatField'
import { CypressTrees } from './scene/Cypress'
import { HillsAndVillage } from './scene/Hills'
import { Sparrows } from './scene/Sparrows'
import { BirdAvatar } from './scene/BirdAvatar'
import { Fences } from './scene/Fences'
import { Hedges } from './scene/Hedges'
import { Boulders } from './scene/Boulders'
import { Memorial } from './scene/Memorial'
import { Mountains } from './scene/Mountains'
import { Meadows } from './scene/Meadows'
import { Rain } from './scene/Rain'
import { PlayerControls, DEFAULT_H } from './scene/PlayerControls'
import { RemoteBirds } from './scene/RemoteBirds'
import { LeadFollower } from './scene/LeadFollower'
import { PerchController } from './scene/PerchController'
import {
  PERCH_ICON_OFFSET_Y,
  PERCH_ICON_SIZE,
  type PerchMarker,
  type PerchPoint,
} from './scene/perch'
import { FriendsPage, PerchBirdIcon } from './FriendsPage'
import { InstructionsPage } from './InstructionsPage'
import { SettingsPage } from './SettingsPage'
import {
  getPlayerId,
  apiHeartbeat,
  apiSay,
  apiFriendReq,
  apiFriendAnswer,
  apiFriendPoll,
  apiFriendName,
  apiLeadReq,
  apiLeadAnswer,
  apiLeadRelease,
  apiWarpLead,
  type PresenceState,
  type RemotePlayer,
  type FriendEntry,
} from './scene/presence'
import { FriendMenu, FriendConfirm, FriendNaming } from './FriendMenu'
import { MAPS, detectMap, saveMap, type MapId } from './scene/maps'
import { DICT, LANGS, detectLang, isCjk, type Lang, type LangKey } from './i18n'

// feeds flight speed into the audio engine every frame (wind whoosh)
function AudioMotion() {
  const prev = useRef(new THREE.Vector3())
  const smooth = useRef(0)
  useFrame((state, delta) => {
    const speed = state.camera.position.distanceTo(prev.current) / Math.max(delta, 1e-4)
    prev.current.copy(state.camera.position)
    const target = THREE.MathUtils.clamp(speed / 14, 0, 1)
    smooth.current += (target - smooth.current) * Math.min(1, delta * 4)
    audio.tick(smooth.current, delta)
  })
  return null
}

// reports our bird's position to the server ~3x per 2s so others can see us
// (server allows 5 heartbeats per 2s — keep a margin for jitter)
function PresenceHeartbeat({
  started,
  presenceRef,
  map,
  sitting,
  nestPublic,
}: {
  started: boolean
  presenceRef: React.MutableRefObject<PresenceState>
  map: MapId
  sitting: boolean // perched — friends see folded wings
  nestPublic: boolean // home-nest door: friends may fly in while it's open
}) {
  const lastErrLog = useRef(0)

  useEffect(() => {
    if (!started) return
    const id = getPlayerId()
    const tick = async () => {
      try {
        await apiHeartbeat(id, presenceRef.current, map, sitting, nestPublic)
      } catch (e) {
        // throttle: log at most once per 30s so the console isn't flooded
        if (Date.now() - lastErrLog.current > 30000) {
          lastErrLog.current = Date.now()
          console.error('[wheatfield] heartbeat failed (backend down?):', e)
        }
      }
    }
    tick()
    const t = window.setInterval(tick, 750)
    return () => window.clearInterval(t)
  }, [started, presenceRef, map, sitting, nestPublic])
  return null
}

// clickable floating perch icons above nearby posts — appear only when a
// perchable spot in a painting is close AND in view; re-reads the shared ref
// smoothly while markers exist (0 re-renders when none are on screen)
function PerchMarkers({
  markersRef,
  label,
  onPick,
}: {
  markersRef: React.MutableRefObject<PerchMarker[]>
  label: string
  onPick: (p: PerchPoint) => void
}) {
  const [, force] = useState(0)
  const hadMarkers = useRef(false)
  useEffect(() => {
    const i = window.setInterval(() => {
      const has = markersRef.current.length > 0
      if (has || hadMarkers.current) {
        hadMarkers.current = has
        force((n) => n + 1)
      }
    }, 40)
    return () => window.clearInterval(i)
  }, [markersRef])
  return (
    <>
      {markersRef.current.map((m) => (
        <button
          key={m.key}
          type="button"
          data-ui
          aria-label={label}
          title={label}
          onPointerDown={(e) => e.stopPropagation()}
          onMouseDown={(e) => e.stopPropagation()}
          onClick={(e) => {
            e.stopPropagation()
            onPick(m.point)
          }}
          className="absolute z-20 -translate-x-1/2 -translate-y-full cursor-pointer touch-manipulation focus-visible:outline-none"
          style={{
            left: m.x,
            top: m.y - PERCH_ICON_OFFSET_Y,
            filter: 'drop-shadow(0 1px 4px rgba(10,15,40,0.6))',
          }}
        >
          <span
            className={`flex items-center justify-center rounded-full border transition-all ${
              m.hovered
                ? 'scale-110 border-[#f5e6bd] bg-[#f5e6bd]/25 text-[#f5e6bd] shadow-[0_0_12px_rgba(245,230,189,0.45)]'
                : 'border-[#f5e6bd]/55 bg-[#0d1530]/60 text-[#f5e6bd] hover:scale-110 hover:border-[#f5e6bd] hover:bg-[#f5e6bd]/25 hover:shadow-[0_0_12px_rgba(245,230,189,0.45)]'
            }`}
            style={{ width: PERCH_ICON_SIZE, height: PERCH_ICON_SIZE }}
          >
            <PerchBirdIcon size={19} />
          </span>
        </button>
      ))}
    </>
  )
}

// dedicated language page — search + scrollable list, same visual style as the menu
function LanguagePage({
  t,
  lang,
  onPick,
  onClose,
}: {
  t: (k: LangKey) => string
  lang: Lang
  onPick: (l: Lang) => void
  onClose: () => void
}) {
  const [q, setQ] = useState('')

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  const query = q.trim().toLowerCase()
  const list = LANGS.filter(
    (l) => !query || l.label.toLowerCase().includes(query) || l.en.toLowerCase().includes(query)
  )

  return (
    <div className="absolute inset-0 z-50 flex flex-col items-center bg-[#0d1530]/95 backdrop-blur-sm">
      <button
        onClick={onClose}
        className="absolute left-5 top-5 flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-[#f5e6bd]/40 text-xl text-[#f5e6bd] transition-all hover:bg-[#f5e6bd]/10"
        aria-label={t('back')}
      >
        ‹
      </button>
      <div className="mt-20 mb-2 text-3xl">🌐</div>
      <h2 className="mb-6 text-xl tracking-[0.25em] text-[#f5e6bd]">{t('langPageTitle')}</h2>
      <input
        autoFocus
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder={t('langSearchPlaceholder')}
        className="mb-6 w-full max-w-md rounded-full border border-[#f5e6bd]/40 bg-white/5 px-5 py-2.5 text-sm text-[#f5e6bd] placeholder-[#d8c48a]/40 outline-none focus:border-[#f5e6bd]"
      />
      <div className="w-full max-w-md flex-1 overflow-y-auto px-6 pb-20">
        {list.map((l) => (
          <button
            key={l.id}
            onClick={() => {
              onPick(l.id)
              onClose()
            }}
            className={`mb-2 flex w-full items-center justify-between rounded-2xl border px-5 py-3.5 text-left transition-all ${
              lang === l.id
                ? 'border-[#f5e6bd] bg-[#f5e6bd]/15 text-[#f5e6bd]'
                : 'border-[#f5e6bd]/20 text-[#e8d9ae]/80 hover:border-[#f5e6bd]/60 hover:bg-[#f5e6bd]/5'
            }`}
          >
            <span className="text-base">{l.label}</span>
            <span className="flex items-center gap-3 text-xs text-[#d8c48a]/50">
              {l.en !== l.label ? l.en : ''}
              {lang === l.id && <span className="text-[#f5e6bd]">✓</span>}
            </span>
          </button>
        ))}
        {list.length === 0 && <p className="mt-8 text-center text-sm text-[#d8c48a]/50">—</p>}
      </div>
    </div>
  )
}

function BirdhouseIcon({ size = 21 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {/* hanging loop */}
      <path d="M12 4.4V2.8" />
      {/* pitched roof */}
      <path d="M3.5 11.2 12 4.4l8.5 6.8" />
      {/* cozy tapered birdhouse walls & base */}
      <path d="M6.4 9.6 7.3 19.5h9.4l.9-9.9" />
      <path d="M5.4 19.5h13.2" />
      {/* round bird doorway & tiny perch peg */}
      <circle cx="12" cy="13.1" r="2.1" />
      <path d="M10.5 16.8h3" />
    </svg>
  )
}

// dedicated maps page — the paintings we have walkable maps for, plus a birdhouse shortcut home to the Nest
function MapsPage({
  t,
  map,
  onPick,
  onClose,
}: {
  t: (k: LangKey) => string
  map: MapId
  onPick: (m: MapId) => void
  onClose: () => void
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  const paintingMaps = MAPS.filter((m) => m.id !== 'nest')
  const inNest = map === 'nest'

  return (
    <div className="absolute inset-0 z-50 flex flex-col items-center bg-[#0d1530]/95 backdrop-blur-sm">
      <button
        onClick={onClose}
        className="absolute left-5 top-5 flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-[#f5e6bd]/40 text-xl text-[#f5e6bd] transition-all hover:bg-[#f5e6bd]/10"
        aria-label={t('back')}
      >
        ‹
      </button>
      <button
        onClick={() => {
          onPick('nest')
          onClose()
        }}
        aria-label={t('mapNest')}
        aria-pressed={inNest}
        title={t('mapNest')}
        className={`absolute right-5 top-5 flex h-11 w-11 shrink-0 items-center justify-center rounded-full border transition-all ${
          inNest
            ? 'border-[#f5e6bd] bg-[#f5e6bd]/20 text-[#f5e6bd] shadow-[0_0_14px_rgba(245,230,189,0.35)]'
            : 'border-[#f5e6bd]/40 bg-black/20 text-[#f5e6bd]/85 hover:border-[#f5e6bd] hover:bg-[#f5e6bd]/10 hover:text-[#f5e6bd]'
        }`}
      >
        <BirdhouseIcon size={21} />
      </button>
      <div className="mb-2 mt-20 text-3xl">🖼️</div>
      <h2 className="mb-6 px-4 text-center text-xl tracking-[0.25em] text-[#f5e6bd]">{t('mapsPageTitle')}</h2>
      <div className="w-full max-w-md flex-1 overflow-y-auto px-6 pb-20">
        {paintingMaps.map((m) => (
          <button
            key={m.id}
            onClick={() => {
              onPick(m.id)
              onClose()
            }}
            className={`mb-2 flex w-full items-center justify-between rounded-2xl border px-5 py-3.5 text-left transition-all ${
              map === m.id
                ? 'border-[#f5e6bd] bg-[#f5e6bd]/15 text-[#f5e6bd]'
                : 'border-[#f5e6bd]/20 text-[#e8d9ae]/80 hover:border-[#f5e6bd]/60 hover:bg-[#f5e6bd]/5'
            }`}
          >
            <span className="text-base">{t(m.titleKey)}</span>
            <span className="flex items-center gap-3 text-xs text-[#d8c48a]/50">
              {m.sub}
              {map === m.id && <span className="text-[#f5e6bd]">✓</span>}
            </span>
          </button>
        ))}
      </div>
    </div>
  )
}

// continuous-flying wheel (touch): outer ring = fly fwd/back/left/right, inner circle = stop
function FlyWheel({ flyLatch }: { flyLatch: React.MutableRefObject<{ fwd: number; strafe: number }> }) {
  const [active, setActive] = useState<'up' | 'right' | 'down' | 'left' | null>(null)

  const polar = (r: number, deg: number): [number, number] => [
    80 + r * Math.cos((deg * Math.PI) / 180),
    80 + r * Math.sin((deg * Math.PI) / 180),
  ]
  const sector = (a0: number, a1: number) => {
    const [x0, y0] = polar(72, a0)
    const [x1, y1] = polar(72, a1)
    const [x2, y2] = polar(30, a1)
    const [x3, y3] = polar(30, a0)
    return `M${x0} ${y0} A72 72 0 0 1 ${x1} ${y1} L${x2} ${y2} A30 30 0 0 0 ${x3} ${y3} Z`
  }
  const DIRS = [
    { id: 'up', a: [-135, -45], label: '↑', lx: 80, ly: 55, fwd: 1, strafe: 0 },
    { id: 'right', a: [-45, 45], label: '→', lx: 106, ly: 84, fwd: 0, strafe: 1 },
    { id: 'down', a: [45, 135], label: '↓', lx: 80, ly: 112, fwd: -1, strafe: 0 },
    { id: 'left', a: [135, 225], label: '←', lx: 54, ly: 84, fwd: 0, strafe: -1 },
  ] as const

  const stop = () => {
    flyLatch.current = { fwd: 0, strafe: 0 }
    setActive(null)
  }
  const pick = (d: (typeof DIRS)[number]) => {
    if (active === d.id) return stop() // tapping the active direction stops too
    flyLatch.current = { fwd: d.fwd, strafe: d.strafe }
    setActive(d.id)
  }

  return (
    <div data-ui className="absolute bottom-6 left-6 z-30 opacity-90">
      <svg width={150} height={150} viewBox="0 0 160 160" className="touch-none">
        {DIRS.map((d) => (
          <path
            key={d.id}
            d={sector(d.a[0], d.a[1])}
            fill={active === d.id ? 'rgba(245,230,189,0.40)' : 'rgba(10,16,38,0.45)'}
            stroke="rgba(255,255,255,0.45)"
            strokeWidth={1.5}
            onPointerDown={(e) => {
              e.preventDefault()
              pick(d)
            }}
          />
        ))}
        <circle
          cx={80}
          cy={80}
          r={26}
          fill={active === null ? 'rgba(245,230,189,0.25)' : 'rgba(10,16,38,0.55)'}
          stroke="rgba(255,255,255,0.5)"
          strokeWidth={1.5}
          onPointerDown={(e) => {
            e.preventDefault()
            stop()
          }}
        />
        {DIRS.map((d) => (
          <text key={d.id} x={d.lx} y={d.ly} textAnchor="middle" fontSize={20} fill="rgba(255,255,255,0.85)" pointerEvents="none">
            {d.label}
          </text>
        ))}
        <text x={80} y={86} textAnchor="middle" fontSize={13} fill="rgba(255,255,255,0.75)" pointerEvents="none">
          ■
        </text>
      </svg>
    </div>
  )
}

// touch controls, Sky-COTL style:
//   left half  — floating swipe pad: swipe up/down/left/right = move fwd/back/left/right
//   right half — swipe = look around, two-finger pinch = zoom
//   single quick tap = interact · lower-right buttons control height
// everything is handled at window level so the canvas stays fully clickable
function TouchControls({
  joystick,
  lookDelta,
  fovRef,
  showPad,
  label,
}: {
  joystick: React.MutableRefObject<{ x: number; y: number }>
  lookDelta: React.MutableRefObject<{ dx: number; dy: number }>
  fovRef: React.MutableRefObject<number>
  showPad: boolean
  label: string
}) {
  const stick = useRef(new MovementStick())
  const pad = useRef<HTMLDivElement>(null)
  const knob = useRef<HTMLDivElement>(null)
  const syncStick = useCallback(() => {
    joystick.current = stick.current.value
    if (pad.current) pad.current.dataset.active = String(stick.current.active)
    if (knob.current) {
      const { x, y } = stick.current.value
      knob.current.style.transform = `translate(${x * 40}px, ${y * 40}px)`
    }
  }, [joystick])

  useEffect(() => {
    if (!showPad) {
      stick.current.reset()
      syncStick()
    }
  }, [showPad, syncStick])

  useEffect(() => {
    const movement = stick.current
    let lookId: number | null = null
    let lookLast = { x: 0, y: 0 }
    const pinch = new Map<number, { x: number; y: number }>()
    let pinchDist = 0
    let tapStart = { time: 0, x: 0, y: 0 }

    const fireTapOnCanvas = (x: number, y: number) => {
      const canvas = document.querySelector('canvas')
      if (!canvas) return
      const opts: PointerEventInit = { clientX: x, clientY: y, bubbles: true, pointerId: 1, pointerType: 'touch', isPrimary: true }
      canvas.dispatchEvent(new PointerEvent('pointerdown', opts))
      canvas.dispatchEvent(new PointerEvent('pointerup', opts))
    }

    const onStart = (e: TouchEvent) => {
      for (const t of Array.from(e.changedTouches)) {
        const target = t.target as HTMLElement
        if (target.closest('[data-ui]')) continue
        if (t.clientX < window.innerWidth / 2) {
          movement.start(`touch:${t.identifier}`, { x: t.clientX, y: t.clientY }, 55)
          syncStick()
        } else {
          pinch.set(t.identifier, { x: t.clientX, y: t.clientY })
          if (pinch.size === 2) {
            const [a, b] = Array.from(pinch.values())
            pinchDist = Math.hypot(a.x - b.x, a.y - b.y)
            lookId = null // pinch overrides look
          } else if (lookId === null) {
            lookId = t.identifier
            lookLast = { x: t.clientX, y: t.clientY }
          }
        }
        tapStart = { time: performance.now(), x: t.clientX, y: t.clientY }
      }
    }

    const onMove = (e: TouchEvent) => {
      for (const t of Array.from(e.changedTouches)) {
        if (movement.move(`touch:${t.identifier}`, { x: t.clientX, y: t.clientY })) {
          syncStick()
        } else if (pinch.has(t.identifier)) {
          pinch.set(t.identifier, { x: t.clientX, y: t.clientY })
          if (pinch.size === 2) {
            const [a, b] = Array.from(pinch.values())
            const d = Math.hypot(a.x - b.x, a.y - b.y)
            fovRef.current = Math.min(95, Math.max(35, fovRef.current - (d - pinchDist) * 0.15))
            pinchDist = d
          } else if (t.identifier === lookId) {
            lookDelta.current.dx += t.clientX - lookLast.x
            lookDelta.current.dy += t.clientY - lookLast.y
            lookLast = { x: t.clientX, y: t.clientY }
          }
        }
      }
    }

    const onEnd = (e: TouchEvent) => {
      for (const t of Array.from(e.changedTouches)) {
        if (movement.end(`touch:${t.identifier}`)) syncStick()
        pinch.delete(t.identifier)
        if (t.identifier === lookId) lookId = null

        // quick-tap detection (short touch, barely moved, not on UI)
        const target = t.target as HTMLElement
        const dur = performance.now() - tapStart.time
        const moved = Math.hypot(t.clientX - tapStart.x, t.clientY - tapStart.y)
        if (e.type !== 'touchcancel' && !target.closest('[data-ui]') && dur < 250 && moved < 12) {
          fireTapOnCanvas(t.clientX, t.clientY) // single tap = interact
        }
      }
    }

    window.addEventListener('touchstart', onStart, { passive: true })
    window.addEventListener('touchmove', onMove, { passive: true })
    window.addEventListener('touchend', onEnd, { passive: true })
    window.addEventListener('touchcancel', onEnd, { passive: true })
    const reset = () => {
      movement.reset()
      syncStick()
      lookId = null
      pinch.clear()
      lookDelta.current = { dx: 0, dy: 0 }
    }
    const onVisibility = () => { if (document.hidden) reset() }
    window.addEventListener('blur', reset)
    document.addEventListener('visibilitychange', onVisibility)
    return () => {
      window.removeEventListener('touchstart', onStart)
      window.removeEventListener('touchmove', onMove)
      window.removeEventListener('touchend', onEnd)
      window.removeEventListener('touchcancel', onEnd)
      window.removeEventListener('blur', reset)
      document.removeEventListener('visibilitychange', onVisibility)
      reset()
    }
  }, [lookDelta, fovRef, syncStick])

  const releasePad = (e: React.PointerEvent<HTMLDivElement>) => {
    if (stick.current.end(`pointer:${e.pointerId}`)) syncStick()
  }

  if (!showPad) return null
  return (
    <div
      ref={pad}
      data-ui
      data-movement-pad
      data-active="false"
      role="group"
      aria-label={label}
      title={label}
      className="absolute bottom-[max(1.5rem,env(safe-area-inset-bottom))] left-[max(1.5rem,env(safe-area-inset-left))] z-30 flex h-32 w-32 touch-none items-center justify-center rounded-full border border-[#f5e6bd]/60 bg-[#0d1530]/45 text-[#f5e6bd] opacity-75 transition-opacity data-[active=true]:opacity-100"
      onPointerDown={(e) => {
        if (e.button !== 0) return
        const rect = e.currentTarget.getBoundingClientRect()
        const id = `pointer:${e.pointerId}`
        if (!stick.current.start(id, { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 }, 40)) return
        e.preventDefault()
        e.currentTarget.setPointerCapture(e.pointerId)
        stick.current.move(id, { x: e.clientX, y: e.clientY })
        syncStick()
      }}
      onPointerMove={(e) => {
        if (stick.current.move(`pointer:${e.pointerId}`, { x: e.clientX, y: e.clientY })) syncStick()
      }}
      onPointerUp={releasePad}
      onPointerCancel={releasePad}
      onLostPointerCapture={releasePad}
    >
      <div aria-hidden="true" className="pointer-events-none absolute inset-3 rounded-full border border-[#f5e6bd]/15" />
      <span aria-hidden="true" className="pointer-events-none absolute top-1.5 text-xs opacity-70">↑</span>
      <span aria-hidden="true" className="pointer-events-none absolute bottom-1.5 text-xs opacity-70">↓</span>
      <span aria-hidden="true" className="pointer-events-none absolute left-2 text-xs opacity-70">←</span>
      <span aria-hidden="true" className="pointer-events-none absolute right-2 text-xs opacity-70">→</span>
      <div ref={knob} aria-hidden="true" className="pointer-events-none h-12 w-12 rounded-full border border-[#f5e6bd]/70 bg-[#f5e6bd]/20 shadow-[0_2px_12px_rgba(0,0,0,0.15)]" />
    </div>
  )
}

export default function App() {
  const [started, setStarted] = useState(() => new URLSearchParams(window.location.search).has('autostart'))
  const [paused, setPaused] = useState(false)
  const initNight = typeof window !== 'undefined' && new URLSearchParams(window.location.search).has('night')
  const initDawn = typeof window !== 'undefined' && new URLSearchParams(window.location.search).has('dawn')
  const [skyMode, setSkyMode] = useState<'dawn' | 'day' | 'dusk' | 'night'>(initNight ? 'night' : initDawn ? 'dawn' : 'day')
  const [toast, setToast] = useState<string | null>(null)
  const modeRef = useRef({ dawn: initDawn ? 1 : 0, dusk: 0, night: initNight ? 1 : 0 })
  const gust = useRef({ origin: [0, 0] as [number, number], time: 0 })
  const burstSignal = useRef({ t: 0, pos: [0, 14, 0] as [number, number, number] })
  const joystick = useRef({ x: 0, y: 0 })
  const lookDelta = useRef({ dx: 0, dy: 0 })
  const flyLatch = useRef({ fwd: 0, strafe: 0 }) // continuous-flying latched direction
  const [chatOpen, setChatOpen] = useState(false)
  const chatViewport = useChatViewport(chatOpen)
  const verticalInput = useRef(new HeldDirection())
  const [chatText, setChatText] = useState('')
  const [bubble, setBubble] = useState<string | null>(null)
  const bubbleTimer = useRef<number | undefined>(undefined)
  const heightRef = useRef(DEFAULT_H)
  const fovRef = useRef(70)
  const dimRef = useRef<[number, number, number]>([1, 1, 1])
  const toastTimer = useRef<number | undefined>(undefined)
  const presenceRef = useRef<PresenceState>({ x: 0, y: DEFAULT_H, z: 10, yaw: 0 })
  // handholding: remote-bird groups (lifted from RemoteBirds) + "I'm being led"
  // flag shared with PlayerControls so the guide's pulls never fight input
  const birdRefs = useRef(new Map<string, THREE.Group>())
  const ledRef = useRef(false)
  const leadYawRef = useRef(0) // the guide's heading while handholding
  const moveRef = useRef(0) // flight effort 0..1 — drives the wing flap
  // perching: target post/shrub + settled flag (settled = sitting, folded wings)
  const [perch, setPerch] = useState<PerchPoint | null>(null)
  const [perched, setPerched] = useState(false)
  const perchedRef = useRef(false)
  const [spawnTick, setSpawnTick] = useState(0) // bump = teleport to spawn (joining a friend)
  // locate & warp: face a friend, then a second tap within 10s offers the warp
  const faceRef = useRef<{ x: number; z: number } | null>(null)
  const warpRef = useRef<{ x: number; z: number } | null>(null)
  const locateStamp = useRef<{ id: string; at: number } | null>(null)
  const [warpAsk, setWarpAsk] = useState<RemotePlayer | null>(null)
  // block list — mine alone, kept on this device (the blocker's vision)
  const [blocked, setBlocked] = useState<Set<string>>(
    () => new Set(JSON.parse(localStorage.getItem('wheatfield-blocked') ?? '[]') as string[])
  )
  const toggleBlock = useCallback((id: string) => {
    setBlocked((cur) => {
      const next = new Set(cur)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      localStorage.setItem('wheatfield-blocked', JSON.stringify([...next]))
      return next
    })
  }, [])
  const perchMarkersRef = useRef<PerchMarker[]>([]) // floating perch icons
  // lifted presence bookkeeping: latest poll (bird picking) + per-player
  // heartbeat freshness (LeadFollower's ghost-guide detector)
  const remotePlayersRef = useRef<RemotePlayer[]>([])
  const freshnessRef = useRef(new Map<string, [number, number]>())
  const [lang, setLangState] = useState<Lang>(() => detectLang())
  const [langPageOpen, setLangPageOpen] = useState(() => new URLSearchParams(window.location.search).has('langtest'))
  const [howToOpen, setHowToOpen] = useState(false)
  const [audioMix, setAudioMix] = useState(() => audio.getMix())
  const [mapsPageOpen, setMapsPageOpen] = useState(() => new URLSearchParams(window.location.search).has('maps'))
  const [friendsPageOpen, setFriendsPageOpen] = useState(false)
  const [settingsOpen, setSettingsOpen] = useState(false)
  // ---- the nest: crystal, home menu, and what you've gathered ----
  const [nestMenuOpen, setNestMenuOpen] = useState(false)
  const [decorMode, setDecorMode] = useState(false)
  const [crystalNear, setCrystalNear] = useState(false)
  const [nestPublic, setNestPublicState] = useState(() => localStorage.getItem('nest-public') === '1')
  type DecorPlacement = { pos: [number, number, number]; quat: [number, number, number, number] }
  const [decor, setDecor] = useState<DecorPlacement[]>(() => {
    try { return JSON.parse(localStorage.getItem('nest-decor') ?? '[]') } catch { return [] }
  })
  const [ghost, setGhost] = useState<DecorPlacement | null>(null)
  const bowlProxyRef = useRef<THREE.Mesh>(null)
  const placedFlowersRef = useRef<THREE.Group>(null)
  const cameraRef = useRef<THREE.Camera | null>(null)
  // pointer lock: on = mouse captured for looking (default) · off = drag to look
  const [pointerLock, setPointerLockState] = useState(
    () => localStorage.getItem('wheatfield-pointer-lock') !== '0'
  )
  // continuous flying: the bird glides forward on its own, S / pull back to hover
  const [continuousFly, setContinuousFlyState] = useState(
    () => localStorage.getItem('wheatfield-continuous-fly') === '1'
  )
  const setPointerLock = (v: boolean) => {
    setPointerLockState(v)
    localStorage.setItem('wheatfield-pointer-lock', v ? '1' : '0')
  }
  const setContinuousFly = (v: boolean) => {
    setContinuousFlyState(v)
    localStorage.setItem('wheatfield-continuous-fly', v ? '1' : '0')
    if (!v) flyLatch.current = { fwd: 0, strafe: 0 } // kill any latched motion
  }
  const [map, setMapState] = useState<MapId>(() => {
    // debug: ?map=auvers forces a painting (used by screenshot tests)
    const q = new URLSearchParams(window.location.search).get('map')
    if (q === 'nest' || q === 'auvers' || q === 'wheatfield' || q === 'crowfield') return q
    return detectMap()
  })
  const setMap = (m: MapId) => {
    setMapState(m)
    saveMap(m)
    if (m !== 'nest' && skyModeRef.current === 'dawn') {
      setSkyMode('day')
      modeRef.current = { dawn: 0, dusk: 0, night: 0 }
    }
  }
  const mapRef = useRef(map) // fresh map id inside the friend-poll closure
  mapRef.current = map
  // ---- friendship system ----
  // debug: ?friendmenu opens the friend menu against a mock player and seeds
  // mock friends so the perched birds show up (screenshot tests)
  const demoFriendMenu = useMemo(() => new URLSearchParams(window.location.search).has('friendmenu'), [])
  const [friendTarget, setFriendTarget] = useState<RemotePlayer | null>(() =>
    demoFriendMenu
      ? { id: 'demo-traveler-000', x: 0, y: 2, z: 0, yaw: 0, bubble: null, bubbleAt: null, updatedAt: Date.now(), sitting: false }
      : null
  )
  const [friends, setFriends] = useState<FriendEntry[]>(() =>
    demoFriendMenu
      ? [
          { id: 'demo-traveler-000', name: '金色云雀' },
          { id: 'demo-friend-001', name: 'Amber Lark' },
          { id: 'demo-friend-002', name: '麦田小麻雀' },
        ]
      : []
  )
  const [pendingOut, setPendingOut] = useState<Record<string, number>>({}) // id -> sent at (ms)
  const [friendConfirm, setFriendConfirm] = useState<null | { kind: 'out' | 'in' | 'leadOut' | 'leadIn'; otherId: string }>(null)
  const [namingQueue, setNamingQueue] = useState<{ friendId: string; current: string }[]>([])
  const [nameInput, setNameInput] = useState('')
  // handholding: who I'm guiding / who's guiding me, plus outgoing lead requests
  const [lead, setLead] = useState<{ leading: string | null; ledBy: string | null } | null>(null)
  const [leadPendingOut, setLeadPendingOut] = useState<Record<string, number>>({})
  const seenIncoming = useRef(new Map<string, number>()) // from -> latest request ts we've noticed
  const answeredReqs = useRef(new Map<string, number>()) // from -> when we answered (for re-requests)
  const seenIncomingLead = useRef(new Map<string, number>())
  const answeredLeads = useRef(new Map<string, number>())
  // Each painting has its own soundtrack and ambient sounds.
  useEffect(() => {
    audio.setMap(map)
  }, [map])
  // switching paintings lifts you off the old painting's perch — its
  // coordinates mean nothing in the new field
  useEffect(() => {
    setPerch(null)
  }, [map])
  // perched: any steering key hops off the post; a lead offer lifts you off too
  useEffect(() => {
    if (!perch) return
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName
      if (tag === 'INPUT' || tag === 'TEXTAREA') return
      if (['KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyZ', 'KeyQ', 'ArrowUp', 'ArrowDown'].includes(e.code)) {
        setPerch(null)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [perch])
  useEffect(() => {
    if (lead?.ledBy && perch) setPerch(null) // holding hands beats sitting still
  }, [lead, perch])
  const hasTouch = useTouchDevice()
  const t = (k: LangKey) => DICT[lang][k] ?? DICT.en[k]
  const cjk = isCjk(lang)
  const setLang = (l: Lang) => {
    setLangState(l)
    localStorage.setItem('wheatfield-lang', l)
  }

  const showToast = useCallback((msg: string) => {
    setToast(msg)
    window.clearTimeout(toastTimer.current)
    toastTimer.current = window.setTimeout(() => setToast(null), 2600)
  }, [])

  // stable identity — PlayerControls' lock effect depends on it, and a fresh
  // closure per render would re-arm gesture-less lock requests in a loop
  const notifyLockFallback = useCallback(() => {
    showToast(DICT[lang].toastLockFallback ?? DICT.en.toastLockFallback)
  }, [lang, showToast])


  // ---- friendship polling + handlers ----
  const friendNames = useMemo(() => Object.fromEntries(friends.map((f) => [f.id, f.name])), [friends])
  const naming = namingQueue[0] ?? null

  // prefill the naming input whenever a new naming dialog reaches the front
  useEffect(() => {
    if (naming) setNameInput(naming.current)
  }, [naming?.friendId]) // eslint-disable-line react-hooks/exhaustive-deps

  // t is rebuilt every render — keep it in a ref so the poll effect below
  // doesn't tear down and re-fire on every state update (that loop once
  // hammered friendPoll until the server's rate limiter kicked in and
  // started returning empty results for EVERYONE on this ip+id)
  const tRef = useRef(t)
  tRef.current = t

  useEffect(() => {
    if (!started) return
    let alive = true
    const id = getPlayerId()
    const tick = async () => {
      try {
        const r = await apiFriendPoll(id)
        if (!alive) return
        // skip the re-render when nothing changed (identity-stable update)
        // (demo mode keeps its seeded mock friends instead)
        if (!demoFriendMenu)
          setFriends((cur) =>
            cur.length === r.friends.length &&
            cur.every((f, i) => f.id === r.friends[i].id && f.name === r.friends[i].name)
              ? cur
              : r.friends
          )
        // drop outgoing requests older than the server-side TTL (60s)
        const now = Date.now()
        setPendingOut((p) => {
          const next = Object.fromEntries(Object.entries(p).filter(([, at]) => now - at < 60000))
          return Object.keys(next).length === Object.keys(p).length ? p : next
        })
        setLeadPendingOut((p) => {
          const next = Object.fromEntries(Object.entries(p).filter(([, at]) => now - at < 60000))
          return Object.keys(next).length === Object.keys(p).length ? p : next
        })
        // a request we sent was accepted — celebrate + offer naming
        if (r.accepted.length > 0) {
          audio.playReceive()
          showToast(tRef.current('friendNowFriends'))
          setNamingQueue((q) => [...q, ...r.accepted.map((a) => ({ friendId: a.with, current: a.name }))])
          setPendingOut((p) => {
            const next = { ...p }
            for (const a of r.accepted) delete next[a.with]
            return next
          })
        }
        // handholding: link established / current link state
        if (r.leadAccepted.length > 0) {
          audio.playReceive()
          showToast(tRef.current('leadNowLeading'))
          setLeadPendingOut((p) => {
            const next = { ...p }
            for (const a of r.leadAccepted) delete next[a.with]
            return next
          })
        }
        setLead((cur) => {
          const same =
            (cur?.leading ?? null) === (r.lead?.leading ?? null) &&
            (cur?.ledBy ?? null) === (r.lead?.ledBy ?? null)
          return same ? cur : r.lead
        })
        // handholding: a led player follows their guide across paintings —
        // the poll carries the partner's current map, so when it changes we
        // switch too (LeadFollower then snaps to the guide's bird)
        if (r.lead?.ledBy && r.leadMap && r.leadMap !== mapRef.current) {
          if (r.leadMap === 'nest' || r.leadMap === 'wheatfield' || r.leadMap === 'auvers' || r.leadMap === 'crowfield') {
            mapRef.current = r.leadMap
            setMap(r.leadMap)
            showToast(tRef.current('leadFollowMap'))
          }
        }
        // incoming lead requests — chirp once per fresh request
        for (const inc of r.incomingLead) {
          const last = seenIncomingLead.current.get(inc.from) ?? 0
          if (inc.at > last) {
            seenIncomingLead.current.set(inc.from, inc.at)
            if (inc.at > (answeredLeads.current.get(inc.from) ?? 0)) audio.playReceive()
          }
        }
        setFriendConfirm((cur) => {
          if (cur) return cur
          const fresh = r.incomingLead.find((i) => i.at > (answeredLeads.current.get(i.from) ?? 0))
          return fresh ? { kind: 'leadIn', otherId: fresh.from } : cur
        })
        // incoming requests — chirp once per fresh request, show one at a time
        for (const inc of r.incoming) {
          const last = seenIncoming.current.get(inc.from) ?? 0
          if (inc.at > last) {
            seenIncoming.current.set(inc.from, inc.at)
            if (inc.at > (answeredReqs.current.get(inc.from) ?? 0)) audio.playReceive()
          }
        }
        setFriendConfirm((cur) => {
          if (cur) return cur
          const fresh = r.incoming.find((i) => i.at > (answeredReqs.current.get(i.from) ?? 0))
          return fresh ? { kind: 'in', otherId: fresh.from } : cur
        })
      } catch {
        /* a missed friend poll just means updates arrive a beat later */
      }
    }
    tick()
    const t2 = window.setInterval(tick, 1500)
    return () => {
      alive = false
      window.clearInterval(t2)
    }
  }, [started, showToast, demoFriendMenu])

  const sendFriendReq = useCallback(
    async (to: string) => {
      setFriendConfirm(null)
      try {
        const r = await apiFriendReq(getPlayerId(), to)
        if (r.ok) {
          setPendingOut((p) => ({ ...p, [to]: Date.now() }))
          audio.playSend()
          showToast(t('friendRequestSent'))
        } else if (r.reason === 'friends') {
          showToast(t('friendAlready'))
        } else if (r.reason === 'limited') {
          showToast(t('toastSlowDown'))
        }
      } catch {
        showToast(t('toastNetErr'))
      }
    },
    [showToast, t]
  )

  const answerFriendReq = useCallback(async (accept: boolean) => {
    setFriendConfirm((cur) => {
      if (cur?.kind === 'in') {
        answeredReqs.current.set(cur.otherId, Date.now())
        apiFriendAnswer(getPlayerId(), cur.otherId, accept).catch(() => {})
        if (accept) audio.playSend()
      }
      return null
    })
  }, [])

  const sendLeadReq = useCallback(
    async (to: string) => {
      setFriendConfirm(null)
      try {
        const r = await apiLeadReq(getPlayerId(), to)
        if (r.ok) {
          setLeadPendingOut((p) => ({ ...p, [to]: Date.now() }))
          audio.playSend()
          showToast(t('friendRequestSent'))
        } else if (r.reason === 'notFriends') {
          showToast(t('friendLocked'))
        } else if (r.reason === 'limited') {
          showToast(t('toastSlowDown'))
        }
      } catch {
        showToast(t('toastNetErr'))
      }
    },
    [showToast, t]
  )

  const answerLeadReq = useCallback(async (accept: boolean) => {
    setFriendConfirm((cur) => {
      if (cur?.kind === 'leadIn') {
        answeredLeads.current.set(cur.otherId, Date.now())
        apiLeadAnswer(getPlayerId(), cur.otherId, accept).catch(() => {})
        if (accept) audio.playSend()
      }
      return null
    })
  }, [])

  const releaseLead = useCallback(async () => {
    setLead(null) // optimistic — the poll resyncs if the server disagrees
    try {
      await apiLeadRelease(getPlayerId())
      showToast(t('leadReleased'))
    } catch {
      /* the poll will restore the link if the release never landed */
    }
  }, [showToast, t])

  const closeNaming = useCallback(() => {
    setNamingQueue((q) => q.slice(1))
    setNameInput('')
  }, [])

  const saveFriendName = useCallback(async () => {
    const n = namingQueue[0]
    const name = nameInput.trim()
    closeNaming()
    if (!n || !name || name === n.current) return // empty = keep the random name
    try {
      const r = await apiFriendName(getPlayerId(), n.friendId, name)
      if (r.ok) {
        setFriends((fs) => fs.map((f) => (f.id === n.friendId ? { ...f, name } : f)))
      } else if (r.blocked) {
        showToast(t('toastBlocked'))
      }
    } catch {
      showToast(t('toastNetErr'))
    }
  }, [namingQueue, nameInput, closeNaming, showToast, t])

  // the crystal answers when you're near — the twig icon appears
  useEffect(() => {
    if (map !== 'nest' || !started || paused) {
      setCrystalNear(false)
      return
    }
    const id = window.setInterval(() => {
      const p = presenceRef.current
      setCrystalNear(Math.hypot(p.x - CRYSTAL_POS.x, p.y - CRYSTAL_POS.y, p.z - CRYSTAL_POS.z) < 2.6)
    }, 300)
    return () => window.clearInterval(id)
  }, [map, started, paused, presenceRef])

  // leaving the nest closes its menus
  useEffect(() => {
    if (map !== 'nest') {
      setNestMenuOpen(false)
      setDecorMode(false)
    }
  }, [map])

  const saveDecor = (d: { pos: [number, number, number]; quat: [number, number, number, number] }[]) => {
    localStorage.setItem('nest-decor', JSON.stringify(d))
  }

  // decorate mode: the ghost follows the pointer over the bowl; click places
  useEffect(() => {
    if (!decorMode) {
      setGhost(null)
      return
    }
    const raycaster = new THREE.Raycaster()
    const hitAt = (e: PointerEvent) => {
      const cam = cameraRef.current
      if (!cam) return null
      raycaster.setFromCamera(
        new THREE.Vector2((e.clientX / window.innerWidth) * 2 - 1, -(e.clientY / window.innerHeight) * 2 + 1),
        cam
      )
      return raycaster.intersectObject(bowlProxyRef.current!, true)[0] ?? null
    }
    const onMove = (e: PointerEvent) => {
      const hit = hitAt(e)
      if (!hit) { setGhost(null); return }
      const n = hit.face?.normal.clone() ?? new THREE.Vector3(0, 1, 0)
      const cam = cameraRef.current!
      const toCam = cam.position.clone().sub(hit.point).normalize()
      if (n.dot(toCam) < 0) n.negate()
      const align = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), n)
      setGhost({ pos: [hit.point.x, hit.point.y, hit.point.z], quat: [align.x, align.y, align.z, align.w] })
    }
    const onDown = (e: PointerEvent) => {
      if ((e.target as HTMLElement).closest('[data-ui]')) return
      // a placed flower wins the click — pick it back up
      const cam = cameraRef.current
      if (cam && placedFlowersRef.current && placedFlowersRef.current.children.length > 0) {
        raycaster.setFromCamera(
          new THREE.Vector2((e.clientX / window.innerWidth) * 2 - 1, -(e.clientY / window.innerHeight) * 2 + 1),
          cam
        )
        const hit = raycaster.intersectObjects(placedFlowersRef.current.children, true)[0]
        if (hit) {
          let idx = hit.object.userData.decorIndex as number | undefined
          let o: THREE.Object3D | null = hit.object
          while (idx === undefined && o) {
            idx = o.userData.decorIndex as number | undefined
            o = o.parent
          }
          if (idx !== undefined) {
            setDecor((d) => {
              const next = d.filter((_, i) => i !== idx)
              saveDecor(next)
              // reindex userData
              placedFlowersRef.current?.children.forEach((c, i) => { c.userData.decorIndex = i })
              return next
            })
          }
          return
        }
      }
      setGhost((g) => {
        if (!g) return null
        setDecor((d) => {
          const next = [...d, g]
          saveDecor(next)
          return next
        })
        return g // stay armed for more placements
      })
    }
    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerdown', onDown)
    return () => {
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerdown', onDown)
    }
  }, [decorMode])

  const openMenu = useCallback(() => {
    joystick.current = { x: 0, y: 0 }
    lookDelta.current = { dx: 0, dy: 0 }
    flyLatch.current = { fwd: 0, strafe: 0 }
    verticalInput.current.reset()
    setPaused(true)
    if (document.pointerLockElement) document.exitPointerLock()
  }, [])

  // Escape can be consumed by the browser. Observe a real unlock transition as
  // well as the key itself, including laptops with both a mouse and touchscreen.
  useEffect(() => {
    return watchPointerUnlock(document, () => {
      if (started && !chatOpen) openMenu()
    })
  }, [started, chatOpen, openMenu])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName
      if (tag === 'INPUT' || tag === 'TEXTAREA') return // Esc in chat cancels typing
      if (e.key !== 'Escape') return
      // the nest's own menus take priority
      if (decorMode) {
        setDecorMode(false)
        return
      }
      if (nestMenuOpen) {
        setNestMenuOpen(false)
        return
      }
      // friend UI takes priority over the pause menu
      if (naming) {
        closeNaming()
        return
      }
      if (friendConfirm) {
        if (friendConfirm.kind === 'in') answerFriendReq(false) // Esc = silent decline
        else if (friendConfirm.kind === 'leadIn') answerLeadReq(false)
        else setFriendConfirm(null)
        return
      }
      if (friendTarget) {
        setFriendTarget(null)
        return
      }
      if (started && !paused) openMenu()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [started, paused, naming, friendConfirm, friendTarget, closeNaming, answerFriendReq, answerLeadReq, openMenu])

  // turning pointer lock off while locked must actually release the mouse
  useEffect(() => {
    if (!pointerLock && document.pointerLockElement) document.exitPointerLock()
  }, [pointerLock])

  const enterPainting = () => {
    setStarted(true)
    setPaused(false)
    audio.start() // the click is the user gesture that unlocks audio
    audio.setSkyMode(skyMode === 'dawn' ? 'day' : skyMode)
    // pointer lock is requested by PlayerControls as soon as `started` flips —
    // the click's transient activation is still valid, and having a single place
    // that requests the lock avoids double-request races
    if (window.matchMedia('(pointer: coarse)').matches) {
      // Use the available screen while allowing either portrait or landscape.
      ;(async () => {
        try {
          await document.documentElement.requestFullscreen?.()
          screen.orientation?.unlock?.()
        } catch {
          /* Fullscreen is optional; both orientations work in the browser too. */
        }
      })()
    }
  }

  const menuOpen = !started || paused

  useEffect(() => {
    if (!chatOpen) return
    joystick.current = { x: 0, y: 0 }
    lookDelta.current = { dx: 0, dy: 0 }
    flyLatch.current = { fwd: 0, strafe: 0 }
    verticalInput.current.reset()
    if (document.pointerLockElement) document.exitPointerLock()
  }, [chatOpen])

  // Enter opens the chat box; ESC closes it
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!started || paused) return
      if (e.defaultPrevented || (e.target as HTMLElement)?.closest?.('button, input, textarea, [contenteditable="true"]')) return
      if (e.key === 'Enter' && !chatOpen) {
        e.preventDefault()
        setChatText('')
        setChatOpen(true)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [started, paused, chatOpen])

  const sendChat = async () => {
    const text = chatText.trim()
    setChatOpen(false)
    if (!text) return // empty = just cancel
    // server moderates first — blocked words never become a bubble
    try {
      const res = await apiSay(getPlayerId(), text)
      if (res.blocked) {
        showToast(t('toastBlocked'))
        return
      }
      if (res.limited) {
        showToast(t('toastSlowDown'))
        return
      }
    } catch (err) {
      console.error('[wheatfield] say failed:', err)
      // distinguish "backend not up yet" from a specific server error
      let hint = ''
      try {
        const r = await fetch('/api/trpc/ping', { cache: 'no-store' })
        hint = r.ok ? (err instanceof Error ? err.message.slice(0, 60) : 'unknown') : `server ${r.status}`
      } catch {
        hint = 'server unreachable'
      }
      showToast(`${t('toastNetErr')} · ${hint}`)
      return
    }
    setBubble(text)
    audio.playSend()
    window.clearTimeout(bubbleTimer.current)
    bubbleTimer.current = window.setTimeout(() => setBubble(null), 20000)
  }

  // the nest's sky turns on its own — dawn/day/dusk/night each linger 30 minutes,
  // no tapping the sun like in the paintings
  const skyModeRef = useRef(skyMode)
  skyModeRef.current = skyMode
  const cycleSky = () => {
    const prev = skyModeRef.current
    const inNest = mapRef.current === 'nest'
    const next: 'dawn' | 'day' | 'dusk' | 'night' = inNest
      ? prev === 'dawn' ? 'day' : prev === 'day' ? 'dusk' : prev === 'dusk' ? 'night' : 'dawn'
      : prev === 'day' ? 'dusk' : prev === 'dusk' ? 'night' : 'day'
    setSkyMode(next)
    audio.setSkyMode(next === 'dawn' ? 'day' : next)
    modeRef.current = {
      dawn: next === 'dawn' ? 1 : 0,
      dusk: next === 'dusk' ? 1 : 0,
      night: next === 'night' ? 1 : 0,
    }
    showToast(
      next === 'dawn'
        ? t('toastDawnNest')
        : next === 'dusk'
          ? t(inNest ? 'toastDuskNest' : 'toastDusk')
          : next === 'night'
            ? t(inNest ? 'toastNightNest' : 'toastNight')
            : t(inNest ? 'toastDayNest' : 'toastDay')
    )
  }
  const cycleSkyRef = useRef(cycleSky)
  cycleSkyRef.current = cycleSky

  const SKY_PERIOD_MS = 30 * 60 * 1000 // half an hour per mood, then the sky turns
  useEffect(() => {
    if (!started || map !== 'nest') return
    const i = window.setInterval(() => cycleSkyRef.current(), SKY_PERIOD_MS)
    return () => window.clearInterval(i)
  }, [started, map])

  const MODE_KEY = { dawn: 'modeDawn', day: 'modeDay', dusk: 'modeDusk', night: 'modeNight' } as const
  const NEXT_MODE = { dawn: 'day', day: 'dusk', dusk: 'night', night: 'day' } as const
  const badgeMode = map === 'nest'
    ? t('badgeModeNest').replace('{mode}', t(MODE_KEY[skyMode]))
    : t('badgeMode')
        .replace('{mode}', t(MODE_KEY[skyMode]))
        .replace('{next}', t(MODE_KEY[NEXT_MODE[skyMode]]))

  // scene lighting per sky mode (dim = multiplier for the custom ground/wheat shaders)
  const paintingMode = skyMode === 'dawn' ? 'day' : skyMode
  const NEST_HEMI = {
    dawn: { sky: '#f6f9fb', gnd: '#c8cec8', i: 1.1 },
    day: { sky: '#eaf4ff', gnd: '#4a5a40', i: 1.25 },
    dusk: { sky: '#ffb98a', gnd: '#7a4030', i: 1.0 },
    night: { sky: '#a8bce0', gnd: '#3a4460', i: 0.7 },
  }[skyMode]
  const LIGHTING = map === 'nest'
    ? {
        // Kimi's Aviary moods — misty dawn, luminous day, molten dusk, royal night
        dawn: { amb: ['#f6f9fb', 1.1], d1: ['#f2f4f0', 1.1], d2: ['#dce6f2', 0.55], fog: '#e8eef2', dim: [1, 1, 1] },
        day: { amb: ['#eaf4ff', 1.25], d1: ['#fff4d6', 1.6], d2: ['#b8d4f0', 0.55], fog: '#cfe0ee', dim: [1, 1, 1] },
        dusk: { amb: ['#ffb98a', 1.0], d1: ['#ff9860', 1.5], d2: ['#d07090', 0.4], fog: '#e8a878', dim: [0.9, 0.8, 0.75] },
        night: { amb: ['#a8bce0', 0.7], d1: ['#b8c8e8', 0.8], d2: ['#7fa8e0', 0.35], fog: '#0e2048', dim: [0.4, 0.45, 0.65] },
      }[skyMode] as { amb: [string, number]; d1: [string, number]; d2: [string, number]; fog: string; dim: [number, number, number] }
    : {
        day: { amb: ['#fff4d6', 1.15], d1: ['#ffe9b0', 1.4], d2: ['#7fa8e0', 0.5], fog: '#8fb3d9', dim: [1, 1, 1] },
        dusk: { amb: ['#ffd9b0', 0.8], d1: ['#ffb070', 0.9], d2: ['#7f7fd0', 0.4], fog: '#a087a8', dim: [0.8, 0.72, 0.72] },
        night: { amb: ['#8090c0', 0.45], d1: ['#8fa0d8', 0.35], d2: ['#405080', 0.3], fog: '#1c2848', dim: [0.3, 0.38, 0.6] },
      }[paintingMode] as { amb: [string, number]; d1: [string, number]; d2: [string, number]; fog: string; dim: [number, number, number] }
  dimRef.current = LIGHTING.dim

  // The storm's mist reaches the foreground too. Starting its fade behind
  // the camera gives nearby wheat/ground a light veil; the long fade keeps
  // distant hills visible. The sky uses this same color for its own haze.
  const fogColor = map === 'crowfield'
    ? { day: '#c3cede', dusk: '#9b92b8', night: '#1e2a44' }[paintingMode]
    : LIGHTING.fog
  const fogNear = map === 'crowfield' ? -90 : map === 'nest' ? (skyMode === 'dawn' ? 2 : 11) : 90
  const fogFar = map === 'crowfield'
    ? 280
    : map === 'nest'
      ? { dawn: 56, day: 170, dusk: 142, night: 148 }[skyMode]
      : 320

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-[#101a33] font-serif">
      <div ref={chatViewport.scene} data-scene-viewport className="fixed left-0 top-0 h-full w-full">
        <Canvas
          camera={{ fov: 70, near: 0.1, far: 900, position: [0, DEFAULT_H, 10] }}
          dpr={[1, 1.75]} // cap retina render scale — full-dpr fills 4x pixels for no visible gain
          onCreated={({ gl, camera }) => {
            gl.setClearColor('#101a33')
            cameraRef.current = camera
          }}
        >
          {map === 'nest' && skyMode === 'dawn' ? (
            <fogExp2 attach="fog" args={[fogColor, 0.036]} />
          ) : (
            <fog attach="fog" args={[fogColor, fogNear, fogFar]} />
          )}
          {map === 'nest' ? (
            <hemisphereLight args={[NEST_HEMI.sky, NEST_HEMI.gnd, NEST_HEMI.i]} />
          ) : (
            <ambientLight intensity={LIGHTING.amb[1]} color={LIGHTING.amb[0]} />
          )}
          <directionalLight position={[40, 60, -50]} intensity={LIGHTING.d1[1]} color={LIGHTING.d1[0]} />
          <directionalLight position={[-30, 40, 60]} intensity={LIGHTING.d2[1]} color={LIGHTING.d2[0]} />

          {map === 'nest' ? <NestSky modeRef={modeRef} /> : <VanGoghSky modeRef={modeRef} onSunClick={cycleSky} map={map} />}
          <group key={map}>
            {map === 'nest' ? (
              <>
                <NestBowl />
                <NestTree mood={skyMode} />
                <NestCrystal />
                {/* invisible bowl proxy — placement raycasts hit this */}
                <group ref={bowlProxyRef}>
                  <mesh visible={false} position={[0, (RIM_Y + CUP_Y) / 2, 0]}>
                    <cylinderGeometry args={[RIM_R - 0.1, BASE_R, RIM_Y - CUP_Y, 28, 1, true]} />
                    <meshBasicMaterial side={THREE.DoubleSide} />
                  </mesh>
                  <mesh visible={false} rotation-x={-Math.PI / 2} position={[0, CUP_Y - 0.03, 0]}>
                    <circleGeometry args={[FLOOR_R, 24]} />
                    <meshBasicMaterial side={THREE.DoubleSide} />
                  </mesh>
                </group>
                {/* the flowers you've gathered */}
                <group ref={placedFlowersRef}>
                  {decor.map((d, i) => (
                    <group key={i} position={d.pos} quaternion={d.quat} userData={{ decorIndex: i }}>
                      <NestFlower />
                    </group>
                  ))}
                </group>
                {ghost && (
                  <group position={ghost.pos} quaternion={ghost.quat}>
                    <NestFlower ghost />
                  </group>
                )}
              </>
            ) : (
              <>
                <Ground dimRef={dimRef} map={map} />
                <WheatField
                  gust={gust.current}
                  dimRef={dimRef}
                  map={map}
                  onClickWheat={(x, z) => {
                    gust.current = { origin: [x, z], time: performance.now() }
                    audio.gust()
                    showToast(t('toastWind'))
                  }}
                />
                {map === 'wheatfield' ? (
                  <>
                    <CypressTrees
                      onBurst={(pos) => {
                        burstSignal.current = { t: performance.now(), pos }
                        audio.sparrowBurst()
                        showToast(t('toastSparrows'))
                      }}
                    />
                    <HillsAndVillage />
                    <Fences map={map} />
                  </>
                ) : map === 'auvers' ? (
                  <>
                    <Hedges />
                    <Meadows />
                  </>
                ) : (
                  // the crow painting has no village, cypress or hedges — just the
                  // field, the three roads and the storm. A ring of boulders marks
                  // the field's rim (perch spots), and where the middle road dies:
                  // the painter's hat and tools. Rain that never stops.
                  <>
                    <Boulders />
                    <Mountains />
                    <Memorial />
                    <Rain />
                  </>
                )}
              </>
            )}
          </group>
          <Sparrows burstSignal={burstSignal.current} modeRef={modeRef} crow={map === 'crowfield'} />
          <BirdAvatar
            bubble={bubble}
            presenceRef={presenceRef}
            moveRef={moveRef}
            perchedAt={perched ? perch : null}
            onTap={
              hasTouch
                ? () => {
                    if (chatOpen) return
                    setChatText('')
                    setChatOpen(true)
                  }
                : undefined
            }
          />
          <RemoteBirds
            started={started}
            map={map}
            friendNames={friendNames}
            birdRefs={birdRefs}
            playersRef={remotePlayersRef}
            freshnessRef={freshnessRef}
            blocked={blocked}
            onSelect={(p) => {
              if (chatOpen) setChatOpen(false)
              setFriendTarget(p)
            }}
          />
          <PlayerControls
            joystick={joystick}
            lookDelta={lookDelta}
            started={started}
            paused={paused || chatOpen}
            heightRef={heightRef}
            verticalInput={verticalInput}
            fovRef={fovRef}
            map={map}
            pointerLock={pointerLock}
            continuousFly={continuousFly}
            flyLatch={flyLatch}
            ledRef={ledRef}
            perchedRef={perchedRef}
            leadYawRef={leadYawRef}
            moveRef={moveRef}
            spawnTick={spawnTick}
            faceRef={faceRef}
            warpRef={warpRef}
            onLockFallback={notifyLockFallback}
          />
          <LeadFollower
            paused={paused || chatOpen}
            ledBy={lead?.ledBy ?? null}
            map={map}
            birdRefs={birdRefs}
            freshnessRef={freshnessRef}
            heightRef={heightRef}
            ledRef={ledRef}
            leadYawRef={leadYawRef}
            moveRef={moveRef}
            onGuideGone={() => showToast(tRef.current('leadPartnerGone'))}
          />
          <PerchController
            perch={perch}
            map={map}
            paused={!started || paused || chatOpen || decorMode}
            presenceRef={presenceRef}
            heightRef={heightRef}
            perchedRef={perchedRef}
            ledRef={ledRef}
            joystick={joystick}
            birdRefs={birdRefs}
            markersRef={perchMarkersRef}
            onPerch={(p) => {
              setPerch(p)
              showToast(t('toastPerched'))
            }}
            onSettled={setPerched}
            onTakeoff={() => setPerch(null)}
          />
          <AudioMotion />
        </Canvas>

        {/* crosshair */}
        {started && !paused && (
          <div className="pointer-events-none absolute left-1/2 top-1/2 z-10 -ml-1.5 -mt-1.5 h-3 w-3 rounded-full border border-white/70 bg-white/20" />
        )}

        {started && !paused && (
          <button
            data-ui
            type="button"
            onClick={openMenu}
            aria-label={t('openMenu')}
            title={t('openMenu')}
            className="absolute left-[max(1.25rem,env(safe-area-inset-left))] top-[max(1.25rem,env(safe-area-inset-top))] z-30 flex h-12 w-12 touch-manipulation items-center justify-center rounded-full border border-[#f5e6bd]/40 bg-[#0d1530]/40 text-[#f5e6bd] backdrop-blur-sm transition-colors hover:bg-[#f5e6bd]/15 active:bg-[#f5e6bd]/25 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#f5e6bd]"
          >
            <Menu size={22} strokeWidth={1.7} className="pointer-events-none" aria-hidden="true" />
          </button>
        )}

        {/* clickable floating perch icons above nearby posts in paintings */}
        {started && !paused && !chatOpen && !perch && !perched && (
          <PerchMarkers
            markersRef={perchMarkersRef}
            label={t('perchBtn')}
            onPick={(p) => {
              setPerch(p)
              showToast(t('toastPerched'))
            }}
          />
        )}

        {/* the crystal's twig icon — appears only when your bird stands by it */}
        {map === 'nest' && started && !paused && !chatOpen && crystalNear && !nestMenuOpen && (
          <button
            data-ui
            onClick={() => setNestMenuOpen(true)}
            aria-label={t('nestOpen')}
            title={t('nestOpen')}
            className="absolute bottom-5 left-1/2 z-10 flex h-11 w-11 -translate-x-1/2 items-center justify-center rounded-full border border-[#f5e6bd] bg-[#f5e6bd]/25 text-[#f5e6bd] shadow-[0_0_14px_rgba(245,230,189,0.35)] transition-all"
          >
            <svg width="22" height="22" viewBox="0 0 48 48" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              <path d="M11 41 Q19 32 23 22 Q26 13 33 8" />
              <path d="M21 26 Q27 23 33 26" />
              <path d="M33 8 Q41 5 43 13 Q39 17 34 14 Q32 11 33 8 Z" fill="currentColor" stroke="none" />
            </svg>
          </button>
        )}

        {/* your nest — the crystal's panel */}
        {map === 'nest' && nestMenuOpen && (
          <div
            data-ui
            className="absolute bottom-0 right-0 top-0 z-40 flex w-72 flex-col border-l border-[#f5e6bd]/30 bg-[#0d1530]/80 px-6 py-7 text-[#f5e6bd] backdrop-blur-md"
          >
            <h2 className="mb-6 text-sm tracking-[0.25em]">{t('nestTitle')}</h2>
            <div className="flex items-center justify-between gap-3 border-t border-[#f5e6bd]/15 py-3.5 text-sm">
              <div>
                {t('nestPublic')}
                <div className="mt-0.5 text-xs text-[#d8c48a]/70">{t('nestPublicHint')}</div>
              </div>
              <button
                data-ui
                role="switch"
                aria-checked={nestPublic}
                onClick={() => {
                  const v = !nestPublic
                  setNestPublicState(v)
                  localStorage.setItem('nest-public', v ? '1' : '0')
                }}
                className={`relative h-6 w-11 shrink-0 rounded-full border transition-colors ${
                  nestPublic ? 'border-[#f5e6bd] bg-[#e8c46a]/45' : 'border-[#f5e6bd]/40 bg-white/10'
                }`}
              >
                <span
                  className={`absolute top-[3px] h-[18px] w-[18px] rounded-full bg-[#f5e6bd] transition-transform ${
                    nestPublic ? 'translate-x-[20px]' : 'translate-x-[3px]'
                  }`}
                />
              </button>
            </div>
            <div className="flex items-center justify-between gap-3 border-t border-[#f5e6bd]/15 py-3.5 text-sm">
              <div>
                {t('nestDecorate')}
                <div className="mt-0.5 text-xs text-[#d8c48a]/70">{t('nestDecorateHint')}</div>
              </div>
              <button
                data-ui
                onClick={() => {
                  setNestMenuOpen(false)
                  setDecorMode(true)
                }}
                className="rounded-full border border-[#f5e6bd]/50 px-4 py-2 text-[#f5e6bd] transition-colors hover:bg-[#f5e6bd]/15"
              >
                ✿
              </button>
            </div>
            <div className="flex items-center justify-between gap-3 border-t border-[#f5e6bd]/15 py-3.5 text-sm">
              <div>{t('nestClose')}</div>
              <button
                data-ui
                onClick={() => setNestMenuOpen(false)}
                className="rounded-full border border-[#f5e6bd]/50 px-4 py-2 text-[#f5e6bd] transition-colors hover:bg-[#f5e6bd]/15"
              >
                ×
              </button>
            </div>
          </div>
        )}

        {/* decorate tray — click the flower, then click the nest to place it */}
        {map === 'nest' && decorMode && (
          <div data-ui className="absolute bottom-5 left-1/2 z-40 flex -translate-x-1/2 items-center gap-3 rounded-2xl border border-[#f5e6bd]/35 bg-[#0d1530]/75 px-4 py-3 backdrop-blur-md">
            <div className="flex flex-col items-center gap-1">
              <div className="flex h-14 w-14 items-center justify-center rounded-xl border border-[#f5e6bd] bg-[#f5e6bd]/15 text-2xl">🌸</div>
              <span className="text-[10px] text-[#d8c48a]">{t('nestFlower')}</span>
            </div>
            <div className="max-w-44 text-xs leading-relaxed text-[#d8c48a]">{t('nestPlaceHint')}</div>
            <button
              data-ui
              onClick={() => setDecorMode(false)}
              className="ml-1 rounded-full border border-[#f5e6bd]/50 px-4 py-2 text-sm text-[#f5e6bd] transition-colors hover:bg-[#f5e6bd]/15"
            >
              {t('nestDone')}
            </button>
          </div>
        )}

        {/* takeoff button — only while perched (the floating icons handle discovery) */}
        {started && !paused && perched && (
          <button
            data-ui
            onClick={() => setPerch(null)}
            aria-label={t('perchTakeoff')}
            title={t('perchTakeoff')}
            className="absolute bottom-5 left-1/2 z-10 flex h-11 w-11 [@media(orientation:portrait)]:bottom-44 -translate-x-1/2 items-center justify-center rounded-full border border-[#f5e6bd] bg-[#f5e6bd]/25 text-[#f5e6bd] shadow-[0_0_14px_rgba(245,230,189,0.35)] transition-all"
          >
            <PerchBirdIcon size={22} />
          </button>
        )}

        {/* touch controls — canvas stays fully clickable */}
        {started && !paused && !chatOpen && (
          <>
            <TouchControls
              joystick={joystick}
              lookDelta={lookDelta}
              fovRef={fovRef}
              showPad={hasTouch && !continuousFly && !chatOpen}
              label={t('movementControl')}
            />
            {hasTouch && (
              <FlightButtons
                input={verticalInput}
                upLabel={t('flyUp')}
                downLabel={t('flyDown')}
                onLift={() => setPerch(null)}
              />
            )}
            {continuousFly && hasTouch && <FlyWheel flyLatch={flyLatch} />}
          </>
        )}

        {/* mode badge */}
        {started && !paused && (
          <div className="pointer-events-none absolute right-5 top-6 z-30 max-w-[calc(100%-6.5rem)] rounded-full text-right border border-[#f5e6bd]/40 bg-black/30 px-4 py-1.5 text-xs text-[#f5e6bd] backdrop-blur-sm">
            {badgeMode}
          </div>
        )}

        {/* toast */}
        {toast && (
          <div className="pointer-events-none absolute bottom-24 left-1/2 z-30 -translate-x-1/2 rounded-full border border-[#f5e6bd]/30 bg-black/45 px-6 py-2.5 text-sm text-[#f5e6bd] backdrop-blur-md">
            {toast}
          </div>
        )}

        {/* menu frame — shown at start and every time ESC is pressed */}
        {menuOpen && (
          <div className="absolute inset-0 z-40 flex flex-col items-center justify-center bg-[#0d1530]/80 backdrop-blur-sm">
            {/* Controls Guide stays separate; painting and Friends shortcuts stay below Enter. */}
            <div className="absolute left-5 top-5 flex items-center gap-2">
              <button
                onClick={() => setHowToOpen(true)}
                aria-label={t('howToTitle')}
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-[#f5e6bd]/40 bg-black/20 text-base text-[#f5e6bd] transition-all hover:bg-[#f5e6bd]/10"
              >
                ?
              </button>
              <button
                onClick={() => setSettingsOpen(true)}
                aria-label={t('settingsTitle')}
                title={t('settingsTitle')}
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-[#f5e6bd]/40 bg-black/20 text-[#f5e6bd] transition-all hover:bg-[#f5e6bd]/10"
              >
                <Settings size={17} strokeWidth={1.8} />
              </button>
            </div>
            <div className="mb-2 text-5xl [@media(max-height:500px)]:text-4xl">🌾</div>
            <h2
              className={`mb-1 px-4 text-center text-[#f5e6bd] ${
                cjk ? 'text-2xl tracking-[0.2em] sm:text-3xl sm:tracking-[0.3em]' : 'text-3xl tracking-[0.04em] sm:text-4xl'
              }`}
            >
              {t('title')}
            </h2>
            <p className="mb-1 px-4 text-center text-sm tracking-widest text-[#d8c48a]/80">{t('subtitle')}</p>
            <p className="mb-10 text-xs tracking-[0.5em] text-[#d8c48a]/60 [@media(max-height:500px)]:mb-2">WHEATFIELD · IMMERSIVE</p>
            <button
              onClick={enterPainting}
              className={`max-w-[calc(100%-2.5rem)] rounded-full border-2 border-[#f5e6bd] bg-[#f5e6bd]/10 px-6 py-3 text-base text-[#f5e6bd] transition-all hover:bg-[#f5e6bd] hover:text-[#0d1530] sm:px-10 sm:text-lg ${
                cjk ? 'tracking-[0.3em]' : 'tracking-[0.12em]'
              }`}
            >
              {t('enterBtn')}
            </button>
            <div className="mt-4 flex flex-col items-center gap-3 [@media(max-height:500px)]:mt-2 [@media(max-height:500px)]:flex-row">
              <button
                onClick={() => setMapsPageOpen(true)}
                className={`min-h-11 rounded-full border border-[#f5e6bd]/40 bg-black/20 px-6 py-2 text-sm text-[#f5e6bd]/80 transition-all hover:bg-[#f5e6bd]/10 hover:text-[#f5e6bd] ${
                  cjk ? 'tracking-[0.2em]' : 'tracking-[0.06em]'
                }`}
              >
                🖼️ {t('changeMapsBtn')}
              </button>
              <button
                onClick={() => setFriendsPageOpen(true)}
                className={`flex min-h-11 items-center gap-2 rounded-full border border-[#f5e6bd]/40 bg-black/20 px-6 py-2 text-sm text-[#f5e6bd]/80 transition-all hover:bg-[#f5e6bd]/10 hover:text-[#f5e6bd] ${
                  cjk ? 'tracking-[0.2em]' : 'tracking-[0.06em]'
                }`}
              >
                <Bird size={16} strokeWidth={1.8} /> {t('friendsBtn')}
              </button>
            </div>
            <footer className="absolute bottom-4 left-5 right-5 text-right leading-relaxed sm:bottom-5 sm:left-auto sm:right-6">
              <p className="text-xs text-[#f5e6bd]/80 sm:text-sm">
                © 2026 Joanna Huang. All rights reserved.
              </p>
              <p className="mt-1 text-[11px] text-[#d8c48a]/70 sm:text-xs">Assisted by AI</p>
            </footer>
          </div>
        )}

        {/* dedicated language page */}
        {langPageOpen && menuOpen && (
          <LanguagePage t={t} lang={lang} onPick={setLang} onClose={() => setLangPageOpen(false)} />
        )}

        {mapsPageOpen && menuOpen && <MapsPage t={t} map={map} onPick={setMap} onClose={() => setMapsPageOpen(false)} />}
        {friendsPageOpen && menuOpen && <FriendsPage t={t} onClose={() => setFriendsPageOpen(false)} onJoin={(friend) => {
          if (!friend.map) return
          if (friend.map === 'nest' || friend.map === 'wheatfield' || friend.map === 'auvers' || friend.map === 'crowfield') setMap(friend.map)
          setPerch(null)
          setSpawnTick((n) => n + 1)
          setFriendsPageOpen(false)
          enterPainting()
          showToast(tRef.current('friendJoined'))
        }} />}

        {/* dedicated instructions page */}
        {howToOpen && menuOpen && <InstructionsPage lang={lang} t={t} onClose={() => setHowToOpen(false)} />}

        {/* Language, sound, flight settings, and support live in the gear hub. */}
        {settingsOpen && menuOpen && (
          <SettingsPage
            lang={lang}
            t={t}
            mix={audioMix}
            pointerLock={pointerLock}
            continuousFly={continuousFly}
            onVolume={(channel, value) => setAudioMix(audio.setVolume(channel, value))}
            onMute={(channel) => setAudioMix(audio.toggleChannelMute(channel))}
            onToggleLock={() => setPointerLock(!pointerLock)}
            onToggleFly={() => setContinuousFly(!continuousFly)}
            onClose={() => setSettingsOpen(false)}
            renderLanguage={(onBack) => <LanguagePage t={t} lang={lang} onPick={setLang} onClose={onBack} />}
          />
        )}

        {/* friend menu — slides over the right third when a bird is tapped */}
        {friendTarget && (
          <FriendMenu
            t={t}
            label={friendNames[friendTarget.id] ?? t('friendStranger')}
            isFriend={friendTarget.id in friendNames}
            pendingOut={friendTarget.id in pendingOut}
            friends={friends}
            targetId={friendTarget.id}
            leadLinked={!!lead && (lead.leading === friendTarget.id || lead.ledBy === friendTarget.id)}
            leadPending={friendTarget.id in leadPendingOut}
            onClose={() => setFriendTarget(null)}
            onBefriend={() => setFriendConfirm({ kind: 'out', otherId: friendTarget.id })}
            onLead={() => setFriendConfirm({ kind: 'leadOut', otherId: friendTarget.id })}
            onLeadRelease={releaseLead}
            onLocked={() => showToast(t('friendLocked'))}
            blocked={blocked.has(friendTarget.id)}
            onBlock={() => toggleBlock(friendTarget.id)}
            onRename={() =>
              setNamingQueue((q) => [
                ...q,
                { friendId: friendTarget.id, current: friendNames[friendTarget.id] ?? '' },
              ])
            }
            onLocate={() => {
              // first tap: turn to face them. Second tap within 10s: offer warp.
              const p = remotePlayersRef.current.find((pl) => pl.id === friendTarget.id) ?? friendTarget
              const now = Date.now()
              if (locateStamp.current && locateStamp.current.id === p.id && now - locateStamp.current.at < 10000) {
                locateStamp.current = null
                setWarpAsk(p)
              } else {
                faceRef.current = { x: p.x, z: p.z }
                locateStamp.current = { id: p.id, at: now }
              }
            }}
          />
        )}

        {/* warp confirm — landing at a friend's side means landing in their hand */}
        {warpAsk && (
          <FriendConfirm
            t={t}
            text={t('friendWarpAsk')}
            onYes={() => {
              warpRef.current = { x: warpAsk.x, z: warpAsk.z }
              apiWarpLead(getPlayerId(), warpAsk.id).catch(() => {})
              setWarpAsk(null)
              setFriendTarget(null)
            }}
            onNo={() => setWarpAsk(null)}
          />
        )}

        {/* yes/no confirm — friend ask, lead ask, and their incoming twins */}
        {friendConfirm && (
          <FriendConfirm
            t={t}
            text={
              friendConfirm.kind === 'out'
                ? t('friendAskOut')
                : friendConfirm.kind === 'in'
                  ? t('friendAskIn')
                  : friendConfirm.kind === 'leadOut'
                    ? t('leadAskOut')
                    : t('leadAskIn')
            }
            onYes={() => {
              if (friendConfirm.kind === 'out') sendFriendReq(friendConfirm.otherId)
              else if (friendConfirm.kind === 'in') answerFriendReq(true)
              else if (friendConfirm.kind === 'leadOut') sendLeadReq(friendConfirm.otherId)
              else answerLeadReq(true)
            }}
            onNo={() => {
              if (friendConfirm.kind === 'in') answerFriendReq(false)
              else if (friendConfirm.kind === 'leadIn') answerLeadReq(false)
              else setFriendConfirm(null)
            }}
          />
        )}

        {/* naming popup once a friendship forms */}
        {naming && (
          <FriendNaming
            t={t}
            current={naming.current}
            value={nameInput}
            onChange={setNameInput}
            onSave={saveFriendName}
            onLater={closeNaming}
          />
        )}

      </div>

      {/* Only the composer follows the keyboard; the scene keeps its original size. */}
      {chatOpen && (
        <div ref={chatViewport.composer} data-ui className="fixed bottom-0 left-0 right-0 z-40 flex justify-center bg-black/40 px-4 py-3 backdrop-blur-md">
          <div className="flex w-full max-w-xl items-center gap-2 rounded-full border border-white/40 bg-white/10 p-1 pl-5 focus-within:border-[#f5e6bd]">
            <input
              ref={chatViewport.input}
              value={chatText}
              onChange={(e) => setChatText(e.target.value)}
              onKeyDown={(e) => {
                e.stopPropagation()
                if (e.key === 'Enter') sendChat()
                if (e.key === 'Escape') setChatOpen(false)
              }}
              placeholder={t('chatPlaceholder')}
              className="min-w-0 flex-1 bg-transparent py-2.5 text-base text-white placeholder-white/50 outline-none"
            />
            <button
              type="button"
              onPointerDown={(e) => {
                // Keep the keyboard open until the click lands; blurring the
                // input can move this bottom bar halfway through a tap.
                e.preventDefault()
              }}
              onClick={sendChat}
              disabled={!chatText.trim()}
              aria-label={t('chatSend')}
              title={t('chatSend')}
              className="flex h-11 w-11 shrink-0 cursor-pointer touch-manipulation items-center justify-center rounded-full bg-[#f5e6bd]/20 text-[#f5e6bd] transition-colors hover:bg-[#f5e6bd]/30 active:bg-[#f5e6bd]/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#f5e6bd] disabled:cursor-default disabled:bg-white/5 disabled:text-white/30"
            >
              <Send className="pointer-events-none" size={19} strokeWidth={1.8} aria-hidden="true" />
            </button>
          </div>
        </div>
      )}

      {/* multiplayer presence reporter (renders nothing) */}
      <PresenceHeartbeat started={started} presenceRef={presenceRef} map={map} sitting={perched} nestPublic={nestPublic} />
    </div>
  )
}

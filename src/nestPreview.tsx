import { useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import * as THREE from 'three'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { OrbitControls } from '@react-three/drei'
import { NestSky } from './scene/NestSky'
import { NestBowl } from './scene/NestBowl'
import { NestTree, type NestMood } from './scene/NestTree'
import { NestCrystal } from './scene/NestCrystal'

const LIGHTING: Record<
  NestMood,
  { hemi: [string, string, number]; d1: [string, number]; d2: [string, number]; fog: string; fogNear: number; fogFar: number }
> = {
  dawn:  { hemi: ['#f6f9fb', '#c8cec8', 1.1],  d1: ['#f2f4f0', 1.1], d2: ['#dce6f2', 0.55], fog: '#e8eef2', fogNear: 2,  fogFar: 56 },
  day:   { hemi: ['#eaf4ff', '#4a5a40', 1.25], d1: ['#fff4d6', 1.6], d2: ['#b8d4f0', 0.55], fog: '#cfe0ee', fogNear: 11, fogFar: 170 },
  dusk:  { hemi: ['#ffb98a', '#7a4030', 1.0],  d1: ['#ff9860', 1.5], d2: ['#d07090', 0.4],  fog: '#e8a878', fogNear: 11, fogFar: 142 },
  night: { hemi: ['#a8bce0', '#3a4460', 0.7],  d1: ['#b8c8e8', 0.8], d2: ['#7fa8e0', 0.35], fog: '#0e2048', fogNear: 11, fogFar: 148 },
}

const VIEWS: Record<string, { label: string; pos: [number, number, number]; target: [number, number, number] }> = {
  side:    { label: 'side',       pos: [0, 6.5, 25],   target: [-4, 4, 0] },
  wide:    { label: 'wide',       pos: [8, 16, 56],    target: [-6, 10, 0] },
  back:    { label: 'back',       pos: [-6, 9, -28],   target: [-4, 5, 0] },
  under:   { label: 'under nest', pos: [4, -1.2, 16],  target: [-1, 1.5, 0] },
  inside:  { label: 'inside',     pos: [0, 3.6, 4.8],  target: [-2.5, 2.2, -3] },
  canopy:  { label: 'canopy',     pos: [0.5, 2.8, 3.8], target: [-6.5, 13.5, -1.0] },
  horizon: { label: 'horizon',    pos: [12, 9.5, 16],  target: [48, -14, -36] },
}

function CameraRig({ view }: { view: string }) {
  const { camera } = useThree()
  const ctrlRef = useRef<any>(null)
  const keys = useRef<Record<string, boolean>>({})

  useEffect(() => {
    const down = (e: KeyboardEvent) => { keys.current[e.code] = true }
    const up = (e: KeyboardEvent) => { keys.current[e.code] = false }
    window.addEventListener('keydown', down)
    window.addEventListener('keyup', up)
    return () => {
      window.removeEventListener('keydown', down)
      window.removeEventListener('keyup', up)
    }
  }, [])

  useEffect(() => {
    const v = VIEWS[view] ?? VIEWS.side
    camera.position.set(...v.pos)
    if (ctrlRef.current) {
      ctrlRef.current.target.set(...v.target)
      ctrlRef.current.update()
    } else {
      camera.lookAt(...v.target)
    }
  }, [view, camera])

  // Optional gentle WASD + Q/E free-fly alongside full OrbitControls drag & scroll zoom
  useFrame((_state, delta) => {
    const k = keys.current
    const fwd = (k['KeyW'] ? 1 : 0) - (k['KeyS'] ? 1 : 0)
    const right = (k['KeyD'] ? 1 : 0) - (k['KeyA'] ? 1 : 0)
    const up = (k['KeyE'] || k['Space'] ? 1 : 0) - (k['KeyQ'] ? 1 : 0)
    if (!fwd && !right && !up) return
    const speed = (k['ShiftLeft'] || k['ShiftRight'] ? 28 : 14) * Math.min(delta, 0.05)
    const dir = new THREE.Vector3()
    camera.getWorldDirection(dir)
    const side = new THREE.Vector3().crossVectors(dir, camera.up).normalize()
    const move = new THREE.Vector3()
      .addScaledVector(dir, fwd * speed)
      .addScaledVector(side, right * speed)
      .addScaledVector(camera.up, up * speed)
    camera.position.add(move)
    if (ctrlRef.current) {
      ctrlRef.current.target.add(move)
      ctrlRef.current.update()
    }
  })

  return <OrbitControls ref={ctrlRef} makeDefault enableDamping dampingFactor={0.08} maxDistance={180} />
}

function NestPreview() {
  const params = new URLSearchParams(window.location.search)
  const initMood = (params.get('mood') as NestMood) || 'day'
  const initView = params.get('view') || 'side'
  const [mood, setMood] = useState<NestMood>(initMood in LIGHTING ? initMood : 'day')
  const [view, setView] = useState<string>(initView in VIEWS ? initView : 'side')

  const modeRef = useRef({
    dawn: mood === 'dawn' ? 1 : 0,
    dusk: mood === 'dusk' ? 1 : 0,
    night: mood === 'night' ? 1 : 0,
  })
  modeRef.current = {
    dawn: mood === 'dawn' ? 1 : 0,
    dusk: mood === 'dusk' ? 1 : 0,
    night: mood === 'night' ? 1 : 0,
  }
  const L = LIGHTING[mood]

  return (
    <>
      <div className="hud">
        <h1>THE NEST</h1>
        <p>
          drag to orbit · scroll to zoom · right-drag to pan · W A S D / Q E to fly
          <br />
          Antigravity × Kimi — Sky: CotL collab preview
        </p>
      </div>

      <div className="moods">
        {(['dawn', 'day', 'dusk', 'night'] as NestMood[]).map((m) => (
          <button key={m} className={`pill ${mood === m ? 'on' : ''}`} onClick={() => setMood(m)}>
            {m === 'dawn' ? 'sunrise' : m === 'dusk' ? 'sunset' : m}
          </button>
        ))}
      </div>

      <div className="views">
        {Object.entries(VIEWS).map(([k, v]) => (
          <button key={k} className={`pill ${view === k ? 'on' : ''}`} onClick={() => setView(k)}>
            {v.label}
          </button>
        ))}
      </div>

      <Canvas
        camera={{ fov: 62, near: 0.1, far: 900, position: VIEWS.side.pos }}
        dpr={[1, 1.75]}
        gl={{ preserveDrawingBuffer: true }}
        onCreated={({ gl }) => {
          gl.setClearColor('#0d1530')
        }}
      >
        {mood === 'dawn' ? (
          <fogExp2 attach="fog" args={[L.fog, 0.036]} />
        ) : (
          <fog attach="fog" args={[L.fog, L.fogNear, L.fogFar]} />
        )}
        <hemisphereLight args={L.hemi} />
        <directionalLight position={[40, 60, -50]} intensity={L.d1[1]} color={L.d1[0]} />
        <directionalLight position={[-30, 40, 60]} intensity={L.d2[1]} color={L.d2[0]} />
        <NestSky modeRef={modeRef} />
        <NestBowl />
        <NestTree mood={mood} />
        <NestCrystal />
        <CameraRig view={view} />
      </Canvas>
    </>
  )
}

createRoot(document.getElementById('root')!).render(<NestPreview />)

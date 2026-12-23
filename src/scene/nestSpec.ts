// the nest: one source of truth for the bowl's profile, the great pine, the
// clouds and the forest. Everything deterministic via a seeded rng, so every
// client builds the identical world (multiplayer consistency), exactly like
// the paintings' seeded paint.

export function mulberry32(seed: number) {
  let a = seed >>> 0
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
const rng = mulberry32(20261115)
const pick = <T,>(arr: T[]): T => arr[Math.floor(rng() * arr.length)]

export type V3 = [number, number, number]

// ---------- palette (the approved browns and fir greens) ----------
export const BARK_BROWNS = ['#7a5230', '#6b4a2f', '#5d4326', '#54371f', '#8a6540', '#463022']
export const TAN = ['#8a6a44', '#7d5f3c']
export const DARKBARK = ['#3a2a1a', '#2e2114']
export const STRAW = ['#c9a04a', '#d8b25a', '#b8924a', '#a8854a']
export const STRAW_FINE = ['#d8bc7a', '#cbb06e', '#e3c98c']
export const MOSS = ['#5a7a3a', '#4a6a34', '#6b8a42']
export const PINE = ['#2a4a2e', '#3a5c34', '#4a6b3f', '#2f5336', '#5a7a48', '#6b8a4e']
export const POPPY = ['#e0642a', '#d94f2a', '#e87830']
export const WOOD = ['#c9b184', '#b89f72', '#d4bd93']

// ---------- the bowl ----------
export const RIM_R = 7.2
export const BASE_R = 4.8
export const BASE_Y = 0.0
export const RIM_Y = 4.3
export const CUP_Y = 0.85
export const FLOOR_R = 5.55
export const NEST_BOUND = 13 // stay near the nest — it's a home, not a realm

const WALL_EXP = 0.55 // straighter, roomier nest walls with generous floor coverage
const profileR = (t: number) => BASE_R + (RIM_R - BASE_R) * Math.pow(t, WALL_EXP)

// the playable floor: flat straw at the bottom, up the wall to the rim,
// then off the bowl's skirt into the air
export function bowlHeight(x: number, z: number): number {
  const r = Math.hypot(x, z)
  if (r <= FLOOR_R) return CUP_Y - 0.15
  if (r <= RIM_R + 0.3) {
    const t = Math.min(1, (r - FLOOR_R) / (RIM_R + 0.3 - FLOOR_R))
    return CUP_Y - 0.15 + Math.pow(t, 1.6) * (RIM_Y + 0.15 - CUP_Y + 0.15)
  }
  // off the outside — the bowl's outer weave falls away
  return RIM_Y + 0.3 - (r - RIM_R - 0.3) * 1.6
}

export type Twig = { pts: V3[]; thick: number; color: string }

function twigArc(yBase: number, rBase: number, span: number, thick: number, colors: string[], flick = 0): Twig {
  const segs = 22
  const a0 = rng() * Math.PI * 2
  const ph1 = rng() * 6.283, ph2 = rng() * 6.283
  const f1 = 2 + rng() * 3, f2 = 2 + rng() * 3
  const pts: V3[] = []
  for (let i = 0; i <= segs; i++) {
    const u = i / segs
    const a = a0 + span * u
    const r = rBase + Math.sin(u * Math.PI * f1 + ph1) * 0.18 * (rBase / RIM_R + 0.4)
    let y = yBase + Math.sin(u * Math.PI * f2 + ph2) * 0.12
    y += Math.pow(Math.abs(u - 0.5) * 2, 2.5) * flick
    pts.push([Math.cos(a) * r, y, Math.sin(a) * r])
  }
  return { pts, thick, color: pick(colors) }
}

export function genBowlTwigs(): Twig[] {
  const twigs: Twig[] = []
  for (let i = 0; i < 6; i++) { // structural rings
    const t = 0.15 + i * 0.16
    twigs.push(twigArc(BASE_Y + t * (RIM_Y - BASE_Y), profileR(t), Math.PI * 2, 0.17, BARK_BROWNS))
  }
  for (let i = 0; i < 380; i++) { // main weave (rich dense Kimi weave — no gaps!)
    const t = Math.pow(rng(), 0.8)
    const y = BASE_Y + t * (RIM_Y - BASE_Y) + (rng() - 0.5) * 0.15
    const roll = rng()
    const colors = roll < 0.88 ? BARK_BROWNS : roll < 0.95 ? TAN : DARKBARK
    twigs.push(twigArc(y, profileR(t) + (rng() - 0.5) * 0.25, Math.PI * (0.9 + rng() * 0.9), 0.05 + rng() * 0.1, colors))
  }
  for (let i = 0; i < 70; i++) { // rim flicks
    twigs.push(twigArc(RIM_Y + (rng() - 0.5) * 0.2, RIM_R - 0.3 + rng() * 0.4, Math.PI * (0.4 + rng() * 0.6), 0.04 + rng() * 0.06,
      rng() < 0.8 ? BARK_BROWNS : rng() < 0.93 ? TAN : DARKBARK, 0.5 + rng() * 0.8))
  }
  for (let i = 0; i < 480; i++) { // lush straw carpet covering the expanded floor cleanly inside FLOOR_R
    const y = CUP_Y + rng() * 0.14
    twigs.push(twigArc(y, 0.45 + rng() * (FLOOR_R - 0.55), Math.PI * (0.6 + rng() * 0.9), 0.025 + rng() * 0.03,
      rng() < 0.7 ? STRAW_FINE : STRAW))
  }
  return twigs
}

export type MossSpot = { pos: V3; r: number }
export function genMoss(): MossSpot[] {
  const spots: MossSpot[] = []
  for (let i = 0; i < 26; i++) {
    const a = rng() * Math.PI * 2
    const t = 0.2 + rng() * 0.7
    const r = profileR(t) - 0.1
    const y = BASE_Y + t * (RIM_Y - BASE_Y)
    const specks = 5 + Math.floor(rng() * 7)
    for (let s = 0; s < specks; s++) {
      spots.push({
        pos: [Math.cos(a) * r + (rng() - 0.5) * 0.3, y + (rng() - 0.5) * 0.25, Math.sin(a) * r + (rng() - 0.5) * 0.3],
        r: 0.02 + rng() * 0.05,
      })
    }
  }
  return spots
}

// ---------- the great conifer (Antigravity × Kimi Sky: CotL collab) ----------
export const TREE_X = -11.95
export const TREE_Z = 0.0
export const TRUNK_BOTTOM = -52
export const TRUNK_TOP = 46

export type Tube = {
  pts: V3[]
  r0: number
  r1: number
  kind: 'trunk' | 'hero' | 'bough' | 'twig'
  radii?: number[]
}

/** One solid 3D scalloped evergreen bough tier wrapping seamlessly around the trunk */
export type BoughSkirt = {
  y: number
  center: V3
  trunkR: number
  reach: number
  droop: number
  thickness: number
  lobes: number
  phase: number
  /** When true, smoothly parts around the nest alcove (+x sector) so the nest rests cleanly on the trunk */
  partForNest: boolean
  /** Subtle upward arch for tiers right above the nest skywell */
  overNestLift: number
  color: string
  underColor: string
  seed: number
}

/** Solid sculpted evergreen bough pad hugging an outer woody branch (zero hollow gaps!) */
export type BranchCushion = {
  pos: V3
  dir: V3
  up: V3
  length: number
  width: number
  thickness: number
  color: string
  seed: number
}

/** Crisp 3D sculpted stylized fir-spray leaf blade (Kimi's leaf vibe, flowing with boughs — zero porcupine spikes!) */
export type LeafPlume = {
  pos: V3
  dir: V3
  up: V3
  length: number
  width: number
  thickness: number
  color: string
}

export type DistantTree = {
  x: number
  yBase: number
  z: number
  height: number
  radius: number
  tiers: number
  seed: number
  colorIndex: number
}

export type CloudBank = {
  pos: V3
  lumps: { off: V3; rx: number; ry: number; rz: number }[]
  drift: number
}

export type NestTreeSpec = {
  trunk: Tube
  heroBranches: Tube[]
  branches: Tube[]
  skirts: BoughSkirt[]
  cushions: BranchCushion[]
  plumes: LeafPlume[]
  forest: DistantTree[]
  clouds: CloudBank[]
}

// Exact outer profile of the woven nest bowl (shared by exclusion + cradle math)
export function bowlOuterR(y: number): number {
  if (y <= BASE_Y) return BASE_R
  if (y >= RIM_Y) return RIM_R
  const t = (y - BASE_Y) / (RIM_Y - BASE_Y)
  return BASE_R + (RIM_R - BASE_R) * Math.pow(t, WALL_EXP)
}

export function bowlOuterY(r: number): number {
  if (r <= BASE_R) return BASE_Y
  if (r >= RIM_R) return RIM_Y
  return BASE_Y + (RIM_Y - BASE_Y) * Math.pow((r - BASE_R) / (RIM_R - BASE_R), 1 / WALL_EXP)
}

export function trunkCenterAt(y: number): V3 {
  let dx = 0
  let dz = 0
  if (y > 12) {
    const t = (y - 12) / (TRUNK_TOP - 12)
    dx = Math.sin(t * Math.PI * 1.15) * 0.42 * t
    dz = Math.cos(t * Math.PI * 0.9 + 0.4) * 0.28 * t
  } else if (y < -10) {
    const t = (-10 - y) / (-10 - TRUNK_BOTTOM)
    dx = -Math.pow(t, 1.35) * 0.75
    dz = Math.sin(t * 2.2) * 0.25 * t
  }
  return [TREE_X + dx, y, TREE_Z + dz]
}

export function trunkRadiusAt(y: number): number {
  if (y <= 4.3) {
    // Broad solid ancient trunk at nest level (~5.0 radius) flaring gently downward
    const t = Math.max(0, (4.3 - y) / (4.3 - TRUNK_BOTTOM))
    return 4.98 + t * 1.15 + Math.pow(t, 2.2) * 0.75
  }
  const t = Math.min(1, (y - 4.3) / (TRUNK_TOP - 4.3))
  return Math.max(0.09, 4.98 * Math.pow(1 - t, 0.76))
}

/** True when point lies inside the nest bowl cavity or open flight skywell */
export function insideNestKeepOut(p: V3, pad = 0.65): boolean {
  const [x, y, z] = p
  const r = Math.hypot(x, z)
  // Nest bowl & immediate rim zone
  if (y >= -0.35 && y <= RIM_Y + 0.9) {
    const bowlR = bowlOuterR(Math.max(BASE_Y, Math.min(RIM_Y, y)))
    if (r < bowlR + pad) return true
  }
  // Open flight skywell above the nest (player flies up to MAX_H = 9 above rim)
  if (y > RIM_Y + 0.9 && y < 12.6) {
    const t = (y - (RIM_Y + 0.9)) / (12.6 - (RIM_Y + 0.9))
    const wellR = RIM_R + 0.85 - t * 0.9
    if (r < wellR) return true
  }
  return false
}

function v3Add(a: V3, b: V3): V3 {
  return [a[0] + b[0], a[1] + b[1], a[2] + b[2]]
}
function v3Scale(a: V3, s: number): V3 {
  return [a[0] * s, a[1] * s, a[2] * s]
}
function v3Norm(a: V3): V3 {
  const l = Math.hypot(a[0], a[1], a[2])
  return l > 1e-6 ? [a[0] / l, a[1] / l, a[2] / l] : [0, 1, 0]
}
function v3Cross(a: V3, b: V3): V3 {
  return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
}

/** Smooth Catmull-Rom evaluation so branches & foliage land EXACTLY on rendered wood */
export function sampleCurve(pts: V3[], u: number): { pos: V3; tangent: V3 } {
  const n = pts.length - 1
  if (n <= 0) return { pos: pts[0] ?? [0, 0, 0], tangent: [1, 0, 0] }
  const clamped = Math.max(0, Math.min(1, u))
  const scaled = clamped * n
  const seg = Math.min(n - 1, Math.floor(scaled))
  const t = scaled - seg
  const p0 = pts[Math.max(0, seg - 1)]
  const p1 = pts[seg]
  const p2 = pts[Math.min(n, seg + 1)]
  const p3 = pts[Math.min(n, seg + 2)]

  const t2 = t * t
  const t3 = t2 * t
  const pos: V3 = [0, 0, 0]
  const tan: V3 = [0, 0, 0]
  for (let k = 0; k < 3; k++) {
    const a = 2 * p1[k]
    const b = -p0[k] + p2[k]
    const c = 2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]
    const d = -p0[k] + 3 * p1[k] - 3 * p2[k] + p3[k]
    pos[k] = 0.5 * (a + b * t + c * t2 + d * t3)
    tan[k] = 0.5 * (b + 2 * c * t + 3 * d * t2)
  }
  return { pos, tangent: v3Norm(tan) }
}

/** Smooth angular lobe factor for a solid sculpted conifer bough skirt */
export function skirtLobeReach(skirt: BoughSkirt, angle: number): { reach: number; lift: number } {
  const cosA = Math.cos(angle)
  // Smooth organic multi-lobed evergreen boughs (7-10 sweeping bough fingers, not a smooth cone!)
  const w1 = Math.sin(angle * skirt.lobes + skirt.phase)
  const w2 = Math.sin(angle * (skirt.lobes * 2 - 1) + skirt.phase * 1.7)
  const lobeFactor = 0.78 + 0.2 * w1 + 0.08 * w2

  let reach = skirt.reach * lobeFactor
  let lift = 0

  if (skirt.partForNest && cosA > -0.05) {
    // Gracefully tuck the skirt into the trunk across the nest alcove (+x) so the nest
    // sits directly against the warm solid trunk without any clipping
    const t = Math.max(0, Math.min(1, (cosA + 0.05) / 0.55))
    const smooth = t * t * (3 - 2 * t)
    reach *= 1 - smooth
  } else if (skirt.overNestLift > 0 && cosA > 0.05) {
    const t = Math.max(0, Math.min(1, (cosA - 0.05) / 0.65))
    const smooth = t * t * (3 - 2 * t)
    lift = skirt.overNestLift * smooth
    reach *= 1 - smooth * 0.14
  }

  return { reach, lift }
}

/** Continuous undulating mountain-valley floor shared by horizon canopy terrain & distant pines */
export function valleyFloorY(x: number, z: number): number {
  const r = Math.hypot(x, z)
  // Deep canyon bowl directly beneath the giant tree; rises into rolling forested ridges toward horizon
  const ridge1 = Math.sin(x * 0.026 + 0.4) * 6.5 + Math.cos(z * 0.023 - 0.6) * 6.0
  const ridge2 = Math.sin((x * 0.7 - z * 0.7) * 0.042) * 3.8 + Math.cos((x * 0.6 + z * 0.8) * 0.055) * 2.4
  const valleyRise = Math.max(0, (r - 28) / 145)
  const horizonRise = Math.pow(Math.max(0, (r - 120) / 170), 1.5) * 28
  // Dramatic distant peak swells around the horizon (like Sky: CotL & alpine conifer ranges)
  const angle = Math.atan2(z, x)
  const distantRange =
    Math.max(0, (r - 140) / 150) *
    (Math.sin(angle * 3 + 0.8) * 9.5 + Math.cos(angle * 5 - 0.4) * 5.5 + Math.sin(angle * 8) * 2.5)
  return -48 + valleyRise * 24 + horizonRise + (ridge1 + ridge2) * (0.45 + Math.min(1, valleyRise) * 0.75) + distantRange
}

function coniferReachAt(y: number): number {
  if (y < 10) {
    const t = Math.max(0, Math.min(1, (y - (-30)) / (10 - (-30))))
    return 17.5 - t * 3.5
  }
  const t = Math.max(0, Math.min(1, (y - 10) / (TRUNK_TOP - 10)))
  return 14.2 * Math.pow(1 - t, 0.85) + 0.9
}

export function genTree(): NestTreeSpec {
  // Own deterministic RNG so NestBowl & NestFlower stay 100% identical to Kimi's!
  const r = mulberry32(20261222)
  const rand = (lo: number, hi: number) => lo + r() * (hi - lo)
  const pickPine = (pool: readonly string[]) => pool[Math.floor(r() * pool.length)]

  // Kimi's exact approved fir greens: deep shadows for inner/underneath, lush greens for sunlit sprays
  const PINE_DEEP = [PINE[0], PINE[3], PINE[1]] as const
  const PINE_MID = [PINE[1], PINE[2], PINE[3], PINE[4]] as const
  const PINE_LIGHT = [PINE[2], PINE[4], PINE[5], PINE[1]] as const

  // 1. MASSIVE SOLID CONIFER TRUNK — warm tan bark flush against the nest rim
  const trunkPts: V3[] = []
  const trunkRadii: number[] = []
  const TRUNK_STEPS = 22
  for (let i = 0; i <= TRUNK_STEPS; i++) {
    const y = TRUNK_BOTTOM + (i / TRUNK_STEPS) * (TRUNK_TOP - TRUNK_BOTTOM)
    trunkPts.push(trunkCenterAt(y))
    trunkRadii.push(trunkRadiusAt(y))
  }
  const trunk: Tube = {
    pts: trunkPts,
    r0: trunkRadii[0],
    r1: trunkRadii[trunkRadii.length - 1],
    radii: trunkRadii,
    kind: 'trunk',
  }

  const heroBranches: Tube[] = []
  const branches: Tube[] = []
  const skirts: BoughSkirt[] = []
  const cushions: BranchCushion[] = []
  const plumes: LeafPlume[] = []

  // Helper: clothe an outer woody branch in organic, non-repetitive sculpted bough clusters +
  // cascading Kimi-style 3D leaf fans (varied angles/sizes so it reads as living pine, not a uniform row!)
  const dressHeroBranchSolid = (tube: Tube, uStart: number, uEnd: number, steps: number, scale: number) => {
    for (let i = 0; i < steps; i++) {
      const f = steps === 1 ? 1 : i / (steps - 1)
      const u = Math.min(0.99, Math.max(uStart, uStart + f * (uEnd - uStart) + (i > 0 && i < steps - 1 ? rand(-0.025, 0.025) : 0)))
      const { pos, tangent } = sampleCurve(tube.pts, u)
      if (insideNestKeepOut(pos, 0.7)) continue

      const worldUp: V3 = [0, 1, 0]
      let right = v3Cross(tangent, worldUp)
      if (Math.hypot(...right) < 0.08) right = [0, 0, 1]
      else right = v3Norm(right)
      const localUp = v3Norm(v3Cross(right, tangent))

      // Organic bell-shaped taper (full & lush mid-branch, gracefully tapering to the living tip)
      const taper = (1 - f * 0.46) * (0.86 + Math.sin(f * Math.PI * 1.15) * 0.24)
      const cLen = (3.4 * scale) * taper * rand(0.84, 1.18)
      const cWid = (2.6 * scale) * taper * rand(0.82, 1.2)
      const cThk = (1.25 * scale) * taper * rand(0.85, 1.18)

      // Organic slightly-tilted central bough cushion (breaks up linear loaf repetition)
      const roll = rand(-0.24, 0.24)
      const tiltedUp = v3Norm(v3Add(localUp, v3Scale(right, roll)))
      const topPos = v3Add(pos, v3Scale(localUp, rand(0.08, 0.24) * scale))
      const tipPos = v3Add(topPos, v3Scale(tangent, cLen * 0.55))
      if (!insideNestKeepOut(tipPos, 0.58)) {
        cushions.push({
          pos: topPos,
          dir: v3Norm(v3Add(v3Add(tangent, v3Scale(right, rand(-0.18, 0.18))), v3Scale(localUp, rand(-0.08, 0.12)))),
          up: tiltedUp,
          length: cLen,
          width: cWid,
          thickness: cThk,
          color: pickPine(f > 0.4 ? PINE_MID : PINE_DEEP),
          seed: Math.floor(r() * 1e6),
        })
        // Asymmetric sunlit crown leaf sprays
        for (const s of [-0.34, 0.04, 0.36]) {
          if (r() < 0.2) continue
          const lDir = v3Norm(
            v3Add(v3Add(tangent, v3Scale(right, s + rand(-0.14, 0.14))), v3Scale(localUp, rand(0.02, 0.24)))
          )
          const pOrigin = v3Add(topPos, v3Scale(localUp, cThk * rand(0.18, 0.36)))
          if (insideNestKeepOut(pOrigin, 0.55) || insideNestKeepOut(v3Add(pOrigin, v3Scale(lDir, 1.3)), 0.55)) continue
          plumes.push({
            pos: pOrigin,
            dir: lDir,
            up: tiltedUp,
            length: (2.05 * scale) * taper * rand(0.8, 1.22),
            width: (0.98 * scale) * taper * rand(0.82, 1.18),
            thickness: 0.32 * scale * taper,
            color: pickPine(PINE_LIGHT),
          })
        }
      }

      // Paired organic side boughs with varied splay & natural evergreen spray clusters
      for (const side of [-1, 1] as const) {
        const splay = rand(0.46, 0.92)
        const sDir = v3Norm(
          v3Add(v3Add(v3Scale(tangent, rand(0.68, 0.9)), v3Scale(right, side * splay)), v3Scale(localUp, rand(-0.24, 0.04)))
        )
        const sLen = cLen * rand(0.82, 1.16)
        const sTip = v3Add(pos, v3Scale(sDir, sLen * 0.85))
        if (insideNestKeepOut(sTip, 0.6)) continue

        cushions.push({
          pos,
          dir: sDir,
          up: v3Norm(v3Add(localUp, v3Scale(right, side * rand(0.08, 0.3)))),
          length: sLen,
          width: cWid * rand(0.7, 0.96),
          thickness: cThk * rand(0.72, 0.94),
          color: pickPine(PINE_MID),
          seed: Math.floor(r() * 1e6),
        })

        const plumeCount = 3 + (r() < 0.55 ? 1 : 0)
        for (let k = 0; k < plumeCount; k++) {
          const kf = k / Math.max(1, plumeCount - 1)
          const lPos = v3Add(pos, v3Scale(sDir, sLen * (0.12 + kf * 0.68)))
          lPos[1] += cThk * rand(0.1, 0.3)
          const lDir = v3Norm(
            v3Add(v3Add(sDir, v3Scale(right, side * rand(-0.28, 0.42))), v3Scale(localUp, rand(-0.26, 0.14)))
          )
          if (insideNestKeepOut(lPos, 0.55) || insideNestKeepOut(v3Add(lPos, v3Scale(lDir, 1.2)), 0.55)) continue
          plumes.push({
            pos: lPos,
            dir: lDir,
            up: tiltedUp,
            length: (1.85 * scale) * taper * (1 - kf * 0.22) * rand(0.78, 1.24),
            width: (0.9 * scale) * taper * rand(0.8, 1.22),
            thickness: 0.28 * scale * taper,
            color: pickPine(kf > 0.35 ? PINE_LIGHT : PINE_MID),
          })
        }
      }
    }
  }

  // 2. HERO SUPPORT BRANCH — emerges solidly from inside the warm-tan trunk below the nest,
  //    climbs diagonally beneath the broader nest belly, hugs the steeper outer wall, and sweeps
  //    upward-outward past the far rim (exact match to Joanna's reference diagram!)
  const heroMain: Tube = {
    pts: [
      [TREE_X, -7.2, 0.0],
      [-7.2, -4.3, 0.0],
      [-2.6, -1.75, 0.0],
      [1.2, -1.04, 0.0],
      [5.0, -0.58, -0.02],
      [7.1, 1.55, -0.08],
      [9.1, 4.35, -0.18],
      [12.2, 7.25, -0.35],
      [15.4, 9.4, -0.6],
    ],
    r0: 2.05,
    r1: 0.14,
    radii: [2.05, 1.52, 1.2, 1.02, 0.86, 0.7, 0.54, 0.34, 0.14],
    kind: 'hero',
  }
  heroBranches.push(heroMain)

  // Two attached cradle fork limbs branching directly OUT of heroMain at u=0.25
  const forkAnchor = sampleCurve(heroMain.pts, 0.25).pos
  const frontCradle: Tube = {
    pts: [
      forkAnchor,
      [-0.6, -1.55, 2.9],
      [3.4, -0.75, 5.4],
      [6.9, 0.85, 6.9],
      [10.2, 1.7, 7.8],
      [13.0, 1.8, 8.4],
    ],
    r0: 0.68,
    r1: 0.11,
    radii: [0.68, 0.54, 0.4, 0.28, 0.18, 0.11],
    kind: 'hero',
  }
  const backCradle: Tube = {
    pts: [
      forkAnchor,
      [-0.6, -1.45, -2.9],
      [3.4, -0.65, -5.5],
      [7.0, 1.35, -7.1],
      [10.6, 2.85, -8.4],
      [13.8, 3.25, -9.2],
    ],
    r0: 0.72,
    r1: 0.11,
    radii: [0.72, 0.57, 0.43, 0.31, 0.19, 0.11],
    kind: 'hero',
  }
  heroBranches.push(frontCradle, backCradle)

  // Lush sculptural evergreen foliage clothing ONLY the outer living tips past the nest
  dressHeroBranchSolid(heroMain, 0.66, 0.98, 8, 1.18)
  dressHeroBranchSolid(frontCradle, 0.46, 0.98, 7, 1.05)
  dressHeroBranchSolid(backCradle, 0.45, 0.98, 7, 1.1)

  // 3. SOLID NON-HOLLOW CORE SKIRTS + ORGANIC OVERLAPPING 3D BOUGH CUSHIONS + KIMI LEAF FANS
  //    Inner core seals 100% of the trunk & interior (zero hollow gaps!);
  //    outer silhouette is rich, sculpted, layered individual fir boughs (zero umbrella cones!)
  const tierHeights: number[] = [
    -28, -23.4, -18.8, -14.2, -9.8, -5.4,
    -1.2, 2.8, 6.8, 10.8,
    14.0, 17.0, 20.0, 23.0, 26.0, 28.9, 31.8, 34.6, 37.3, 39.8, 42.1, 44.1, 45.4,
  ]

  tierHeights.forEach((wy, ti) => {
    const tHeight = Math.max(0, Math.min(1, (wy - (-28)) / (45.4 - (-28))))
    const tc = trunkCenterAt(wy)
    const tr = trunkRadiusAt(wy)
    const fullReach = coniferReachAt(wy) * rand(0.95, 1.08)
    const partForNest = wy > -5.5 && wy < 11.8
    const overNestLift = wy >= 11.8 && wy < 19.5 ? 2.8 * (1 - (wy - 11.8) / 8.5) : 0
    const lobes = wy < 16 ? 8 : wy < 30 ? 7 : wy < 40 ? 6 : 5
    const phase = ti * 1.31 + rand(-0.22, 0.22)
    const droop = Math.max(1.1, fullReach * (0.26 - tHeight * 0.08))
    const thickness = Math.max(1.25, 2.9 - tHeight * 1.4)

    // A) Tucked solid dark-pine inner core skirt (64% of full reach) -> 100% eliminates hollowness!
    const skirt: BoughSkirt = {
      y: wy,
      center: tc,
      trunkR: tr,
      reach: fullReach * 0.64,
      droop: droop * 0.65,
      thickness,
      lobes,
      phase,
      partForNest,
      overNestLift,
      color: ti % 2 === 0 ? PINE[0] : PINE[3],
      underColor: PINE[0],
      seed: Math.floor(r() * 1e6),
    }
    skirts.push(skirt)

    // B) Individual organic 3D sweeping evergreen bough cushions radiating out from the solid core
    //    (breaks up the umbrella silhouette into lush, living, layered Sky: CotL pine boughs!)
    const boughCount = wy < 16 ? 9 : wy < 30 ? 8 : wy < 40 ? 7 : 5
    for (let bi = 0; bi < boughCount; bi++) {
      const a = phase + (bi / boughCount) * Math.PI * 2 + rand(-0.18, 0.18)
      const cosA = Math.cos(a)
      const sinA = Math.sin(a)
      const rx = -sinA
      const rz = cosA

      if (partForNest && cosA > 0.12) continue

      const { reach: innerLobe, lift } = skirtLobeReach(skirt, a)
      const bReach = fullReach * rand(0.86, 1.14)
      if (partForNest && cosA > -0.15 && innerLobe < 0.8) continue

      // Sweeping fir bough start point tucked seamlessly INTO the solid inner core
      const rStart = tr * 0.82 + Math.max(0, innerLobe * 0.3)
      const yStart = wy + thickness * 0.2 + rand(-0.45, 0.45) + lift * 0.35
      const bLen = Math.max(2.0, bReach * 0.88)
      const bWid = Math.max(1.9, bLen * (0.58 - tHeight * 0.08))
      const bThk = Math.max(0.85, bWid * 0.46)
      const slopeY = -0.26 + tHeight * 0.1 + (lift > 0.5 ? 0.24 : 0)
      const bDir = v3Norm([cosA, slopeY, sinA])
      const bUp = v3Norm([-cosA * slopeY, 1, -sinA * slopeY])

      const bPos: V3 = [tc[0] + cosA * rStart, yStart, tc[2] + sinA * rStart]
      const bMidCheck = v3Add(bPos, v3Scale(bDir, bLen * 0.5))
      const bTipCheck = v3Add(bPos, v3Scale(bDir, bLen * 0.92))
      if (insideNestKeepOut(bPos, 0.65) || insideNestKeepOut(bMidCheck, 0.65) || insideNestKeepOut(bTipCheck, 0.62)) {
        continue
      }

      // Primary sweeping evergreen bough cushion
      cushions.push({
        pos: bPos,
        dir: bDir,
        up: bUp,
        length: bLen,
        width: bWid,
        thickness: bThk,
        color: pickPine(tHeight > 0.55 ? PINE_MID : PINE_DEEP),
        seed: Math.floor(r() * 1e6),
      })

      // Paired forked lateral sub-bough cushions fanning out gracefully from mid-bough
      if (bLen > 3.6) {
        const subBase = v3Add(bPos, v3Scale(bDir, bLen * 0.34))
        for (const side of [-1, 1] as const) {
          const sDir = v3Norm(v3Add(v3Add(v3Scale(bDir, 0.82), v3Scale([rx, -0.06, rz], side * 0.55)), [0, -0.08, 0]))
          const sLen = bLen * 0.62 * rand(0.9, 1.12)
          const sTip = v3Add(subBase, v3Scale(sDir, sLen * 0.85))
          if (insideNestKeepOut(sTip, 0.62)) continue
          cushions.push({
            pos: subBase,
            dir: sDir,
            up: bUp,
            length: sLen,
            width: bWid * 0.66,
            thickness: bThk * 0.72,
            color: pickPine(PINE_MID),
            seed: Math.floor(r() * 1e6),
          })
        }
      }

      // C) Rich cascading shingled Kimi-style 3D fir-leaf sprays carpeting the bough surface & tips!
      const sprayRows = bLen > 6.5 ? [0.28, 0.56, 0.82] : [0.35, 0.75]
      for (const row of sprayRows) {
        const pOrigin = v3Add(bPos, v3Scale(bDir, bLen * row))
        pOrigin[1] += bThk * (0.28 * (1 - row * 0.4))
        if (insideNestKeepOut(pOrigin, 0.58)) continue
        const pLen = Math.max(1.5, Math.min(3.3, 1.35 + bLen * 0.24)) * (1 - row * 0.16)
        const pWid = pLen * 0.5
        const pThk = pLen * 0.18

        for (const spread of [-0.42, 0, 0.42]) {
          const lDir = v3Norm(v3Add(v3Add(bDir, v3Scale([rx, -0.04, rz], spread)), [0, rand(-0.08, 0.12), 0]))
          const tip = v3Add(pOrigin, v3Scale(lDir, pLen * 0.8))
          if (insideNestKeepOut(tip, 0.58)) continue
          plumes.push({
            pos: pOrigin,
            dir: lDir,
            up: bUp,
            length: pLen * (spread === 0 ? 1.08 : 0.9) * rand(0.9, 1.14),
            width: pWid * rand(0.9, 1.14),
            thickness: pThk,
            color: pickPine(row > 0.65 || tHeight > 0.65 ? PINE_LIGHT : PINE_MID),
          })
        }
      }
    }
  })

  // 4. GRACEFUL SOLID SPIRE APEX CROWN (y = 44.5 .. 48.0)
  const apex = trunkCenterAt(TRUNK_TOP)
  cushions.push({
    pos: [apex[0], apex[1] - 1.5, apex[2]],
    dir: [0, 1, 0],
    up: [1, 0, 0],
    length: 3.4,
    width: 2.2,
    thickness: 2.2,
    color: PINE[4],
    seed: 91021,
  })
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2
    plumes.push({
      pos: [apex[0], apex[1] - 0.7, apex[2]],
      dir: v3Norm([Math.cos(a) * 0.34, 0.94, Math.sin(a) * 0.34]),
      up: [Math.cos(a), 0.2, Math.sin(a)],
      length: 2.4,
      width: 0.95,
      thickness: 0.3,
      color: pickPine(PINE_LIGHT),
    })
  }

  // 5. DENSE ROLLING MISTY CONIFER SEA STRETCHING TO THE HORIZON (inspired by Joanna's forest canopy refs!)
  //    Planted directly ON valleyFloorY(x, z) so trees blanket rolling forested ridges in layered groves!
  const forest: DistantTree[] = []
  const rings: { rMin: number; rMax: number; count: number; hMin: number; hMax: number; tierScale: number }[] = [
    { rMin: 22, rMax: 42, count: 32, hMin: 18, hMax: 28, tierScale: 0.16 },
    { rMin: 40, rMax: 68, count: 52, hMin: 20, hMax: 33, tierScale: 0.15 },
    { rMin: 66, rMax: 102, count: 68, hMin: 22, hMax: 37, tierScale: 0.13 },
    { rMin: 100, rMax: 145, count: 64, hMin: 25, hMax: 42, tierScale: 0.11 },
    { rMin: 142, rMax: 195, count: 54, hMin: 28, hMax: 46, tierScale: 0.09 },
  ]
  for (const ring of rings) {
    for (let i = 0; i < ring.count; i++) {
      // Gentle grove clustering like a real mountain forest canopy
      const baseA = (i / ring.count) * Math.PI * 2
      const a = baseA + Math.sin(baseA * 5 + ring.rMin) * 0.12 + rand(-0.14, 0.14)
      const rad = rand(ring.rMin, ring.rMax)
      const x = Math.cos(a) * rad
      const z = Math.sin(a) * rad
      if (Math.hypot(x - TREE_X, z - TREE_Z) < 18.5) continue
      const yBase = valleyFloorY(x, z) - 2.0
      const height = rand(ring.hMin, ring.hMax)
      forest.push({
        x,
        yBase,
        z,
        height,
        radius: height * rand(0.24, 0.35),
        tiers: Math.max(4, Math.round(4 + height * ring.tierScale)),
        seed: Math.floor(r() * 1e6),
        colorIndex: Math.floor(r() * PINE.length),
      })
    }
  }

  // 6. SKY: CHILDREN OF THE LIGHT BILLOWING MIST RIVERS & HORIZON CLOUDS
  //    Weaving BETWEEN the pine ridges & along the horizon — never blocking the hero trunk!
  const clouds: CloudBank[] = []
  const cloudBands: { count: number; rMin: number; rMax: number; yOffMin: number; yOffMax: number; baseRMin: number; baseRMax: number }[] = [
    // Inner valley mist ribbons threading cleanly between foreground conifer tops
    { count: 22, rMin: 32, rMax: 85, yOffMin: 12, yOffMax: 22, baseRMin: 4.5, baseRMax: 7.2 },
    // Mid-forest sweeping mist rivers curling across the rolling canopy ridges (like images.jpg!)
    { count: 26, rMin: 82, rMax: 165, yOffMin: 14, yOffMax: 26, baseRMin: 7.5, baseRMax: 12.0 },
    // Distant Sky: CotL billowing horizon cloud deck hugging the far mountain silhouettes
    { count: 22, rMin: 165, rMax: 265, yOffMin: 10, yOffMax: 28, baseRMin: 12.0, baseRMax: 20.0 },
  ]
  for (const band of cloudBands) {
    for (let i = 0; i < band.count; i++) {
      const a = (i / band.count) * Math.PI * 2 + rand(-0.22, 0.22)
      const rad = rand(band.rMin, band.rMax)
      const cx = Math.cos(a) * rad
      const cz = Math.sin(a) * rad
      if (Math.hypot(cx - TREE_X, cz - TREE_Z) < 26) continue
      const py = valleyFloorY(cx, cz) + rand(band.yOffMin, band.yOffMax)
      const lumps: CloudBank['lumps'] = []
      const lumpCount = 5 + Math.floor(r() * 4)
      for (let j = 0; j < lumpCount; j++) {
        const la = (j / lumpCount) * Math.PI * 2 + rand(-0.4, 0.4)
        const baseR = rand(band.baseRMin, band.baseRMax)
        const ld = j === 0 ? 0 : baseR * rand(0.9, 1.8)
        lumps.push({
          off: [Math.cos(la) * ld * 1.45, rand(-baseR * 0.14, baseR * 0.22), Math.sin(la) * ld * 0.9],
          rx: baseR * rand(1.35, 1.9),
          ry: baseR * rand(0.32, 0.52),
          rz: baseR * rand(1.05, 1.45),
        })
      }
      clouds.push({
        pos: [cx, py, cz],
        lumps,
        drift: 0.04 + r() * 0.08,
      })
    }
  }

  return { trunk, heroBranches, branches, skirts, cushions, plumes, forest, clouds }
}

// ---------- the flower (the first placeable prop) ----------
export type FlowerSpec = {
  stem: V3[]
  leaves: { pos: V3; rotZ: number }[]
  petals: { pos: V3; rotY: number; tilt: number; color: string }[]
  heartColor: string
}
export function genFlower(): FlowerSpec {
  const petals: FlowerSpec['petals'] = []
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2
    petals.push({
      pos: [Math.cos(a) * 0.26, 0.05, Math.sin(a) * 0.26],
      rotY: -a + Math.PI / 2,
      tilt: 0.35,
      color: pick(POPPY),
    })
  }
  return {
    stem: [[0, 0, 0], [0.05, 0.4, 0.02], [-0.03, 0.8, 0.05], [0.02, 1.05, 0.02]],
    leaves: [
      { pos: [-0.18, 0.45, 0], rotZ: -0.7 },
      { pos: [0.18, 0.5, 0], rotZ: 0.7 },
    ],
    petals,
    heartColor: '#3a2a1a',
  }
}

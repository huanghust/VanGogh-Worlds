import { describe, expect, it } from 'vitest'
import {
  bowlOuterY,
  CUP_Y,
  FLOOR_R,
  genTree,
  insideNestKeepOut,
  PINE,
  RIM_R,
  RIM_Y,
  sampleCurve,
  skirtLobeReach,
  TREE_X,
  trunkCenterAt,
  trunkRadiusAt,
  type V3,
} from './nestSpec'

function distPointToSeg(p: V3, a: V3, b: V3): number {
  const abx = b[0] - a[0]
  const aby = b[1] - a[1]
  const abz = b[2] - a[2]
  const apx = p[0] - a[0]
  const apy = p[1] - a[1]
  const apz = p[2] - a[2]
  const lenSq = abx * abx + aby * aby + abz * abz
  const t = lenSq > 1e-8 ? Math.max(0, Math.min(1, (apx * abx + apy * aby + apz * abz) / lenSq)) : 0
  return Math.hypot(apx - abx * t, apy - aby * t, apz - abz * t)
}

function minDistToCurve(p: V3, pts: V3[], samples = 48): number {
  let best = Infinity
  let prev = sampleCurve(pts, 0).pos
  for (let i = 1; i <= samples; i++) {
    const cur = sampleCurve(pts, i / samples).pos
    const d = distPointToSeg(p, prev, cur)
    if (d < best) best = d
    prev = cur
  }
  return best
}

describe('NestTree geometry invariants (Antigravity x Kimi Sky CotL collab)', () => {
  it('generates a deterministic tree across repeated calls', () => {
    const a = genTree()
    const b = genTree()
    expect(a.skirts.length).toBe(b.skirts.length)
    expect(a.cushions.length).toBe(b.cushions.length)
    expect(a.plumes.length).toBe(b.plumes.length)
    expect(a.heroBranches).toEqual(b.heroBranches)
    expect(a.plumes[0]).toEqual(b.plumes[0])
  })

  it('positions the solid trunk touching/snugly overlapping the nest outer rim without invading the floor', () => {
    const tc = trunkCenterAt(RIM_Y)
    const tr = trunkRadiusAt(RIM_Y)
    const trunkRightEdge = tc[0] + tr
    // Outer nest rim (-RIM_R = -7.2) kisses/slightly overlaps the warm trunk bark (~-6.97),
    // while staying well clear of the spacious inner floor (-FLOOR_R = -5.55)
    expect(trunkRightEdge).toBeGreaterThan(-RIM_R - 0.35)
    expect(trunkRightEdge).toBeLessThan(-FLOOR_R - 0.8)
    expect(tr).toBeGreaterThan(4.5)
    expect(TREE_X).toBeLessThan(-10)
  })

  it('anchors the hero support branch inside the trunk, cradles beneath the nest, and clears the outer rim', () => {
    const spec = genTree()
    const heroMain = spec.heroBranches[0]
    expect(heroMain).toBeDefined()

    // Starts deeply inside the solid trunk
    const start = heroMain.pts[0]
    const tcStart = trunkCenterAt(start[1])
    expect(Math.hypot(start[0] - tcStart[0], start[2] - tcStart[2])).toBeLessThan(0.5)

    // Never pierces the inner straw floor or inner bowl cavity along its sweep
    for (let i = 0; i <= 60; i++) {
      const u = i / 60
      const { pos } = sampleCurve(heroMain.pts, u)
      const scaled = u * (heroMain.radii!.length - 1)
      const idx = Math.min(heroMain.radii!.length - 2, Math.floor(scaled))
      const f = scaled - idx
      const rad = heroMain.radii![idx] + (heroMain.radii![idx + 1] - heroMain.radii![idx]) * f
      const r = Math.hypot(pos[0], pos[2])
      if (r <= FLOOR_R) {
        expect(pos[1] + rad).toBeLessThan(CUP_Y - 0.15)
      } else if (r <= RIM_R) {
        expect(pos[1] + rad).toBeLessThan(bowlOuterY(r) + 0.12)
      }
    }

    // Sweeps diagonally upward-outward past the nest rim
    const end = heroMain.pts[heroMain.pts.length - 1]
    expect(end[0]).toBeGreaterThan(RIM_R + 5)
    expect(end[1]).toBeGreaterThan(RIM_Y + 3)

    // Cradle fork arms attach strictly onto heroMain (zero floating!)
    for (const arm of spec.heroBranches.slice(1)) {
      expect(minDistToCurve(arm.pts[0], heroMain.pts, 80)).toBeLessThan(0.05)
    }
  })

  it('has ZERO floating branches (every support limb starts inside the trunk)', () => {
    const spec = genTree()
    for (const b of spec.branches) {
      const start = b.pts[0]
      const tc = trunkCenterAt(start[1])
      const tr = trunkRadiusAt(start[1])
      expect(Math.hypot(start[0] - tc[0], start[2] - tc[2])).toBeLessThanOrEqual(tr * 0.5)
    }
  })

  it('keeps all solid skirts, cushions, and Kimi-palette plumes out of the nest bowl and skywell', () => {
    const spec = genTree()
    const pineSet = new Set<string>(PINE)

    expect(spec.skirts.length).toBeGreaterThanOrEqual(18)
    expect(spec.cushions.length).toBeGreaterThan(25)
    expect(spec.plumes.length).toBeGreaterThan(400)

    // Every skirt at nest elevation parts cleanly around the nest alcove (+x)
    for (const skirt of spec.skirts) {
      expect(pineSet.has(skirt.color)).toBe(true)
      expect(pineSet.has(skirt.underColor)).toBe(true)
      if (skirt.partForNest) {
        const towardNest = skirtLobeReach(skirt, 0)
        expect(towardNest.reach).toBeLessThan(0.05)
      }
    }

    for (const c of spec.cushions) {
      expect(pineSet.has(c.color)).toBe(true)
      expect(insideNestKeepOut(c.pos, 0.55)).toBe(false)
    }

    for (const p of spec.plumes) {
      expect(pineSet.has(p.color)).toBe(true)
      expect(insideNestKeepOut(p.pos, 0.5)).toBe(false)
    }
  })
})

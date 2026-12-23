import { groundHeight } from './terrain'
import { BOULDER_ROW0, boulderAt } from './boulderSpec'
import { HEDGE_ROW0, hedgeAt } from './hedgeSpec'
import type { MapId } from './maps'

// perchable spots around the field's edge: fence post tops in the wheatfield,
// shrub crests in Auvers, boulder crests in the crowfield. All deterministic
// (the same math the renderers use), so every client agrees on exactly where
// a perched bird sits — ON the crest.
const FENCE_R = 68
const POST_H = 1.3

export const PERCH_ICON_SIZE = 36
export const PERCH_ICON_OFFSET_Y = 8
export const PERCH_ICON_HIT_RADIUS = PERCH_ICON_SIZE / 2 + 4

export type PerchPoint = { x: number; y: number; z: number }

export type PerchMarker = {
  x: number
  y: number
  key: number
  point: PerchPoint
  hovered: boolean
}

export function perchMarkerCenter(m: Pick<PerchMarker, 'x' | 'y'>): { x: number; y: number } {
  return { x: m.x, y: m.y - PERCH_ICON_OFFSET_Y - PERCH_ICON_SIZE / 2 }
}

// returns the floating perch icon hit by a screen-space click/crosshair point,
// or null when the click did not land on any visible perch icon
export function findHitPerchMarker(
  markers: readonly PerchMarker[],
  clickX: number,
  clickY: number,
  radius = PERCH_ICON_HIT_RADIUS
): PerchMarker | null {
  let best: PerchMarker | null = null
  let bestD = radius
  for (const m of markers) {
    const c = perchMarkerCenter(m)
    const d = Math.hypot(clickX - c.x, clickY - c.y)
    if (d <= bestD) {
      bestD = d
      best = m
    }
  }
  return best
}

export function perchPoints(map: MapId): PerchPoint[] {
  // No sitting on the nest sides — players move and relax freely inside the nest.
  if (map === 'nest') return []
  if (map === 'crowfield') {
    const pts: PerchPoint[] = []
    for (let i = 0; i < BOULDER_ROW0; i++) {
      const b = boulderAt(i)
      pts.push({ x: b.x, y: b.top, z: b.z })
    }
    return pts
  }
  if (map === 'auvers') {
    const pts: PerchPoint[] = []
    for (let i = 0; i < HEDGE_ROW0; i++) {
      const s = hedgeAt(i)
      pts.push({ x: s.x, y: s.top, z: s.z })
    }
    return pts
  }
  const pts: PerchPoint[] = []
  const SEG = 64
  for (let i = 0; i < SEG; i++) {
    const a = (i / SEG) * Math.PI * 2
    const x = Math.cos(a) * FENCE_R
    const z = Math.sin(a) * FENCE_R
    pts.push({ x, y: groundHeight(x, z, map) + POST_H, z })
  }
  return pts
}

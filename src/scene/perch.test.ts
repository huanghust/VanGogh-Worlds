import { describe, expect, it } from 'vitest'
import {
  findHitPerchMarker,
  PERCH_ICON_HIT_RADIUS,
  perchMarkerCenter,
  perchPoints,
  type PerchMarker,
} from './perch'

describe('perch rules', () => {
  it('returns no perch spots anywhere in the nest', () => {
    expect(perchPoints('nest')).toEqual([])
  })

  it('keeps perimeter perch spots in all three paintings', () => {
    expect(perchPoints('wheatfield').length).toBeGreaterThan(0)
    expect(perchPoints('auvers').length).toBeGreaterThan(0)
    expect(perchPoints('crowfield').length).toBeGreaterThan(0)
  })

  it('matches only clicks directly on a visible perch icon, never on the fence below it', () => {
    const post = { x: 0, y: 1.3, z: 68 }
    const marker: PerchMarker = { x: 640, y: 360, key: 0, point: post, hovered: false }
    const center = perchMarkerCenter(marker)

    // Clicking the center or edge of the floating icon hits the marker
    expect(findHitPerchMarker([marker], center.x, center.y)).toBe(marker)
    expect(findHitPerchMarker([marker], center.x + PERCH_ICON_HIT_RADIUS - 1, center.y)).toBe(marker)

    // Clicking the fence post below the icon does NOT hit the marker
    expect(findHitPerchMarker([marker], marker.x, marker.y + 40)).toBeNull()
    expect(findHitPerchMarker([marker], marker.x, marker.y + 120)).toBeNull()

    // Clicking anywhere when no icon is shown never perches
    expect(findHitPerchMarker([], center.x, center.y)).toBeNull()
  })

  it('picks the closest icon when two floating perch icons are near each other', () => {
    const a: PerchMarker = { x: 600, y: 360, key: 1, point: { x: 1, y: 1, z: 68 }, hovered: false }
    const b: PerchMarker = { x: 632, y: 360, key: 2, point: { x: 2, y: 1, z: 68 }, hovered: false }
    const ca = perchMarkerCenter(a)
    const cb = perchMarkerCenter(b)

    expect(findHitPerchMarker([a, b], ca.x + 4, ca.y)).toBe(a)
    expect(findHitPerchMarker([a, b], cb.x - 4, cb.y)).toBe(b)
  })
})

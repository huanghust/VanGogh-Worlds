import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useFrame, useThree } from '@react-three/fiber'
import { groundHeight } from './terrain'
import { MIN_H, MAX_H } from './PlayerControls'
import {
  findHitPerchMarker,
  PERCH_ICON_OFFSET_Y,
  PERCH_ICON_SIZE,
  perchPoints,
  type PerchMarker,
  type PerchPoint,
} from './perch'
import type { MapId } from './maps'
import type { PresenceState } from './presence'

// perching: fly close to a fence post, shrub crown, or boulder and click its
// floating perch icon to glide down and settle on it — wings folded, free to
// look around, movement keys (or the takeoff button) take off again. Clicking
// the fences/shrubs/boulders directly never perches.
//
// In unlocked / touch mode, the floating icon <button> handles clicks directly.
// In pointer-lock mode (no free cursor), clicking checks ONLY whether the
// center crosshair is directly over a visible floating perch icon.
const SNAP_DIST = 40
const SETTLE_DIST = 0.4
const MARKER_RANGE = 5.5 // icons appear only near the perimeter wall
const MARKER_MARGIN = 40 // px from screen edge before the icon hides
const MARKER_TOP_MARGIN = PERCH_ICON_SIZE + PERCH_ICON_OFFSET_Y + 8

export function PerchController({
  perch,
  map,
  paused,
  presenceRef,
  heightRef,
  perchedRef,
  ledRef,
  joystick,
  birdRefs,
  markersRef,
  onPerch,
  onSettled,
  onTakeoff,
}: {
  perch: PerchPoint | null
  map: MapId
  paused: boolean
  presenceRef: React.MutableRefObject<PresenceState>
  heightRef: React.MutableRefObject<number>
  perchedRef: React.MutableRefObject<boolean> // movement lock while gliding down / settled
  ledRef: React.MutableRefObject<boolean> // no perching while holding hands
  joystick: React.MutableRefObject<{ x: number; y: number }>
  birdRefs: React.MutableRefObject<Map<string, THREE.Group>>
  markersRef: React.MutableRefObject<PerchMarker[]> // floating perch icons (screen px)
  onPerch: (p: PerchPoint) => void
  onSettled: (settled: boolean) => void
  onTakeoff: () => void
}) {
  const { camera, size } = useThree()
  const pts = useMemo(() => perchPoints(map), [map])
  const settledRef = useRef(false)
  const tmp = useRef({ v: new THREE.Vector3(), e: new THREE.Euler() })

  // pointer-lock icon click: ONLY triggers when the center crosshair is aimed
  // directly at a visible floating perch icon (never on fences/shrubs/boulders).
  // Unlocked / touch clicks are handled directly by the <button> in PerchMarkers.
  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if ((e.target as HTMLElement | null)?.closest?.('[data-ui]')) return
      if (paused || ledRef.current || perch) return
      if (!document.pointerLockElement) return

      const cx = size.width / 2
      const cy = size.height / 2

      // birds win the click — tapping a friend perched nearby opens their menu instead
      const v = tmp.current.v
      for (const g of birdRefs.current.values()) {
        g.getWorldPosition(v).project(camera)
        if (v.z > 1) continue
        const px = (v.x * 0.5 + 0.5) * size.width
        const py = (-v.y * 0.5 + 0.5) * size.height
        if (Math.hypot(px - cx, py - cy) < 40) return
      }

      const hit = findHitPerchMarker(markersRef.current, cx, cy)
      if (hit) {
        onPerch(hit.point)
        e.stopPropagation() // clicking the perch icon is not a wheat gust
      }
    }
    window.addEventListener('click', onClick, true)
    return () => {
      window.removeEventListener('click', onClick, true)
    }
  }, [camera, size, paused, ledRef, perch, birdRefs, markersRef, onPerch])

  useFrame((state, delta) => {
    // floating perch icons: nearby posts that are actually on screen right now
    const out = markersRef.current
    out.length = 0
    if (!perch && !paused && !ledRef.current && pts.length > 0) {
      const cam = state.camera
      const { v } = tmp.current
      for (let i = 0; i < pts.length; i++) {
        const p = pts[i]
        const dx = p.x - cam.position.x
        const dz = p.z - cam.position.z
        if (dx * dx + dz * dz > MARKER_RANGE * MARKER_RANGE) continue
        v.set(p.x, p.y + 0.75, p.z).project(cam)
        if (v.z > 1) continue // behind
        const sx = (v.x * 0.5 + 0.5) * size.width
        const sy = (-v.y * 0.5 + 0.5) * size.height
        if (sx < MARKER_MARGIN || sx > size.width - MARKER_MARGIN) continue
        if (sy < MARKER_TOP_MARGIN || sy > size.height - MARKER_MARGIN) continue
        out.push({ x: sx, y: sy, key: i, point: p, hovered: false })
      }
      if (document.pointerLockElement && out.length > 0) {
        const hit = findHitPerchMarker(out, size.width / 2, size.height / 2)
        if (hit) hit.hovered = true
      }
    }
    if (!perch) {
      perchedRef.current = false
      if (settledRef.current) {
        settledRef.current = false
        onSettled(false)
      }
      return
    }
    if (paused) return
    perchedRef.current = true
    const cam = state.camera
    const { e: euler } = tmp.current

    // the post itself sits OUTSIDE the movement fence (r 68 vs BOUND 66.5),
    // so the camera anchors just inside the ring — otherwise PlayerControls'
    // boundary clamp and this pull fight forever and the bird never settles.
    // the reported bird still lands exactly ON the post
    const pr = Math.hypot(perch.x, perch.z)
    const eyeScale = (pr - 2.2) / pr
    const eyeX = perch.x * eyeScale
    const eyeZ = perch.z * eyeScale

    // glide down to the perch (same capped-speed pull as the handhold follow)
    const dx = eyeX - cam.position.x
    const dz = eyeZ - cam.position.z
    const dist = Math.hypot(dx, dz)
    if (dist > SNAP_DIST) {
      cam.position.x = eyeX
      cam.position.z = eyeZ
    } else if (dist > 0.02) {
      const speed = Math.min(10, 3 + dist * 2)
      const step = Math.min(dist, speed * delta)
      cam.position.x += (dx / dist) * step
      cam.position.z += (dz / dist) * step
    }

    // eye height: just above the perch top, written through heightRef so
    // PlayerControls' terrain math keeps owning camera.y
    const gh = groundHeight(cam.position.x, cam.position.z, map)
    const targetH = THREE.MathUtils.clamp(perch.y + 0.5 - gh, MIN_H, MAX_H)
    heightRef.current += (targetH - heightRef.current) * Math.min(1, delta * 3)

    const settled = dist < SETTLE_DIST
    if (settled !== settledRef.current) {
      settledRef.current = settled
      onSettled(settled)
    }
    if (settled) {
      // the bird sits ON the post — friends see it there, wings folded
      euler.setFromQuaternion(cam.quaternion, 'YXZ')
      presenceRef.current = { x: perch.x, y: perch.y + 0.08, z: perch.z, yaw: euler.y }
      // pushing the touch joystick hops off again
      if (Math.hypot(joystick.current.x, joystick.current.y) > 0.4) onTakeoff()
    }
  })

  return null
}

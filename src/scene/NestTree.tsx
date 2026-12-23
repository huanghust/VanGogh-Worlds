import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useFrame } from '@react-three/fiber'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import {
  genTree,
  mulberry32,
  PINE,
  sampleCurve,
  skirtLobeReach,
  valleyFloorY,
  type BoughSkirt,
  type BranchCushion,
  type CloudBank,
  type DistantTree,
  type LeafPlume,
  type Tube,
} from './nestSpec'

// Antigravity × Kimi collaboration — Sky: Children of the Light inspired great conifer:
// - Kimi's warm honey-tan painted bark & approved PINE fir-green palette
// - Solid, non-hollow sculpted 3D drooping conifer bough tiers + shingled Kimi-style leaf plumes
// - Connected massive solid trunk flush against the nest rim + diagonal hero support branch
// - Smooth-shaded Sky: CotL billowing cloud sea + stylized 3D pine forest + 4-mood Aviary mist

export type NestMood = 'dawn' | 'day' | 'dusk' | 'night'

const MOOD_CLOUD: Record<
  NestMood,
  { color: string; mistColor: string; opacity: number; mist: number; canopyMist: number; nestMist: number }
> = {
  dawn:  { color: '#f7fafc', mistColor: '#edf3f7', opacity: 0.96, mist: 0.34, canopyMist: 0.28, nestMist: 0.13 },
  day:   { color: '#eef4fa', mistColor: '#eef5fb', opacity: 0.92, mist: 0.18, canopyMist: 0.05, nestMist: 0.03 },
  dusk:  { color: '#f0b080', mistColor: '#f6be92', opacity: 0.90, mist: 0.24, canopyMist: 0.09, nestMist: 0.05 },
  night: { color: '#1b2e58', mistColor: '#364f82', opacity: 0.88, mist: 0.16, canopyMist: 0.04, nestMist: 0.02 },
}

// ---------- 1. Parallel-transport smooth solid bark tubes (outward-wound!) ----------

function buildOrganicTube(tube: Tube): THREE.BufferGeometry {
  const { pts, r0, r1, kind, radii } = tube
  // Slightly low-poly organic wood (9-sided trunk, 6-sided hexagonal branches — not round, not triangular!)
  const radial = kind === 'trunk' ? 9 : kind === 'hero' ? 6 : 5
  const segs = kind === 'trunk' ? 20 : kind === 'hero' ? 16 : 9

  const samples: { p: THREE.Vector3; t: THREE.Vector3; r: number; u: number }[] = []
  for (let i = 0; i <= segs; i++) {
    const u = i / segs
    const { pos, tangent } = sampleCurve(pts, u)
    let r: number
    if (radii && radii.length === pts.length) {
      const scaled = u * (radii.length - 1)
      const idx = Math.min(radii.length - 2, Math.floor(scaled))
      const f = scaled - idx
      r = radii[idx] + (radii[idx + 1] - radii[idx]) * f
    } else {
      r = r0 + (r1 - r0) * Math.pow(u, 0.85)
    }
    // Subtle organic wood knot/diameter irregularity along the limb
    const knot = 1 + (kind === 'hero' ? 0.045 : 0.025) * Math.sin(u * 19 + r0 * 7)
    samples.push({
      p: new THREE.Vector3(...pos),
      t: new THREE.Vector3(...tangent).normalize(),
      r: r * knot,
      u,
    })
  }

  // Rotation-minimizing frames — prevents kinks & twisted branches
  const normals: THREE.Vector3[] = []
  const binormals: THREE.Vector3[] = []
  const t0 = samples[0].t
  const refAxis = Math.abs(t0.y) < 0.9 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0)
  let N = new THREE.Vector3().crossVectors(t0, refAxis).normalize()
  let B = new THREE.Vector3().crossVectors(t0, N).normalize()
  normals.push(N.clone())
  binormals.push(B.clone())

  const rotQ = new THREE.Quaternion()
  for (let i = 1; i <= segs; i++) {
    rotQ.setFromUnitVectors(samples[i - 1].t, samples[i].t)
    N = N.clone().applyQuaternion(rotQ).normalize()
    N.addScaledVector(samples[i].t, -N.dot(samples[i].t)).normalize()
    B = new THREE.Vector3().crossVectors(samples[i].t, N).normalize()
    normals.push(N)
    binormals.push(B)
  }

  const pos: number[] = []
  const norm: number[] = []
  const uv: number[] = []
  const idx: number[] = []

  const vRepeat = kind === 'trunk' ? 8 : kind === 'hero' ? 4 : 2.5
  const uRepeat = kind === 'trunk' ? 2 : 1
  const fluteAmp = kind === 'trunk' ? 0.048 : kind === 'hero' ? 0.052 : 0.025

  for (let i = 0; i <= segs; i++) {
    const { p, r, u } = samples[i]
    const nVec = normals[i]
    const bVec = binormals[i]
    for (let j = 0; j <= radial; j++) {
      const a = (j / radial) * Math.PI * 2
      const cos = Math.cos(a)
      const sin = Math.sin(a)
      const flute = 1 + fluteAmp * Math.sin(a * 3 + u * 10) + fluteAmp * 0.45 * Math.cos(a * 5 - u * 7)
      const rr = r * flute
      const nx = cos * nVec.x + sin * bVec.x
      const ny = cos * nVec.y + sin * bVec.y
      const nz = cos * nVec.z + sin * bVec.z
      pos.push(p.x + nx * rr, p.y + ny * rr, p.z + nz * rr)
      norm.push(nx, ny, nz)
      uv.push((j / radial) * uRepeat, u * vRepeat)
    }
  }

  for (let i = 0; i < segs; i++) {
    for (let j = 0; j < radial; j++) {
      const a = i * (radial + 1) + j
      const b = a + radial + 1
      // Outward CCW winding so the trunk & branches are 100% solid
      idx.push(a, a + 1, b, b, a + 1, b + 1)
    }
  }

  // Smooth rounded tip cap so no branch ever shows an open cut end
  const tip = samples[segs]
  const tipCenterIdx = pos.length / 3
  const tipPoint = tip.p.clone().addScaledVector(tip.t, tip.r * 1.1)
  pos.push(tipPoint.x, tipPoint.y, tipPoint.z)
  norm.push(tip.t.x, tip.t.y, tip.t.z)
  uv.push(0.5, vRepeat + 0.1)
  const lastRingStart = segs * (radial + 1)
  for (let j = 0; j < radial; j++) {
    idx.push(lastRingStart + j, lastRingStart + j + 1, tipCenterIdx)
  }

  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('normal', new THREE.Float32BufferAttribute(norm, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  g.setIndex(idx)
  return g
}

// ---------- 2. Kimi's exact warm honey-tan painted bark material ----------

function makeKimiBarkMaterial(): THREE.MeshStandardMaterial {
  const r = mulberry32(4711)
  const W = 512
  const H = 512
  const c = document.createElement('canvas')
  c.width = W
  c.height = H
  const x = c.getContext('2d')!
  x.fillStyle = '#a4855d'
  x.fillRect(0, 0, W, H)

  const bump = document.createElement('canvas')
  bump.width = W
  bump.height = H
  const b = bump.getContext('2d')!
  b.fillStyle = '#808080'
  b.fillRect(0, 0, W, H)

  const drawWrapped = (
    ctx: CanvasRenderingContext2D,
    x0: number,
    y0: number,
    len: number,
    sway: number,
    w: number,
    strokeStyle: string,
    alpha: number
  ) => {
    ctx.strokeStyle = strokeStyle
    ctx.globalAlpha = alpha
    ctx.lineWidth = w
    ctx.lineCap = 'round'
    for (const ox of [-W, 0, W]) {
      for (const oy of [-H, 0, H]) {
        const sx = x0 + ox
        const sy = y0 + oy
        if (sx < -50 || sx > W + 50 || sy < -len - 30 || sy > H + 30) continue
        ctx.beginPath()
        ctx.moveTo(sx, sy)
        ctx.bezierCurveTo(
          sx + sway,
          sy + len * 0.33,
          sx - sway * 0.8,
          sy + len * 0.66,
          sx + sway * 0.35,
          sy + len
        )
        ctx.stroke()
      }
    }
    ctx.globalAlpha = 1
  }

  // Pass 1: bold, thick deep vertical bark furrows for tangible tactile bark relief
  for (let i = 0; i < 95; i++) {
    const x0 = r() * W
    const y0 = r() * H
    const len = 110 + r() * 200
    const sway = (r() - 0.5) * 26
    const w = 10 + r() * 14
    drawWrapped(x, x0, y0, len, sway, w, r() < 0.5 ? '#74593c' : '#856746', 0.52)
    drawWrapped(b, x0, y0, len, sway, w * 1.05, '#3e3e3e', 0.65)
  }

  // Pass 2: thick, expressive painterly warm honey-tan bark plates (Kimi's palette, bolder brush feel!)
  const tones = ['#b5966c', '#987952', '#c4a47a', '#8c6e4a', '#cfa878', '#ad8c62']
  for (let i = 0; i < 165; i++) {
    const tone = tones[Math.floor(r() * tones.length)]
    const w = 12 + r() * 18
    const x0 = r() * W
    const y0 = r() * H
    const len = 85 + r() * 175
    const sway = (r() - 0.5) * 22
    const alpha = 0.48 + r() * 0.36
    drawWrapped(x, x0, y0, len, sway, w, tone, alpha)
    drawWrapped(b, x0, y0, len, sway, w * 0.9, r() > 0.4 ? '#c4c4c4' : '#dedede', 0.52)
  }

  // Pass 3: thick sunlit warm ochre impasto highlights along outer bark ridges
  for (let i = 0; i < 75; i++) {
    const x0 = r() * W
    const y0 = r() * H
    const len = 55 + r() * 115
    const sway = (r() - 0.5) * 14
    const w = 7 + r() * 10
    drawWrapped(x, x0, y0, len, sway, w, r() < 0.6 ? '#d4b68a' : '#c7a77b', 0.38)
    drawWrapped(b, x0, y0, len, sway, w * 0.8, '#ececec', 0.45)
  }

  const map = new THREE.CanvasTexture(c)
  map.colorSpace = THREE.SRGBColorSpace
  map.wrapS = map.wrapT = THREE.RepeatWrapping
  const bumpMap = new THREE.CanvasTexture(bump)
  bumpMap.wrapS = bumpMap.wrapT = THREE.RepeatWrapping

  return new THREE.MeshStandardMaterial({
    color: '#d8bc8e',
    map,
    bumpMap,
    bumpScale: 0.92,
    roughness: 0.95,
    flatShading: true,
  })
}

// ---------- 3. Solid non-hollow 3D sculpted conifer bough skirts ----------

function buildBoughSkirtGeometry(skirt: BoughSkirt): THREE.BufferGeometry {
  const A_SEGS = 44
  const RINGS = 6
  const srng = mulberry32(skirt.seed)

  // Slight organic per-angle jitter baked consistently around the circle
  const aJitter = Array.from({ length: A_SEGS }, () => (srng() - 0.5) * 0.08)

  const pos: number[] = []
  const col: number[] = []
  const idx: number[] = []

  const topCol = new THREE.Color(skirt.color)
  const tipCol = new THREE.Color(PINE[4]) // sunlit Kimi sage-pine on outer sweeping ridges
  const underCol = new THREE.Color(skirt.underColor)
  const cTmp = new THREE.Color()

  const { center, trunkR, droop, thickness } = skirt

  // Emit 6 closed radial rings: top collar -> shoulder -> outer sweep -> scalloped tip -> under rim -> bottom collar
  for (let ri = 0; ri < RINGS; ri++) {
    for (let ai = 0; ai <= A_SEGS; ai++) {
      const aWrap = ai % A_SEGS
      const a = (aWrap / A_SEGS) * Math.PI * 2
      const cosA = Math.cos(a)
      const sinA = Math.sin(a)

      const { reach: rawReach, lift } = skirtLobeReach(skirt, a)
      const lobeR = rawReach * (1 + aJitter[aWrap])
      // Ridge boost where a sweeping bough lobe peaks outward (gives thick sculpted conifer ribs!)
      const ridgeNorm = skirt.reach > 0.1 ? Math.max(0, Math.min(1, lobeR / (skirt.reach * 1.06))) : 0

      let rad: number
      let yOff: number
      if (ri === 0) {
        // Top inner collar tucked cleanly inside the trunk
        rad = trunkR * 0.76
        yOff = thickness * 0.68
        cTmp.copy(underCol).lerp(topCol, 0.45)
      } else if (ri === 1) {
        // Cushioned evergreen shoulder sweeping off the trunk
        rad = trunkR * 0.84 + lobeR * 0.4
        yOff = thickness * (0.42 + ridgeNorm * 0.16) - droop * 0.22 + lift * 0.35
        cTmp.copy(topCol)
      } else if (ri === 2) {
        // Sweeping mid-outer drooping bough slope
        rad = trunkR * 0.88 + lobeR * 0.78
        yOff = thickness * (0.14 + ridgeNorm * 0.12) - droop * 0.66 + lift * 0.74
        cTmp.copy(topCol).lerp(tipCol, ridgeNorm * 0.42)
      } else if (ri === 3) {
        // Outer scalloped evergreen bough tip (gently upturned fir tip!)
        rad = trunkR * 0.9 + lobeR * 1.0
        yOff = -droop * 0.92 + lift + lobeR * 0.035
        cTmp.copy(topCol).lerp(tipCol, 0.35 + ridgeNorm * 0.45)
      } else if (ri === 4) {
        // Closed shadowed under-bough rim (so looking up from nest or below is solid dark pine!)
        rad = trunkR * 0.86 + lobeR * 0.66
        yOff = -droop * 0.88 - thickness * 0.34 + lift * 0.62
        cTmp.copy(underCol)
      } else {
        // Bottom inner collar sealed cleanly back into the trunk
        rad = trunkR * 0.76
        yOff = -droop * 0.4 - thickness * 0.56
        cTmp.copy(underCol).multiplyScalar(0.86)
      }

      pos.push(center[0] + cosA * rad, skirt.y + yOff, center[2] + sinA * rad)
      col.push(cTmp.r, cTmp.g, cTmp.b)
    }
  }

  const stride = A_SEGS + 1
  for (let ri = 0; ri < RINGS - 1; ri++) {
    for (let ai = 0; ai < A_SEGS; ai++) {
      const v00 = ri * stride + ai
      const v01 = v00 + 1
      const v10 = v00 + stride
      const v11 = v10 + 1
      // Outward CCW winding: cross(d_angle, d_ring) points up on top, down on underside!
      idx.push(v00, v01, v10, v01, v11, v10)
    }
  }

  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3))
  g.setIndex(idx)
  g.computeVertexNormals()
  return g
}

// ---------- 4. Solid sculpted 3D bough cushions for outer hero branch & crown ----------

function buildCushionsGeometry(cushions: BranchCushion[]): THREE.BufferGeometry {
  const pos: number[] = []
  const col: number[] = []
  const idx: number[] = []
  let vCursor = 0

  const fwd = new THREE.Vector3()
  const upV = new THREE.Vector3()
  const right = new THREE.Vector3()
  const localUp = new THREE.Vector3()
  const origin = new THREE.Vector3()
  const p = new THREE.Vector3()
  const baseCol = new THREE.Color()
  const darkCol = new THREE.Color(PINE[0])
  const cTmp = new THREE.Color()

  // Tapered drooping 3D cushion profile (5 lengthwise stations x 6 radial facets, closed both ends)
  const RAD = 6
  const stations: { u: number; wScale: number; hScale: number; droop: number }[] = [
    { u: 0.0, wScale: 0.42, hScale: 0.48, droop: 0.0 },
    { u: 0.28, wScale: 0.96, hScale: 0.96, droop: -0.02 },
    { u: 0.62, wScale: 0.88, hScale: 0.82, droop: -0.1 },
    { u: 0.88, wScale: 0.46, hScale: 0.42, droop: -0.16 },
  ]

  for (const c of cushions) {
    const crng = mulberry32(c.seed)
    origin.set(...c.pos)
    fwd.set(...c.dir).normalize()
    upV.set(...c.up).normalize()
    right.crossVectors(fwd, upV)
    if (right.lengthSq() < 1e-4) right.set(0, 0, 1)
    else right.normalize()
    localUp.crossVectors(right, fwd).normalize()
    baseCol.set(c.color)

    const baseVert = vCursor
    // Back cap vertex
    p.copy(origin).addScaledVector(fwd, -c.length * 0.14)
    pos.push(p.x, p.y, p.z)
    cTmp.copy(darkCol)
    col.push(cTmp.r, cTmp.g, cTmp.b)
    vCursor++

    // Rings along the cushion
    for (let si = 0; si < stations.length; si++) {
      const st = stations[si]
      for (let j = 0; j < RAD; j++) {
        const a = (j / RAD) * Math.PI * 2
        const cosA = Math.cos(a)
        const sinA = Math.sin(a)
        const wob = 0.9 + crng() * 0.22
        const rx = cosA * c.width * 0.5 * st.wScale * wob
        const ry = sinA * c.thickness * 0.5 * st.hScale * wob + st.droop * c.length
        p.copy(origin)
          .addScaledVector(fwd, st.u * c.length)
          .addScaledVector(right, rx)
          .addScaledVector(localUp, ry)
        pos.push(p.x, p.y, p.z)
        // Underside slightly darker for volumetric Sky: CotL grounding
        const topMix = 0.45 + Math.max(0, sinA) * 0.55
        cTmp.copy(darkCol).lerp(baseCol, topMix)
        col.push(cTmp.r, cTmp.g, cTmp.b)
        vCursor++
      }
    }

    // Front tapered living tip vertex
    const tipVert = vCursor
    p.copy(origin)
      .addScaledVector(fwd, c.length * 1.06)
      .addScaledVector(localUp, -0.14 * c.length)
    pos.push(p.x, p.y, p.z)
    col.push(baseCol.r, baseCol.g, baseCol.b)
    vCursor++

    // Back cap triangles (outward facing -fwd)
    const ring0 = baseVert + 1
    for (let j = 0; j < RAD; j++) {
      const jn = (j + 1) % RAD
      idx.push(baseVert, ring0 + jn, ring0 + j)
    }
    // Side quads between stations (outward CCW: right x up = -fwd? Let's check: right = fwd x up, so
    // cos*right + sin*up goes from right to up, cross(d_angle, fwd) = cross(up, fwd) = -right? Wait:
    // fwd x up = right => up x fwd = -right; so cross(fwd, d_angle) = cross(fwd, up) = +right (OUTWARD!))
    for (let si = 0; si < stations.length - 1; si++) {
      const rA = baseVert + 1 + si * RAD
      const rB = rA + RAD
      for (let j = 0; j < RAD; j++) {
        const jn = (j + 1) % RAD
        idx.push(rA + j, rB + j, rA + jn, rB + j, rB + jn, rA + jn)
      }
    }
    // Front tip cap (outward facing +fwd)
    const lastRing = baseVert + 1 + (stations.length - 1) * RAD
    for (let j = 0; j < RAD; j++) {
      const jn = (j + 1) % RAD
      idx.push(lastRing + j, tipVert, lastRing + jn)
    }
  }

  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3))
  g.setIndex(idx)
  g.computeVertexNormals()
  return g
}

// ---------- 5. Shingled Kimi-style 3D sculpted leaf-bough plumes ----------

function buildLeafPlumesGeometry(plumes: LeafPlume[]): THREE.BufferGeometry {
  const pos: number[] = []
  const col: number[] = []
  const idx: number[] = []
  let vCursor = 0

  const fwd = new THREE.Vector3()
  const upV = new THREE.Vector3()
  const right = new THREE.Vector3()
  const localUp = new THREE.Vector3()
  const origin = new THREE.Vector3()
  const p = new THREE.Vector3()
  const cTop = new THREE.Color()
  const cUnder = new THREE.Color(PINE[0])

  // Each plume is a crisp 3D arched diamond leaf-paddle (6 vertices, 8 solid faces) —
  // Kimi's faceted stylized leaf charm, gracefully curved ALONG the bough with zero porcupine spikiness!
  for (const pl of plumes) {
    origin.set(...pl.pos)
    fwd.set(...pl.dir).normalize()
    upV.set(...pl.up).normalize()
    right.crossVectors(fwd, upV)
    if (right.lengthSq() < 1e-4) right.set(0, 0, 1)
    else right.normalize()
    localUp.crossVectors(right, fwd).normalize()
    cTop.set(pl.color)

    const L = pl.length
    const W = pl.width * 0.5
    const H = pl.thickness * 0.5
    const base = vCursor

    // 0: base stem
    // 1: mid-left, 2: mid-top ridge, 3: mid-right, 4: mid-bottom keel
    // 5: gently drooping tapered tip
    const verts: [number, number, number, boolean][] = [
      [0, 0, 0, false],
      [L * 0.42, -W, H * 0.15, false],
      [L * 0.44, 0, H * 1.15, true],
      [L * 0.42, W, H * 0.15, false],
      [L * 0.42, 0, -H * 0.9, false],
      [L, 0, -L * 0.16, true],
    ]

    for (const [fDist, rDist, uDist, isSunlit] of verts) {
      p.copy(origin)
        .addScaledVector(fwd, fDist)
        .addScaledVector(right, rDist)
        .addScaledVector(localUp, uDist)
      pos.push(p.x, p.y, p.z)
      const c = isSunlit ? cTop : cUnder.clone().lerp(cTop, 0.72)
      col.push(c.r, c.g, c.b)
      vCursor++
    }

    // 8 outward-wound faces enclosing the 3D diamond blade
    // Back pyramid (0 -> ring 1,2,3,4)
    idx.push(
      base + 0, base + 2, base + 1,
      base + 0, base + 3, base + 2,
      base + 0, base + 4, base + 3,
      base + 0, base + 1, base + 4,
      // Front tapered blade (ring -> 5)
      base + 5, base + 1, base + 2,
      base + 5, base + 2, base + 3,
      base + 5, base + 3, base + 4,
      base + 5, base + 4, base + 1
    )
  }

  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3))
  g.setIndex(idx)
  g.computeVertexNormals()
  return g
}

// ---------- 6. Solid stylized 3D conifer valley forest (Sky: CotL × Kimi PINE) ----------

function buildStylizedForest(forest: DistantTree[]): {
  trunksGeo: THREE.BufferGeometry
  canopiesGeo: THREE.BufferGeometry
} {
  const trunkGeos: THREE.BufferGeometry[] = []
  const pos: number[] = []
  const col: number[] = []
  const idx: number[] = []
  let vCursor = 0

  const cDeep = new THREE.Color(PINE[0])
  const cMid = new THREE.Color()
  const cTmp = new THREE.Color()

  for (const tree of forest) {
    const trng = mulberry32(tree.seed)
    // Tapered trunk stays tucked cleanly inside the spire
    const tGeo = new THREE.CylinderGeometry(0.06, tree.radius * 0.16, tree.height * 0.78, 5, 1)
    tGeo.translate(tree.x, tree.yBase + tree.height * 0.39, tree.z)
    trunkGeos.push(tGeo)

    cMid.set(PINE[tree.colorIndex % PINE.length])
    const tiers = tree.tiers
    const LOBES = 7
    const A_SEGS = 14

    // Stacked solid scalloped 3D evergreen cones tapering to a graceful spire peak
    for (let l = 0; l < tiers; l++) {
      const t = l / Math.max(1, tiers - 1)
      const yBottom = tree.yBase + tree.height * (0.14 + t * 0.76)
      const tierH = (tree.height / tiers) * (1.85 - t * 0.35)
      const yApex = Math.min(tree.yBase + tree.height * 1.03, yBottom + tierH)
      const baseR = tree.radius * Math.pow(1 - t * 0.88, 0.78) * (0.92 + trng() * 0.18)
      const phase = l * 1.15 + trng() * 0.5

      const apexIdx = vCursor
      pos.push(tree.x, yApex, tree.z)
      cTmp.copy(cDeep).lerp(cMid, 0.45 + t * 0.55)
      col.push(cTmp.r, cTmp.g, cTmp.b)
      vCursor++

      const rimStart = vCursor
      for (let ai = 0; ai < A_SEGS; ai++) {
        const a = (ai / A_SEGS) * Math.PI * 2
        const scallop = 0.76 + 0.24 * Math.sin(a * LOBES + phase)
        const r = baseR * scallop
        const droop = (1 - scallop) * 0.7
        pos.push(tree.x + Math.cos(a) * r, yBottom - droop, tree.z + Math.sin(a) * r)
        cTmp.copy(cDeep).lerp(cMid, 0.25 + t * 0.65)
        col.push(cTmp.r, cTmp.g, cTmp.b)
        vCursor++
      }

      // Outward cone faces (viewed from +Y, increasing a is CW, so apex -> rim[next] -> rim[cur] is outward!)
      for (let ai = 0; ai < A_SEGS; ai++) {
        const cur = rimStart + ai
        const next = rimStart + ((ai + 1) % A_SEGS)
        idx.push(apexIdx, next, cur)
      }
    }
  }

  const canopiesGeo = new THREE.BufferGeometry()
  canopiesGeo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  canopiesGeo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3))
  canopiesGeo.setIndex(idx)
  canopiesGeo.computeVertexNormals()

  return {
    trunksGeo: mergeGeometries(trunkGeos)!,
    canopiesGeo,
  }
}

// ---------- 6b. Rolling forested mountain-valley canopy horizon bed ----------

function buildForestHorizonBed(): THREE.BufferGeometry {
  const A_SEGS = 64
  const R_RINGS = 22
  const MAX_R = 320

  const pos: number[] = []
  const col: number[] = []
  const idx: number[] = []

  const cTrough = new THREE.Color('#213d27')
  const cMid = new THREE.Color(PINE[1])
  const cRidge = new THREE.Color(PINE[2])
  const cFar = new THREE.Color('#3b5b4e')
  const cTmp = new THREE.Color()

  // Center vertex deep under valley
  pos.push(0, valleyFloorY(0, 0), 0)
  col.push(cTrough.r, cTrough.g, cTrough.b)

  for (let ri = 1; ri <= R_RINGS; ri++) {
    const t = ri / R_RINGS
    // Concentrate resolution in mid-valley ridges, stretch gracefully to distant alpine horizon
    const r = Math.pow(t, 1.45) * MAX_R
    for (let ai = 0; ai < A_SEGS; ai++) {
      const a = (ai / A_SEGS) * Math.PI * 2
      const x = Math.cos(a) * r
      const z = Math.sin(a) * r
      // Subtle stylized canopy-mound undulation so the forest bed reads as lush rolling treetops
      const canopyHump = (Math.sin(x * 0.11 + z * 0.08) * 1.8 + Math.cos(z * 0.13 - x * 0.07) * 1.5) * Math.min(1, r / 45)
      const y = valleyFloorY(x, z) + canopyHump
      pos.push(x, y, z)

      // Color by height & atmospheric distance (deep pine troughs -> sunlit fir ridges -> misty blue-spruce horizon)
      const hNorm = Math.max(0, Math.min(1, (y + 52) / 56))
      cTmp.copy(cTrough).lerp(cMid, Math.min(1, hNorm * 1.2)).lerp(cRidge, Math.max(0, hNorm - 0.45) * 0.9)
      if (t > 0.58) cTmp.lerp(cFar, ((t - 0.58) / 0.42) * 0.65)
      col.push(cTmp.r, cTmp.g, cTmp.b)
    }
  }

  // Center fan (outward +Y CCW: 0 -> next -> cur)
  for (let ai = 0; ai < A_SEGS; ai++) {
    const cur = 1 + ai
    const next = 1 + ((ai + 1) % A_SEGS)
    idx.push(0, next, cur)
  }

  // Concentric rings (outward +Y CCW: cross(d_angle, d_ring) points +Y)
  for (let ri = 1; ri < R_RINGS; ri++) {
    const rowA = 1 + (ri - 1) * A_SEGS
    const rowB = 1 + ri * A_SEGS
    for (let ai = 0; ai < A_SEGS; ai++) {
      const an = (ai + 1) % A_SEGS
      const a0 = rowA + ai
      const a1 = rowA + an
      const b0 = rowB + ai
      const b1 = rowB + an
      idx.push(a0, a1, b0, a1, b1, b0)
    }
  }

  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3))
  g.setIndex(idx)
  g.computeVertexNormals()
  return g
}

// ---------- 7. Smooth-shaded Sky: CotL billowing cloud sea + Kimi's mist wisps ----------

function buildSmoothCloudsGeometry(clouds: CloudBank[]): THREE.BufferGeometry {
  const geos: THREE.BufferGeometry[] = []
  for (const bank of clouds) {
    for (const lump of bank.lumps) {
      // Smooth-shaded subdiv-2 sphere pillows — creamy billowing Sky: CotL clouds, not spiky polyhedrons!
      const g = new THREE.IcosahedronGeometry(1, 2)
      g.scale(lump.rx, lump.ry, lump.rz)
      g.translate(
        bank.pos[0] + lump.off[0],
        bank.pos[1] + lump.off[1],
        bank.pos[2] + lump.off[2]
      )
      geos.push(g)
    }
  }
  return mergeGeometries(geos)!
}

let WISP_TEX: THREE.CanvasTexture | null = null
function wispTexture() {
  if (WISP_TEX) return WISP_TEX
  const W = 256
  const H = 128
  const wc = document.createElement('canvas')
  wc.width = W
  wc.height = H
  const wg = wc.getContext('2d')!
  wg.clearRect(0, 0, W, H)

  // Silky, even, wide atmospheric mist ribbon (smooth elliptical gradient — zero round "fur balls"!)
  wg.save()
  wg.scale(1, H / W)
  const base = wg.createRadialGradient(W * 0.5, W * 0.5, W * 0.02, W * 0.5, W * 0.5, W * 0.48)
  base.addColorStop(0.0, 'rgba(255,255,255,0.62)')
  base.addColorStop(0.32, 'rgba(255,255,255,0.44)')
  base.addColorStop(0.62, 'rgba(255,255,255,0.18)')
  base.addColorStop(0.84, 'rgba(255,255,255,0.04)')
  base.addColorStop(1.0, 'rgba(255,255,255,0)')
  wg.fillStyle = base
  wg.fillRect(0, 0, W, W)
  wg.restore()

  // Subtle wide horizontal silk wisps to keep it feeling like living drifting mist, never a dot
  const rng = mulberry32(90211)
  for (let i = 0; i < 6; i++) {
    const cx = W * (0.28 + rng() * 0.44)
    const cy = H * (0.34 + rng() * 0.32)
    const rx = W * (0.22 + rng() * 0.18)
    const ry = H * (0.14 + rng() * 0.12)
    wg.save()
    wg.translate(cx, cy)
    wg.scale(1, ry / rx)
    const g = wg.createRadialGradient(0, 0, 0, 0, 0, rx)
    g.addColorStop(0, 'rgba(255,255,255,0.14)')
    g.addColorStop(0.6, 'rgba(255,255,255,0.05)')
    g.addColorStop(1, 'rgba(255,255,255,0)')
    wg.fillStyle = g
    wg.fillRect(-rx, -rx, rx * 2, rx * 2)
    wg.restore()
  }

  WISP_TEX = new THREE.CanvasTexture(wc)
  return WISP_TEX
}

// ---------- 8. Main NestTree component ----------

export function NestTree({ mood = 'day' }: { mood?: NestMood }) {
  const spec = useMemo(() => genTree(), [])
  const cloudRef = useRef<THREE.Group>(null)
  const wispRefs = useRef<(THREE.Sprite | null)[]>([])

  const assets = useMemo(() => {
    // 1. All solid wood merged into 1 draw call using Kimi's warm honey-tan painted bark
    const woodGeos = [
      buildOrganicTube(spec.trunk),
      ...spec.heroBranches.map(buildOrganicTube),
      ...spec.branches.map(buildOrganicTube),
    ]
    const woodGeo = mergeGeometries(woodGeos)!
    const barkMat = makeKimiBarkMaterial()

    // 2. All solid sculpted evergreen foliage (skirts + hero cushions + Kimi-style 3D leaf plumes)
    //    merged into 1 draw call using Kimi's exact PINE colors & velvety matte flatShading!
    const foliageParts = [
      ...spec.skirts.map(buildBoughSkirtGeometry),
      buildCushionsGeometry(spec.cushions),
      buildLeafPlumesGeometry(spec.plumes),
    ]
    const foliageGeo = mergeGeometries(foliageParts)!
    const foliageMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      roughness: 1,
      metalness: 0,
      flatShading: true,
      vertexColors: true,
    })

    // 3. Stylized 3D conifer forest valley + rolling mountain-forest horizon bed
    const { trunksGeo: forestTrunksGeo, canopiesGeo: forestCanopiesGeo } = buildStylizedForest(spec.forest)
    const horizonBedGeo = buildForestHorizonBed()
    const forestTrunkMat = new THREE.MeshStandardMaterial({
      color: '#7a5f42',
      roughness: 1,
      flatShading: true,
    })
    const forestCanopyMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      roughness: 1,
      metalness: 0,
      flatShading: true,
      vertexColors: true,
    })

    // 4. Smooth Sky: CotL billowing cloud sea (responds cleanly to Dawn / Day / Dusk / Night!)
    const cloudGeo = buildSmoothCloudsGeometry(spec.clouds)
    const cloudMat = new THREE.MeshStandardMaterial({
      color: MOOD_CLOUD[mood].color,
      transparent: true,
      opacity: MOOD_CLOUD[mood].opacity,
      roughness: 1,
      metalness: 0,
      flatShading: false,
    })

    // 5. Four-band Aviary mist system:
    //    - 'canopy': luminous morning mist weaving right through the overhead pine canopy (bold at sunrise!)
    //    - 'nest': delicate translucent hints of mist drifting slowly across the nest bowl & rim
    //    - 'ring': close cozy mist around the trunk & lower skirts
    //    - 'valley': broad rolling valley mist curtains below
    type MistWisp = {
      kind: 'canopy' | 'nest' | 'ring' | 'valley'
      baseX: number
      baseY: number
      baseZ: number
      a: number
      r: number
      sx: number
      sy: number
      speed: number
      phase: number
      weight: number
    }
    const wispRng = mulberry32(7731)
    const wisps: MistWisp[] = [
      // Broad, overlapping canopy mist sheets — wide low-opacity ribbons that blend into ONE even veil
      ...Array.from({ length: 12 }, (_, i) => {
        const frac = i / 12
        const bx = -5.2 + (i % 4) * 3.1 + (wispRng() - 0.5) * 1.2
        const by = 9.0 + Math.floor(i / 4) * 2.5 + (wispRng() - 0.5) * 0.8
        const bz = -7.5 + ((i * 5) % 12) * 1.35 + (wispRng() - 0.5) * 1.2
        return {
          kind: 'canopy' as const,
          baseX: bx,
          baseY: by,
          baseZ: bz,
          a: frac * Math.PI * 2,
          r: 0.9 + wispRng() * 1.1,
          sx: 22 + wispRng() * 10,
          sy: 9.5 + wispRng() * 4.5,
          speed: 0.1 + wispRng() * 0.08,
          phase: wispRng() * Math.PI * 2,
          weight: 0.9 + wispRng() * 0.2,
        }
      }),
      // Broad, silky, even hints of mist drifting gently across the nest air (zero puff-balls!)
      ...Array.from({ length: 5 }, (_, i) => {
        const a = (i / 5) * Math.PI * 2 + (wispRng() - 0.5) * 0.3
        const rad = 1.0 + wispRng() * 1.8
        return {
          kind: 'nest' as const,
          baseX: Math.cos(a) * rad,
          baseY: 3.1 + (i % 3) * 0.95,
          baseZ: Math.sin(a) * rad,
          a,
          r: rad,
          sx: 11.5 + wispRng() * 3.5,
          sy: 4.2 + wispRng() * 1.6,
          speed: 0.035 + wispRng() * 0.025,
          phase: wispRng() * Math.PI * 2,
          weight: 0.9 + wispRng() * 0.2,
        }
      }),
      // Broad ambient mist veil drifting smoothly around the nest perimeter & lower skirts
      ...Array.from({ length: 12 }, (_, i) => {
        const a = (i / 12) * Math.PI * 2 + (wispRng() - 0.5) * 0.25
        const rad = 14 + wispRng() * 14
        return {
          kind: 'ring' as const,
          baseX: Math.cos(a) * rad,
          baseY: -6 + wispRng() * 13,
          baseZ: Math.sin(a) * rad,
          a,
          r: rad,
          sx: 28 + wispRng() * 16,
          sy: 11 + wispRng() * 6,
          speed: 0.01 + wispRng() * 0.012,
          phase: wispRng() * Math.PI * 2,
          weight: 1.0,
        }
      }),
      // Wide continuous valley mist curtains sweeping across the conifer sea below
      ...Array.from({ length: 14 }, (_, i) => {
        const a = (i / 14) * Math.PI * 2 + (wispRng() - 0.5) * 0.25
        const rad = 26 + wispRng() * 44
        return {
          kind: 'valley' as const,
          baseX: Math.cos(a) * rad,
          baseY: -20 + wispRng() * 14,
          baseZ: Math.sin(a) * rad,
          a,
          r: rad,
          sx: 44 + wispRng() * 28,
          sy: 16 + wispRng() * 8,
          speed: 0.006 + wispRng() * 0.008,
          phase: wispRng() * Math.PI * 2,
          weight: 1.05,
        }
      }),
    ]

    return {
      woodGeo,
      barkMat,
      foliageGeo,
      foliageMat,
      forestTrunksGeo,
      forestCanopiesGeo,
      horizonBedGeo,
      forestTrunkMat,
      forestCanopyMat,
      cloudGeo,
      cloudMat,
      wisps,
    }
  }, [spec])

  // Smoothly retint Sky: CotL clouds & Aviary mist wisps whenever mood switches
  const targetCloudCol = useMemo(() => new THREE.Color(), [])
  const targetMistCol = useMemo(() => new THREE.Color(), [])

  useEffect(() => {
    return () => {
      assets.woodGeo.dispose()
      assets.barkMat.map?.dispose()
      assets.barkMat.bumpMap?.dispose()
      assets.barkMat.dispose()
      assets.foliageGeo.dispose()
      assets.foliageMat.dispose()
      assets.forestTrunksGeo.dispose()
      assets.forestCanopiesGeo.dispose()
      assets.horizonBedGeo.dispose()
      assets.forestTrunkMat.dispose()
      assets.forestCanopyMat.dispose()
      assets.cloudGeo.dispose()
      assets.cloudMat.dispose()
    }
  }, [assets])

  useFrame((state, delta) => {
    const k = Math.min(1, delta * 2.2)
    const cfg = MOOD_CLOUD[mood]
    targetCloudCol.set(cfg.color)
    targetMistCol.set(cfg.mistColor)
    assets.cloudMat.color.lerp(targetCloudCol, k)
    assets.cloudMat.opacity = THREE.MathUtils.lerp(assets.cloudMat.opacity, cfg.opacity, k)

    if (cloudRef.current) cloudRef.current.rotation.y += delta * 0.006
    const t = state.clock.elapsedTime
    assets.wisps.forEach((w, i) => {
      const sp = wispRefs.current[i]
      if (!sp) return
      if (w.kind === 'canopy') {
        // Gentle local breathing drift right inside the overhead boughs
        sp.position.set(
          w.baseX + Math.sin(t * w.speed + w.phase) * w.r,
          w.baseY + Math.cos(t * w.speed * 0.7 + w.phase) * 0.65,
          w.baseZ + Math.cos(t * w.speed * 0.85 + w.phase) * w.r
        )
      } else {
        const a = w.a + t * w.speed
        sp.position.set(Math.cos(a) * w.r, w.baseY + Math.sin(t * 0.28 + w.phase) * 0.55, Math.sin(a) * w.r)
      }
      const baseOp = w.kind === 'canopy' ? cfg.canopyMist : w.kind === 'nest' ? cfg.nestMist : cfg.mist
      sp.material.color.lerp(targetMistCol, k)
      sp.material.opacity = THREE.MathUtils.lerp(sp.material.opacity, Math.min(0.95, baseOp * w.weight), k)
    })
  })

  return (
    <group>
      {/* Solid massive warm-tan conifer trunk, diagonal hero support branch & cradle fork */}
      <mesh geometry={assets.woodGeo} material={assets.barkMat} />

      {/* 100% solid sculpted evergreen bough skirts + cushions + shingled Kimi-style 3D leaf plumes */}
      <mesh geometry={assets.foliageGeo} material={assets.foliageMat} />

      {/* Rolling forested mountain-valley horizon bed + dense stylized 3D conifer sea */}
      <mesh geometry={assets.horizonBedGeo} material={assets.forestCanopyMat} />
      <mesh geometry={assets.forestTrunksGeo} material={assets.forestTrunkMat} />
      <mesh geometry={assets.forestCanopiesGeo} material={assets.forestCanopyMat} />

      {/* Sky: CotL smooth billowing cloud sea */}
      <group ref={cloudRef}>
        <mesh geometry={assets.cloudGeo} material={assets.cloudMat} />
      </group>

      {/* Aviary drifting mist wisps — canopy morning fog + across-nest hints + valley curtains */}
      {assets.wisps.map((w, i) => {
        const cfg = MOOD_CLOUD[mood]
        const baseOp = w.kind === 'canopy' ? cfg.canopyMist : w.kind === 'nest' ? cfg.nestMist : cfg.mist
        return (
          <sprite
            key={i}
            ref={(el) => {
              wispRefs.current[i] = el
            }}
            position={[w.baseX, w.baseY, w.baseZ]}
            scale={[w.sx, w.sy, 1]}
            renderOrder={w.kind === 'canopy' || w.kind === 'nest' ? 6 : 4}
          >
            <spriteMaterial
              map={wispTexture()}
              color={cfg.mistColor}
              transparent
              opacity={Math.min(0.95, baseOp * w.weight)}
              depthWrite={false}
            />
          </sprite>
        )
      })}
    </group>
  )
}

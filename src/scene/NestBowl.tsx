import { useMemo } from 'react'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { genBowlTwigs, genMoss, CUP_Y, FLOOR_R, MOSS } from './nestSpec'

// the woven bowl: every twig a smooth tube, merged by color — deterministic
// from nestSpec so every client weaves the identical nest.

const matCache = new Map<string, THREE.MeshStandardMaterial>()
function mat(color: string) {
  if (!matCache.has(color)) {
    matCache.set(color, new THREE.MeshStandardMaterial({ color, roughness: 1, flatShading: true }))
  }
  return matCache.get(color)!
}

export function NestBowl() {
  const { weaves, strawFloor, mosses } = useMemo(() => {
    const twigs = genBowlTwigs()
    const perColor = new Map<string, THREE.BufferGeometry[]>()
    for (const twig of twigs) {
      const curve = new THREE.CatmullRomCurve3(twig.pts.map((p) => new THREE.Vector3(...p)))
      const geo = new THREE.TubeGeometry(curve, 26, twig.thick, 5, false)
      if (!perColor.has(twig.color)) perColor.set(twig.color, [])
      perColor.get(twig.color)!.push(geo)
    }
    const weaves = [...perColor.entries()].map(([color, geos]) => ({
      color,
      geometry: mergeGeometries(geos)!,
    }))

    // Nestled cleanly inside the woven inner walls (FrontSide only — never pokes outside or shows below!)
    const strawFloor = new THREE.Mesh(new THREE.CircleGeometry(FLOOR_R - 0.14, 36), mat('#c9a04a'))
    strawFloor.rotation.x = -Math.PI / 2
    strawFloor.position.y = CUP_Y - 0.03

    const mosses = genMoss()
    return { weaves, strawFloor, mosses }
  }, [])

  return (
    <group>
      {weaves.map(({ color, geometry }) => (
        <mesh key={color} geometry={geometry} material={mat(color)} />
      ))}
      <primitive object={strawFloor} />
      {mosses.map((m, i) => (
        <mesh key={i} position={m.pos} scale={[1, 0.55, 1]}>
          <icosahedronGeometry args={[m.r, 0]} />
          <meshStandardMaterial color={MOSS[i % MOSS.length]} roughness={1} flatShading />
        </mesh>
      ))}
    </group>
  )
}

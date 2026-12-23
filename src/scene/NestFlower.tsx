import { useMemo } from 'react'
import * as THREE from 'three'
import { genFlower } from './nestSpec'

// the first placeable prop: an auvers poppy, size of a bird's wing.
// deterministic build shared with the preview via nestSpec.

const stemMat = new THREE.MeshStandardMaterial({ color: '#4a6a34', roughness: 1, flatShading: true })
const leafMat = new THREE.MeshStandardMaterial({ color: '#5a7a3a', roughness: 1, flatShading: true })
const heartMat = new THREE.MeshStandardMaterial({ color: '#3a2a1a', roughness: 1, flatShading: true })
const petalMats = new Map<string, THREE.MeshStandardMaterial>()
function petalMat(color: string) {
  if (!petalMats.has(color)) {
    petalMats.set(color, new THREE.MeshStandardMaterial({ color, roughness: 1, flatShading: true }))
  }
  return petalMats.get(color)!
}

export function NestFlower({ ghost = false }: { ghost?: boolean }) {
  const spec = useMemo(() => genFlower(), [])
  const group = useMemo(() => {
    const g = new THREE.Group()
    // stem
    const curve = new THREE.CatmullRomCurve3(spec.stem.map((p) => new THREE.Vector3(...p)))
    const stemGeo = new THREE.TubeGeometry(curve, 12, 0.028, 5, false)
    g.add(new THREE.Mesh(stemGeo, stemMat))
    // leaves
    for (const leaf of spec.leaves) {
      const m = new THREE.Mesh(new THREE.OctahedronGeometry(0.22, 0), leafMat)
      m.scale.set(1, 0.18, 0.45)
      m.position.set(...leaf.pos)
      m.rotation.z = leaf.rotZ
      g.add(m)
    }
    // head
    const head = new THREE.Group()
    head.position.set(0.02, 1.1, 0.02)
    head.rotation.x = 0.15
    for (const petal of spec.petals) {
      const m = new THREE.Mesh(new THREE.OctahedronGeometry(0.3, 0), petalMat(petal.color))
      m.scale.set(1, 0.25, 1.35)
      m.position.set(...petal.pos)
      m.rotation.y = petal.rotY
      m.rotation.x = petal.tilt
      head.add(m)
    }
    const heart = new THREE.Mesh(new THREE.IcosahedronGeometry(0.14, 0), heartMat)
    heart.position.y = 0.1
    head.add(heart)
    g.add(head)
    if (ghost) {
      g.traverse((o) => {
        if (o instanceof THREE.Mesh) {
          o.material = (o.material as THREE.Material).clone()
          ;(o.material as THREE.Material).transparent = true
          ;(o.material as THREE.Material).opacity = 0.55
        }
      })
    }
    return g
  }, [spec, ghost])
  return <primitive object={group} />
}

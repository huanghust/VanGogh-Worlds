import { useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useFrame } from '@react-three/fiber'
import { CUP_Y } from './nestSpec'

// the nest's heart: a warm amber crystal on a dark pedestal, dead center of
// the floor. Pulse + slow spin like the preview's, glowing softly at night.

export const CRYSTAL_POS = new THREE.Vector3(0, CUP_Y + 0.12, 0)

export function NestCrystal() {
  const gemRef = useRef<THREE.Mesh>(null)
  const coreRef = useRef<THREE.Mesh>(null)
  const glowRef = useRef<THREE.Sprite>(null)

  const { gemMat, coreMat, glowTex } = useMemo(() => ({
    gemMat: new THREE.MeshLambertMaterial({
      color: '#ffd76a', transparent: true, opacity: 0.95,
      emissive: '#ffb830', emissiveIntensity: 0.6,
    }),
    coreMat: new THREE.MeshBasicMaterial({ color: '#fff3c8', transparent: true, opacity: 0.95 }),
    glowTex: (() => {
      const c = document.createElement('canvas')
      c.width = c.height = 128
      const g = c.getContext('2d')!
      const grad = g.createRadialGradient(64, 64, 4, 64, 64, 64)
      grad.addColorStop(0, 'rgba(255,214,120,0.85)')
      grad.addColorStop(0.35, 'rgba(255,190,80,0.3)')
      grad.addColorStop(1, 'rgba(255,180,60,0)')
      g.fillStyle = grad
      g.fillRect(0, 0, 128, 128)
      return new THREE.CanvasTexture(c)
    })(),
  }), [])

  useFrame((state) => {
    const s = state.clock.elapsedTime
    const pulse = 0.6 + Math.sin(s * 1.6) * 0.22
    gemMat.emissiveIntensity = pulse
    if (gemRef.current) gemRef.current.rotation.y = s * 0.15
    if (coreRef.current) coreRef.current.rotation.y = s * 0.4
    if (glowRef.current) glowRef.current.material.opacity = 0.5 + Math.sin(s * 1.6) * 0.18
  })

  return (
    <group position={[0, CUP_Y + 0.12, 0]} scale={[0.85, 0.67, 0.85]}>
      {/* pedestal */}
      <mesh position={[0, 0.18, 0]}>
        <cylinderGeometry args={[0.5, 0.68, 0.35, 7]} />
        <meshStandardMaterial color="#4a3520" roughness={1} flatShading />
      </mesh>
      {/* gem */}
      <mesh ref={gemRef} position={[0, 1.35, 0]} scale={[1, 1.7, 1]} material={gemMat}>
        <octahedronGeometry args={[0.62, 0]} />
      </mesh>
      {/* inner core */}
      <mesh ref={coreRef} position={[0, 1.35, 0]} scale={[1, 1.7, 1]} material={coreMat}>
        <octahedronGeometry args={[0.3, 0]} />
      </mesh>
      {/* halo */}
      <sprite ref={glowRef} position={[0, 1.35, 0]} scale={[2.3, 2.3, 1]}>
        <spriteMaterial map={glowTex} transparent blending={THREE.AdditiveBlending} depthWrite={false} />
      </sprite>
      {/* warmth */}
      <pointLight color="#ffca70" intensity={4} distance={8} decay={1.8} position={[0, 1.5, 0]} />
    </group>
  )
}

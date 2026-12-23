import { useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useFrame } from '@react-three/fiber'

// The nest's sky: Kimi's pre-painted equirect spreads (scripts/render-nest-sky.py),
// crossfaded seamlessly across all 4 Aviary moods: dawn ↔ day ↔ dusk ↔ night.
const vertexShader = /* glsl */ `
#include <fog_pars_vertex>
varying vec3 vDir;
void main() {
  vDir = normalize(position);
  vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}
`

const frag = /* glsl */ `
precision highp float;
#include <fog_pars_fragment>
varying vec3 vDir;
uniform float uDawn;
uniform float uDusk;
uniform float uNight;
uniform sampler2D uDawnTex;
uniform sampler2D uDay;
uniform sampler2D uDuskTex;
uniform sampler2D uNightTex;

void main() {
  vec3 d = normalize(vDir);
  float u = atan(d.z, d.x) / 6.2831853 + 0.5;
  float vv = 1.0 - clamp(d.y, 0.0, 1.0);
  vec2 skyUv = vec2(u, 1.0 - vv * 0.62);

  vec3 dawnCol = texture2D(uDawnTex, skyUv).rgb;
  vec3 dayCol = texture2D(uDay, skyUv).rgb;
  vec3 duskCol = texture2D(uDuskTex, skyUv).rgb;
  vec3 nightCol = texture2D(uNightTex, skyUv).rgb;

  // Crossfade cleanly across dawn, day, dusk, and night
  vec3 col = dayCol;
  col = mix(col, dawnCol, uDawn);
  col = mix(col, duskCol, uDusk);
  col = mix(col, nightCol, uNight);

  // Subtle clarity lift while keeping Kimi's painted brushwork intact
  col = mix(col, pow(max(col, vec3(0.0)), vec3(0.95)), 0.35);

  // Below the horizon, melt seamlessly into each mood's Aviary fog/mist color
  vec3 hazeDay = vec3(0.812, 0.878, 0.933);   // #cfe0ee
  vec3 hazeDawn = vec3(0.910, 0.933, 0.949);  // #e8eef2 — misty Aviary sunrise
  vec3 hazeDusk = vec3(0.910, 0.659, 0.471);  // #e8a878 — warm molten sunset
  vec3 hazeNight = vec3(0.055, 0.125, 0.282); // #0e2048 — royal night
  vec3 haze = hazeDay;
  haze = mix(haze, hazeDawn, uDawn);
  haze = mix(haze, hazeDusk, uDusk);
  haze = mix(haze, hazeNight, uNight);

  col = mix(col, haze, smoothstep(0.05, -0.08, d.y));

  gl_FragColor = vec4(col, 1.0);
}
`

function loadTex(url: string) {
  const tex = new THREE.TextureLoader().load(url)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.minFilter = THREE.LinearMipmapLinearFilter
  tex.magFilter = THREE.LinearFilter
  tex.anisotropy = 4
  return tex
}

export function NestSky({
  modeRef,
}: {
  modeRef: React.MutableRefObject<{ dawn?: number; dusk: number; night: number }>
}) {
  const matRef = useRef<THREE.ShaderMaterial>(null)
  const { dawn, day, dusk, night } = useMemo(
    () => ({
      dawn: loadTex('/sky/nest-dawn.png'),
      day: loadTex('/sky/nest-day.png'),
      dusk: loadTex('/sky/nest-dusk.png'),
      night: loadTex('/sky/nest-night.png'),
    }),
    []
  )
  const uniforms = useMemo(
    () => ({
      ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog),
      uDawn: { value: modeRef.current.dawn ?? 0 },
      uDusk: { value: modeRef.current.dusk },
      uNight: { value: modeRef.current.night },
      uDawnTex: { value: dawn },
      uDay: { value: day },
      uDuskTex: { value: dusk },
      uNightTex: { value: night },
    }),
    [dawn, day, dusk, night]
  )

  useFrame((_state, delta) => {
    if (!matRef.current) return
    const k = Math.min(1, delta * 1.5)
    matRef.current.uniforms.uDawn.value = THREE.MathUtils.lerp(matRef.current.uniforms.uDawn.value, modeRef.current.dawn ?? 0, k)
    matRef.current.uniforms.uDusk.value = THREE.MathUtils.lerp(matRef.current.uniforms.uDusk.value, modeRef.current.dusk, k)
    matRef.current.uniforms.uNight.value = THREE.MathUtils.lerp(matRef.current.uniforms.uNight.value, modeRef.current.night, k)
  })

  return (
    <mesh>
      <sphereGeometry args={[400, 48, 32]} />
      <shaderMaterial
        ref={matRef}
        side={THREE.BackSide}
        depthWrite={false}
        vertexShader={vertexShader}
        fragmentShader={frag}
        uniforms={uniforms}
        fog={false}
      />
    </mesh>
  )
}

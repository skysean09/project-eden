import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import type { ShaderMaterial } from 'three'
import { plots, type Side } from '../domain/world/environment'

export function Rain({ side }: { side: Side }) {
  const material = useRef<ShaderMaterial>(null)
  const reducedMotion = useRef(false)
  useEffect(() => {
    const query = matchMedia('(prefers-reduced-motion: reduce)')
    const sync = () => { reducedMotion.current = query.matches }
    sync()
    query.addEventListener('change', sync)
    return () => query.removeEventListener('change', sync)
  }, [])
  const uniforms = useMemo(() => ({ phase: { value: 0 } }), [])
  const positions = useMemo(() => {
    const points: number[] = []
    for (let index = 0; index < 100; index++) {
      const x = ((index * 37) % 101 / 100 - .5) * 4.1
      const z = ((index * 59) % 103 / 102 - .5) * 4.7
      const y = (index * 29) % 97 / 97 * 3.5
      points.push(x, y, z, x - .08, y - .23, z)
    }
    return new Float32Array(points)
  }, [])
  const plot = plots[side]
  useFrame(({ invalidate }, delta) => {
    if (!material.current || document.hidden || reducedMotion.current) return
    uniforms.phase.value = (uniforms.phase.value + Math.min(delta, .1) * 3.4) % 3.5
    invalidate()
  })
  return (
    <lineSegments position={[plot.x, .59, plot.z - .35]} frustumCulled={false}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[positions, 3]} />
      </bufferGeometry>
      <shaderMaterial
        ref={material}
        uniforms={uniforms}
        transparent
        depthWrite={false}
        vertexShader={`
          uniform float phase;
          varying float opacity;
          void main() {
            vec3 drop = position;
            drop.y = mod(drop.y - phase + 3.5, 3.5);
            opacity = smoothstep(0.22, 0.48, min(drop.y, 3.5 - drop.y));
            gl_Position = projectionMatrix * modelViewMatrix * vec4(drop, 1.0);
          }
        `}
        fragmentShader={`
          varying float opacity;
          void main() { gl_FragColor = vec4(0.70, 0.91, 0.92, 0.47 * opacity); }
        `}
      />
    </lineSegments>
  )
}

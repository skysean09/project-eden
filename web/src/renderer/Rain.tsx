import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import type { ShaderMaterial } from 'three'
import type { Position } from '../domain/agents/person'

export function Rain({ position, radius = 1.45 }: { position: Position; radius?: number }) {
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
    for (let index = 0; index < (radius > 2 ? 100 : 42); index++) {
      const distance = radius * Math.sqrt((index * 37) % 101 / 101)
      const angle = index * 2.39996
      const x = distance * Math.cos(angle)
      const z = distance * Math.sin(angle)
      const y = (index * 29) % 97 / 97 * 3.5
      points.push(x, y, z, x - .08, y - .23, z)
    }
    return new Float32Array(points)
  }, [radius])
  useFrame(({ invalidate }, delta) => {
    if (!material.current || document.hidden || reducedMotion.current) return
    uniforms.phase.value = (uniforms.phase.value + Math.min(delta, .1) * 3.4) % 3.5
    invalidate()
  })
  return (
    <lineSegments position={[position.x, .55, position.z]} frustumCulled={false}>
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

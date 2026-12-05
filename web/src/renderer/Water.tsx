import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import type { ShaderMaterial } from 'three'

const vertexShader = `
  varying vec2 surface;
  void main() {
    surface = position.xy;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`

const fragmentShader = `
  uniform float elapsed;
  varying vec2 surface;

  void main() {
    float distanceFromCenter = length(surface);
    float angle = atan(-surface.y, surface.x);
    float outline = 1.0 + 0.075 * sin(angle * 3.0 + 1.0)
      + 0.045 * cos(angle * 5.0 - 0.4) + 0.023 * sin(angle * 8.0 + 0.6);
    float shoreDistance = distanceFromCenter - outline * 0.693;
    float shallows = 1.0 - smoothstep(0.015, 0.22, shoreDistance);
    float swell = sin(shoreDistance * 90.0 - elapsed * 1.8 + sin(angle * 9.0) * 0.6);
    float ripple = smoothstep(0.28, 0.94, swell) * shallows;
    float sparkle = pow(max(0.0, sin(surface.x * 38.0 + surface.y * 22.0 + elapsed * 0.8)
      * sin(surface.y * 73.0 - surface.x * 8.0 - elapsed * 0.65)), 7.0);
    vec3 deep = vec3(0.023, 0.078, 0.097);
    vec3 turquoise = vec3(0.074, 0.34, 0.31);
    vec3 water = mix(deep, turquoise, shallows);
    water += vec3(0.13, 0.20, 0.16) * ripple * (0.6 + 0.4 * sin(angle * 12.0 + elapsed * 0.45));
    water += vec3(0.07, 0.15, 0.14) * sparkle;
    gl_FragColor = vec4(water, 1.0 - smoothstep(0.82, 1.0, distanceFromCenter));
    #include <colorspace_fragment>
  }
`

export function Water() {
  const uniforms = useMemo(() => ({ elapsed: { value: 0 } }), [])
  const material = useRef<ShaderMaterial>(null)
  const animate = useRef(false)
  const invalidate = useThree((state) => state.invalidate)

  useEffect(() => {
    const motion = matchMedia('(prefers-reduced-motion: reduce)')
    const sync = () => {
      animate.current = !document.hidden && !motion.matches
      invalidate()
    }
    motion.addEventListener('change', sync)
    document.addEventListener('visibilitychange', sync)
    sync()
    return () => {
      motion.removeEventListener('change', sync)
      document.removeEventListener('visibilitychange', sync)
    }
  }, [invalidate])

  useFrame((_, delta) => {
    if (animate.current && material.current) {
      material.current.uniforms.elapsed.value += Math.min(delta, .05)
      invalidate()
    }
  })

  return (
    <mesh rotation-x={-Math.PI / 2} position-y={.064} scale={[7.7, 5.33, 1]}>
      <circleGeometry args={[1, 96]} />
      <shaderMaterial
        ref={material}
        uniforms={uniforms}
        vertexShader={vertexShader}
        fragmentShader={fragmentShader}
        transparent
        depthWrite={false}
      />
    </mesh>
  )
}

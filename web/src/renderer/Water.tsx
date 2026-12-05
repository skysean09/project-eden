import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import type { ShaderMaterial } from 'three'

const waterExtent = 1.65

const vertexShader = `
  varying vec2 surface;
  varying vec2 viewPosition;
  void main() {
    surface = position.xy * ${waterExtent};
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    viewPosition = gl_Position.xy / gl_Position.w;
  }
`

const fragmentShader = `
  uniform float elapsed;
  varying vec2 surface;
  varying vec2 viewPosition;

  void main() {
    float radius = length(surface);
    float angle = atan(-surface.y, surface.x);
    float outline = 1.0 + 0.075 * sin(angle * 3.0 + 1.0)
      + 0.045 * cos(angle * 5.0 - 0.4) + 0.023 * sin(angle * 8.0 + 0.6);
    float shoreDistance = radius - outline * 0.693;
    float shallows = 1.0 - smoothstep(0.01, 0.43, shoreDistance);
    float shoal = 1.0 - smoothstep(0.025, 0.25, shoreDistance);

    // Low-frequency swells cross the full surface. Shorter crests break into patches.
    float swell = sin(dot(surface, vec2(9.7, 14.6)) - elapsed * 0.72
      + 0.85 * sin(surface.x * 6.1 - surface.y * 3.8));
    float crossSwell = sin(dot(surface, vec2(-11.6, 9.3)) + elapsed * 0.51);
    float windLine = sin(dot(surface, vec2(13.0, 41.0)) - elapsed * 1.0
      + 1.3 * sin(surface.x * 9.1 + surface.y * 6.3 + elapsed * 0.28));
    float windPatches = smoothstep(0.0, 0.76, 0.6 * swell + 0.4 * crossSwell);
    float glints = smoothstep(0.60, 0.96, windLine) * windPatches;

    // Shore waves travel inward and break in sections across the beach.
    float incoming = sin(shoreDistance * 68.0 + elapsed * 1.42
      + 1.4 * sin(angle * 4.0 + 0.4) + 0.85 * sin(angle * 7.0 - elapsed * 0.36));
    float breakStrength = 0.52 * sin(angle * 5.0 + elapsed * 0.47)
      + 0.3 * sin(angle * 13.0 - elapsed * 0.31) + 0.18 * crossSwell;
    float crest = smoothstep(0.36, 0.82, incoming) * shoal
      * (0.38 + 0.62 * smoothstep(-0.55, 0.45, breakStrength));
    float foam = smoothstep(0.80, 0.98, incoming)
      * smoothstep(-0.28, 0.64, breakStrength)
      * (1.0 - smoothstep(0.055, 0.18, shoreDistance));

    vec3 deep = vec3(0.018, 0.054, 0.084);
    vec3 shallow = vec3(0.052, 0.285, 0.260);
    vec3 color = mix(deep, shallow, shallows);
    color += vec3(0.011, 0.030, 0.039) * (0.5 + 0.32 * swell + 0.18 * crossSwell);
    color += vec3(0.026, 0.065, 0.078) * glints * (0.65 + 0.35 * shallows);
    color += vec3(0.026, 0.073, 0.069) * crest;
    color += vec3(0.25, 0.34, 0.31) * foam;

    float opacity = 1.0 - smoothstep(0.94, ${waterExtent}, radius);
    float viewportEdge = max(abs(viewPosition.x), abs(viewPosition.y));
    opacity *= 1.0 - smoothstep(0.84, 1.0, viewportEdge);
    gl_FragColor = vec4(color, opacity);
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
    <mesh rotation-x={-Math.PI / 2} position-y={.064} scale={[7.7 * waterExtent, 5.33 * waterExtent, 1]}>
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

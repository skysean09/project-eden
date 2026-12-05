import { Canvas, useThree } from '@react-three/fiber'
import { useEffect, useMemo, useState } from 'react'
import { groundHeight, makeTerrain } from './terrain'

const trees = [
  [-3.6, -1.12, .81], [-3.05, -1.49, 1.2], [-2.49, -1.79, 1.45],
  [-2.1, -1.08, 1.18], [-1.65, -1.75, 1.34], [-1.15, -2.08, .86],
  [-.55, -2.49, 1.1], [.16, -2.39, .83], [1.03, -2.35, 1],
  [1.88, -2.29, 1.05], [2.95, -1.71, 1.22], [3.39, -1.13, .86],
  [3.68, -.52, 1.1], [3.1, .12, .84], [2.32, -.94, 1.1],
  [-3.13, .4, .98], [-2.7, .79, .82], [-2.32, .44, .7],
  [1.26, 1.58, .75], [1.84, 1.49, .95], [-.18, 2.22, .72],
]

const cottages = [
  [-.92, .26, .24, '#ca8d74'],
  [.13, -.66, -.27, '#d49779'],
  [.75, .55, .33, '#b87769'],
] as const

function Tree({ x, z, scale, index }: { x: number; z: number; scale: number; index: number }) {
  const palette = ['#427964', '#568c70', '#709b72', '#9da974']
  return (
    <group position={[x, groundHeight(x, z) - .07, z]} scale={scale} rotation-y={index * .61}>
      <mesh position-y={.23}>
        <cylinderGeometry args={[.057, .082, .53, 5]} />
        <meshStandardMaterial color="#8d6b54" flatShading />
      </mesh>
      <mesh position-y={.65} scale={[.9, 1.22, .86]}>
        <icosahedronGeometry args={[.42, 0]} />
        <meshStandardMaterial color={palette[index % palette.length]} flatShading />
      </mesh>
      <mesh position={[.16, .48, .13]}>
        <icosahedronGeometry args={[.26, 0]} />
        <meshStandardMaterial color={palette[(index + 1) % palette.length]} flatShading />
      </mesh>
    </group>
  )
}

function Cottage({ x, z, rotation, roof }: { x: number; z: number; rotation: number; roof: string }) {
  return (
    <group position={[x, groundHeight(x, z) - .07, z]} rotation-y={rotation}>
      <mesh position-y={.19}>
        <boxGeometry args={[.67, .46, .53]} />
        <meshStandardMaterial color="#efcfa2" />
      </mesh>
      <mesh position-y={.48} rotation={[-Math.PI / 2, 0, 0]} scale={[1, 1, .82]}>
        <cylinderGeometry args={[.48, .48, .76, 3]} />
        <meshStandardMaterial color={roof} flatShading />
      </mesh>
      <mesh position={[-.12, .104, .27]}>
        <boxGeometry args={[.13, .24, .017]} />
        <meshStandardMaterial color="#795844" />
      </mesh>
      <mesh position={[.15, .23, .27]}>
        <boxGeometry args={[.12, .11, .019]} />
        <meshStandardMaterial color="#ffe1a2" emissive="#dd9e55" emissiveIntensity={.22} />
      </mesh>
    </group>
  )
}

function Terrain() {
  const geometry = useMemo(() => makeTerrain(), [])
  useEffect(() => () => geometry.dispose(), [geometry])

  return (
    <mesh geometry={geometry}>
      <meshStandardMaterial vertexColors flatShading roughness={1} />
    </mesh>
  )
}

function View() {
  const { size } = useThree()
  const zoom = Math.max(1, Math.min(size.height / 8.55, size.width / 15.7))

  return (
    <>
      <Framing zoom={zoom} />
      <hemisphereLight args={['#fff1d6', '#77938d', 2.15]} />
      <directionalLight position={[-4, 9, 4]} intensity={2.15} color="#ffe1b9" />
      <directionalLight position={[6, 3, -2]} intensity={.65} color="#aff1e8" />
      {[1.44, 1.32, 1.24, 1.19].map((scale, index) => (
        <mesh key={scale} rotation-x={-Math.PI / 2} position-y={-.13 + index * .017} scale={[5.4 * scale, 3.7 * scale, 1]}>
          <circleGeometry args={[1, 72]} />
          <meshBasicMaterial color={['#24484e', '#28535a', '#32716f', '#408986'][index]} />
        </mesh>
      ))}
      <Terrain />
      {trees.map(([x, z, scale], index) => <Tree key={x} x={x} z={z} scale={scale} index={index} />)}
      {cottages.map(([x, z, rotation, roof]) => <Cottage key={x} x={x} z={z} rotation={rotation} roof={roof} />)}
      {Array.from({ length: 12 }, (_, index) => {
        const z = .68 + index * .19
        const x = -.4 + .52 * Math.sin(index * .19)
        return (
          <mesh key={index} position={[x, groundHeight(x, z) - .018, z]} rotation={[-Math.PI / 2, 0, index * .3]} scale={[1.25, .66, 1]}>
            <circleGeometry args={[.126, 6]} />
            <meshStandardMaterial color="#d8c59a" />
          </mesh>
        )
      })}
      {[[-3.17, 1.15], [-2.81, 1.31], [2.77, .7], [3.12, .85], [.99, 2.1]].map(([x, z], index) => (
        <mesh key={x} position={[x, groundHeight(x, z) - .05, z]} rotation-y={index * .6} scale={[.29, .21, .22]}>
          <dodecahedronGeometry args={[1, 0]} />
          <meshStandardMaterial color="#a6aca0" flatShading />
        </mesh>
      ))}
    </>
  )
}

function Framing({ zoom }: { zoom: number }) {
  const { camera, invalidate } = useThree()
  useEffect(() => {
    if ('isOrthographicCamera' in camera && camera.isOrthographicCamera) {
      // Three.js cameras are mutable. Resize updates the existing projection in place.
      // eslint-disable-next-line react-hooks/immutability
      camera.zoom = zoom
      camera.lookAt(0, 0, 0)
      camera.updateProjectionMatrix()
      invalidate()
    }
  }, [camera, zoom, invalidate])
  return null
}

export default function Island() {
  const [contextLost, setContextLost] = useState(false)

  if (contextLost) {
    throw new Error('WebGL context lost')
  }

  return (
    <Canvas
      orthographic
      style={{ position: "absolute", inset: 0 }}
      camera={{ position: [8.8, 10.6, 13.1], near: .1, far: 60 }}
      dpr={[1, 1.5]}
      frameloop="demand"
      gl={{ alpha: true, antialias: true }}
      onCreated={({ gl }) => {
        gl.domElement.addEventListener('webglcontextlost', () => setContextLost(true), { once: true })
      }}
      fallback={<p className="scene-status" role="status">이 브라우저에서 3D 캔버스를 사용할 수 없어요.</p>}
    >
      <View />
    </Canvas>
  )
}

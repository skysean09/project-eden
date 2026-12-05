import { Canvas } from '@react-three/fiber'
import { memo, useEffect, useMemo, useRef, useState, type RefObject } from 'react'
import { groundHeight, makeTerrain } from './terrain'
import { IslandCamera } from './IslandCamera'
import { cottages, rocks, trees } from '../domain/world/islandLayout'
import { Water } from './Water'
import { isRaining, plots, type BrushLand, type DivineTool } from '../domain/world/environment'
import type { WorldState } from '../domain/world/world'
import type { Mesh } from 'three'
import type { Strike } from '../app/useSimulation'
import { IslandBrush } from './IslandBrush'
import { Fire, Lightning } from './WeatherEffects'
import { Rain } from './Rain'
import { Residents } from './Residents'
import type { Person, PersonId, Position } from '../domain/agents/person'

function Tree({ x, y, z, scale, index }: { x: number; y: number; z: number; scale: number; index: number }) {
  const palette = ['#427964', '#568c70', '#709b72', '#9da974']
  return (
    <group position={[x, y - .07, z]} scale={scale} rotation-y={index * .61}>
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

function Cottage({ x, y, z, rotation, roof }: { x: number; y: number; z: number; rotation: number; roof: string }) {
  return (
    <group position={[x, y - .07, z]} rotation-y={rotation}>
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

function Terrain({ west, east, elevations, terrain }: {
  west: number; east: number; elevations: readonly Pick<BrushLand, 'position' | 'elevation'>[]; terrain: RefObject<Mesh | null>
}) {
  const geometry = useMemo(() => makeTerrain(west, east, elevations), [west, east, elevations])
  useEffect(() => () => geometry.dispose(), [geometry])

  return (
    <mesh ref={terrain} geometry={geometry}>
      <meshStandardMaterial vertexColors flatShading roughness={1} />
    </mesh>
  )
}

const View = memo(function View({ west, east, westTree, eastTree, elevations, terrain }: {
  west: number; east: number; westTree: number; eastTree: number
  elevations: readonly Pick<BrushLand, 'position' | 'elevation'>[]; terrain: RefObject<Mesh | null>
}) {
  const height = (x: number, z: number) => groundHeight(x, z, west, east, elevations)
  return (
    <>
      <hemisphereLight args={['#fff1d6', '#77938d', 2.15]} />
      <directionalLight position={[-4, 9, 4]} intensity={2.15} color="#ffe1b9" />
      <directionalLight position={[6, 3, -2]} intensity={.65} color="#aff1e8" />
      <Water />
      <Terrain west={west} east={east} elevations={elevations} terrain={terrain} />
      {westTree > 0 && <Tree {...plots.west} y={height(plots.west.x, plots.west.z)} scale={.31 + westTree * .15} index={4} />}
      {eastTree > 0 && <Tree {...plots.east} y={height(plots.east.x, plots.east.z)} scale={.31 + eastTree * .15} index={5} />}
      {trees.map(([x, z, scale], index) => <Tree key={x} x={x} y={height(x, z)} z={z} scale={scale} index={index} />)}
      {cottages.map(([x, z, rotation, roof]) => <Cottage key={x} x={x} y={height(x, z)} z={z} rotation={rotation} roof={roof} />)}
      {Array.from({ length: 12 }, (_, index) => {
        const z = .68 + index * .19
        const x = -.4 + .52 * Math.sin(index * .19)
        return (
          <mesh key={index} position={[x, height(x, z) - .018, z]} rotation={[-Math.PI / 2, 0, index * .3]} scale={[1.25, .66, 1]}>
            <circleGeometry args={[.126, 6]} />
            <meshStandardMaterial color="#d8c59a" />
          </mesh>
        )
      })}
      {rocks.map(([x, z], index) => (
        <mesh key={x} position={[x, height(x, z) - .05, z]} rotation-y={index * .6} scale={[.29, .21, .22]}>
          <dodecahedronGeometry args={[1, 0]} />
          <meshStandardMaterial color="#a6aca0" flatShading />
        </mesh>
      ))}
    </>
  )
})

interface IslandProps {
  world?: WorldState
  tool: DivineTool | null
  onPaint: (points: readonly Position[]) => void
  strikes: readonly Strike[]
  people: readonly Person[]
  selectedId: PersonId | null
  menuOpen: boolean
  speed: number
  paused: boolean
  onSelect: (id: PersonId) => void
}

export default function Island({ world, tool, onPaint, strikes, people, selectedId, menuOpen, speed, paused, onSelect }: IslandProps) {
  const terrain = useRef<Mesh>(null)
  const reset = useRef<(() => void) | null>(null)
  const [contextLost, setContextLost] = useState(false)

  const west = world?.environment.west
  const east = world?.environment.east
  const westHeight = west?.elevation ?? 0
  const eastHeight = east?.elevation ?? 0

  const edits = Object.entries(world?.environment.edits ?? {})
  const terrainSignature = JSON.stringify(edits.flatMap(([, { position, elevation, elevationAt }]) => elevation ? [{ position: elevationAt ?? position, elevation }] : []))
  const elevations = useMemo(() => JSON.parse(terrainSignature) as Pick<BrushLand, 'position' | 'elevation'>[], [terrainSignature])
  const tick = world?.tick ?? 0
  const surface = ({ x, z }: Position) => groundHeight(x, z, westHeight, eastHeight, elevations)

  if (contextLost) {
    throw new Error('WebGL context lost')
  }

  return (
    <>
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
        <IslandCamera resetRef={reset} />
        <IslandBrush terrain={terrain} tool={tool} onPaint={onPaint} />
        <View terrain={terrain} elevations={elevations} west={westHeight} east={eastHeight} westTree={west?.tree ?? 0} eastTree={east?.tree ?? 0} />
        {world && west && isRaining(west, world.tick) && <Rain position={plots.west} radius={2.2} />}
        {world && east && isRaining(east, world.tick) && <Rain position={plots.east} radius={2.2} />}
        {edits.map(([key, edit], index) => (
          <group key={key}>
            {edit.tree > 0 && <Tree {...edit.position} y={surface(edit.position)} scale={.31 + edit.tree * .15} index={index} />}
            {isRaining(edit, tick) && <Rain position={edit.rainAt ?? edit.position} />}
            {edit.fireUntil > tick && <Fire position={edit.fireAt ?? edit.position} height={surface(edit.fireAt ?? edit.position)} />}
          </group>
        ))}
        {strikes.map(({ id, position }) => <Lightning key={id} position={position} height={surface(position)} />)}
        <Residents elevations={elevations} west={westHeight} east={eastHeight} people={people} selectedId={selectedId} speed={speed} paused={paused} onSelect={onSelect} />
      </Canvas>
      {menuOpen && <button className="camera-reset" type="button" onClick={() => reset.current?.()}>
        기본 시점으로
      </button>}
    </>
  )
}

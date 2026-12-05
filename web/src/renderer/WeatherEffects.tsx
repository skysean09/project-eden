import { useMemo } from 'react'
import { Quaternion, Vector3 } from 'three'
import type { Position } from '../domain/agents/person'

export function Fire({ position, height }: { position: Position; height: number }) {
  return (
    <group position={[position.x, height, position.z]}>
      <mesh rotation-x={-Math.PI / 2} position-y={.03}>
        <circleGeometry args={[.27, 14]} />
        <meshBasicMaterial color="#7f3e27" transparent opacity={.75} />
      </mesh>
      <mesh position={[-.10, .20, .02]} rotation-z={.3}>
        <coneGeometry args={[.17, .43, 5]} />
        <meshBasicMaterial color="#ff7836" />
      </mesh>
      <mesh position={[.06, .30, 0]} rotation-z={-.22}>
        <coneGeometry args={[.16, .57, 5]} />
        <meshBasicMaterial color="#ff9c49" />
      </mesh>
      <mesh position={[.02, .13, .10]}>
        <coneGeometry args={[.10, .27, 4]} />
        <meshBasicMaterial color="#ffe389" />
      </mesh>
    </group>
  )
}

const bolt = [[.30, 3.55, -.22], [-.18, 2.84, .04], [.15, 2.19, .07], [-.38, 1.49, -.10],
  [.09, 1.23, .20], [-.20, .54, .13], [0, .055, 0]]
const fork = [[.15, 2.19, .07], [.61, 1.66, .15], [.44, 1.19, .24]]

export function Lightning({ position, height }: { position: Position; height: number }) {
  const segments = useMemo(() => [bolt, fork].flatMap((path) => path.slice(1).map((point, index) => {
    const from = new Vector3(...path[index])
    const to = new Vector3(...point)
    const axis = to.clone().sub(from)
    return {
      center: from.lerp(to, .5),
      length: axis.length(),
      rotation: new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), axis.normalize()),
    }
  })), [])
  return (
    <group position={[position.x, height, position.z]}>
      {segments.map(({ center, length, rotation }, index) => (
        <mesh key={index} position={center} quaternion={rotation}>
          <cylinderGeometry args={[.032, .024, length, 4]} />
          <meshBasicMaterial color="#fff0b5" />
        </mesh>
      ))}
    </group>
  )
}

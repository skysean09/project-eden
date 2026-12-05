import { useFrame } from '@react-three/fiber'
import { memo, useEffect, useRef } from 'react'
import type { Group, Mesh } from 'three'
import type { Person, PersonId } from '../domain/agents/person'
import { sampleWalk } from '../domain/agents/walking'
import { MILLIS_PER_WORLD_HOUR } from '../domain/world/world'
import type { BrushLand } from '../domain/world/environment'
import { groundHeight } from './terrain'

const colors = ['#c58672', '#82a7a2', '#d2ac67', '#9a8fad', '#749c78', '#6c8eac', '#e1a48b']

interface ResidentFiguresProps {
  people: readonly Person[]
  selectedId: PersonId | null
  speed: number
  paused: boolean
  west: number
  east: number
  elevations: readonly Pick<BrushLand, 'position' | 'elevation'>[]
  onSelect: (id: PersonId) => void
}

type FigureProps = Omit<ResidentFiguresProps, 'people'> & { person: Person; color: string }

function Figure({ person, color, selectedId, speed, paused, west, east, elevations, onSelect }: FigureProps) {
  const figure = useRef<Group>(null)
  const upper = useRef<Group>(null)
  const left = useRef<Mesh>(null)
  const right = useRef<Mesh>(null)
  const reducedMotion = useRef(false)
  const playback = useRef({ startTick: -1, progress: 0 })
  const { x, z } = person.position

  useEffect(() => {
    const query = matchMedia('(prefers-reduced-motion: reduce)')
    const sync = () => { reducedMotion.current = query.matches }
    sync()
    query.addEventListener('change', sync)
    return () => query.removeEventListener('change', sync)
  }, [])

  useFrame(({ invalidate }, delta) => {
    if (!figure.current || !upper.current || !left.current || !right.current) return
    const { walk } = person
    let position = person.position
    let swing = 0
    let bob = 0

    if (walk) {
      if (playback.current.startTick !== walk.startTick) {
        playback.current = { startTick: walk.startTick, progress: 0 }
      } else if (!paused && !document.hidden) {
        playback.current.progress = Math.min(.995, playback.current.progress + Math.min(delta, .1) * 1000 * speed / MILLIS_PER_WORLD_HOUR)
      }
      const pose = sampleWalk(walk.path, playback.current.progress)
      position = pose
      figure.current.rotation.y = pose.heading
      if (!reducedMotion.current && playback.current.progress < .995) {
        const phase = playback.current.progress * Math.PI * 6
        swing = Math.sin(phase) * .56
        bob = Math.abs(Math.sin(phase)) * .025
      }
      if (!paused && !document.hidden && playback.current.progress < .995) invalidate()
    }

    figure.current.position.set(position.x, groundHeight(position.x, position.z, west, east, elevations) - .02, position.z)
    upper.current.position.y = bob
    left.current.rotation.x = swing
    right.current.rotation.x = -swing
  })

  return (
    <group
      ref={figure}
      position={[x, groundHeight(x, z, west, east, elevations) - .02, z]}
      onClick={(event) => {
        if (event.button !== 0 || event.delta > 4) return
        event.stopPropagation()
        onSelect(person.id)
      }}
    >
      <group ref={upper}>
        <mesh position-y={.185}>
          <capsuleGeometry args={[.082, .10, 3, 7]} />
          <meshStandardMaterial color={color} flatShading />
        </mesh>
        <mesh position-y={.335}>
          <icosahedronGeometry args={[.087, 1]} />
          <meshStandardMaterial color="#e9ba8d" flatShading />
        </mesh>
      </group>
      <mesh ref={left} position={[-.041, .065, 0]}>
        <boxGeometry args={[.055, .13, .06]} />
        <meshStandardMaterial color="#454950" />
      </mesh>
      <mesh ref={right} position={[.041, .065, 0]}>
        <boxGeometry args={[.055, .13, .06]} />
        <meshStandardMaterial color="#454950" />
      </mesh>
      {person.id === selectedId && (
        <mesh position-y={.054} rotation-x={-Math.PI / 2}>
          <ringGeometry args={[.18, .209, 24]} />
          <meshBasicMaterial color="#fff1ae" depthTest={false} />
        </mesh>
      )}
    </group>
  )
}

export const Residents = memo(function Residents({ people, ...props }: ResidentFiguresProps) {
  return (
    <group>
      {people.map((person, index) => (
        <Figure key={person.id} person={person} color={colors[index % colors.length]} {...props} />
      ))}
    </group>
  )
}, (previous, next) =>
  previous.selectedId === next.selectedId && previous.onSelect === next.onSelect
  && previous.speed === next.speed && previous.paused === next.paused
  && previous.west === next.west && previous.east === next.east && previous.elevations === next.elevations
  && previous.people.length === next.people.length
  && previous.people.every((person, index) => {
    const updated = next.people[index]
    return person.id === updated.id && person.position.x === updated.position.x && person.position.z === updated.position.z
      && person.walk?.startTick === updated.walk?.startTick
  }))

import { memo } from 'react'
import type { Person, PersonId } from '../domain/agents/person'
import { groundHeight } from './terrain'

const colors = ['#c58672', '#82a7a2', '#d2ac67', '#9a8fad', '#749c78', '#6c8eac', '#e1a48b']

interface ResidentFiguresProps {
  people: readonly Person[]
  selectedId: PersonId | null
  onSelect: (id: PersonId) => void
}

export const Residents = memo(function Residents({ people, selectedId, onSelect }: ResidentFiguresProps) {
  return (
    <group>
      {people.map((person, index) => {
        const { x, z } = person.position
        return (
          <group
            key={person.id}
            position={[x, groundHeight(x, z) - .02, z]}
            onClick={(event) => {
              if (event.button !== 0 || event.delta > 4) return
              event.stopPropagation()
              onSelect(person.id)
            }}
          >
            <mesh position-y={.14}>
              <capsuleGeometry args={[.085, .14, 3, 7]} />
              <meshStandardMaterial color={colors[index % colors.length]} flatShading />
            </mesh>
            <mesh position-y={.32}>
              <icosahedronGeometry args={[.089, 1]} />
              <meshStandardMaterial color="#e9ba8d" flatShading />
            </mesh>
            {person.id === selectedId && (
              <mesh position-y={.054} rotation-x={-Math.PI / 2}>
                <ringGeometry args={[.18, .209, 24]} />
                <meshBasicMaterial color="#fff1ae" depthTest={false} />
              </mesh>
            )}
          </group>
        )
      })}
    </group>
  )
}, (previous, next) =>
  previous.selectedId === next.selectedId && previous.onSelect === next.onSelect
  && previous.people.length === next.people.length
  && previous.people.every((person, index) => {
    const updated = next.people[index]
    return person.id === updated.id && person.position.x === updated.position.x && person.position.z === updated.position.z
  }))

import { elevationOffset } from '../domain/world/environment'
import { BufferGeometry, Color, Float32BufferAttribute, Vector3 } from 'three'

const sectors = 36
const rings = [0, 0.24, 0.49, 0.73, 0.89, 1, 1.1, 1.15]
const meadow = ['#91b686', '#a2c591', '#a8c597', '#98bc91', '#a5c494']
const sand = ['#ebcc9f', '#e3bb90', '#e9d6ad']
const shore = ['#7db9a9', '#93c7ad', '#a0c6ac']
const shallows = ['#47958f', '#519e96', '#5ba99c']

export function groundHeight(x: number, z: number, west = 0, east = 0) {
  const ridge = 0.93 * Math.exp(-((x + 2.5) ** 2 / 4 + (z + 1.15) ** 2 / 2.1))
  const hill = 0.55 * Math.exp(-((x - 2.35) ** 2 / 2 + (z + 1.25) ** 2 / 2))
  return 0.39 + ridge + hill + 0.09 * Math.sin(x * 1.6 + z * 1.2) + ((west || east) ? elevationOffset({ x, z }, west, east) : 0)
}

function terrainPoint(ring: number, index: number, west: number, east: number) {
  const stagger = ring % 2 === 0 ? .32 : 0
  const angle = (index % sectors + stagger) * Math.PI * 2 / sectors
  const outline = 1 + .075 * Math.sin(angle * 3 + 1) + .045 * Math.cos(angle * 5 - .4)
    + .023 * Math.sin(angle * 8 + .6)
  const radius = rings[ring] * outline
  const x = 5.35 * radius * Math.cos(angle)
  const z = 3.7 * radius * Math.sin(angle)
  const height = ring < 4 ? groundHeight(x, z, west, east) : [0.31, 0.12, -0.035, -0.05][ring - 4]
  return new Vector3(x, height, z)
}

export function makeTerrain(west: number, east: number) {
  const positions: number[] = []
  const colors: number[] = []

  function triangle(a: Vector3, b: Vector3, c: Vector3, palette: string[], index: number) {
    const color = new Color(palette[index % palette.length])
    for (const vertex of [a, b, c]) {
      positions.push(vertex.x, vertex.y, vertex.z)
      colors.push(color.r, color.g, color.b)
    }
  }

  for (let ring = 1; ring < rings.length; ring++) {
    const palette = ring <= 4 ? meadow : ring === 5 ? sand : ring === 6 ? shore : shallows
    for (let i = 0; i < sectors; i++) {
      const inner = terrainPoint(ring - 1, i, west, east)
      const outer = terrainPoint(ring, i, west, east)
      const nextOuter = terrainPoint(ring, i + 1, west, east)
      triangle(inner, nextOuter, outer, palette, i * 13 + ring + Math.floor(i / 4))
      if (ring > 1) {
        triangle(inner, terrainPoint(ring - 1, i + 1, west, east), nextOuter, palette, i * 7 + ring + Math.floor(i / 4) + 1)
      }
    }
  }

  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3))
  geometry.setAttribute('color', new Float32BufferAttribute(colors, 3))
  geometry.computeVertexNormals()
  return geometry
}

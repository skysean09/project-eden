import { useThree } from '@react-three/fiber'
import { useLayoutEffect, useRef, type RefObject } from 'react'
import { Mesh, Raycaster, Vector2 } from 'three'
import type { Position } from '../domain/agents/person'
import { brushKey, brushPosition, type DivineTool } from '../domain/world/environment'

export function IslandBrush({ terrain, tool, onPaint }: {
  terrain: RefObject<Mesh | null>
  tool: DivineTool | null
  onPaint: (points: readonly Position[]) => void
}) {
  const { gl, camera } = useThree()
  const send = useRef(onPaint)
  useLayoutEffect(() => { send.current = onPaint }, [onPaint])

  useLayoutEffect(() => {
    if (!tool) return
    const canvas = gl.domElement
    const ray = new Raycaster()
    const ndc = new Vector2()
    const seen = new Set<string>()
    let active: number | null = null
    let last: { x: number; y: number } | null = null
    canvas.style.cursor = 'crosshair'

    function paint(event: PointerEvent) {
      const ground = terrain.current
      if (!ground) return
      const rect = canvas.getBoundingClientRect()
      const x = event.clientX
      const y = event.clientY
      const start = last ?? { x, y }
      const steps = Math.max(1, Math.min(120, Math.ceil(Math.hypot(x - start.x, y - start.y) / 3)))
      const points: Position[] = []
      for (let step = 1; step <= steps; step++) {
        const fraction = step / steps
        ndc.set(
          (start.x + (x - start.x) * fraction - rect.left) / rect.width * 2 - 1,
          1 - (start.y + (y - start.y) * fraction - rect.top) / rect.height * 2,
        )
        ray.setFromCamera(ndc, camera)
        const hit = ray.intersectObject(ground, false)[0]?.point
        if (!hit) continue
        const point = { x: Math.round(hit.x * 1000) / 1000, z: Math.round(hit.z * 1000) / 1000 }
        if (!brushPosition(point)) continue
        const key = brushKey(point)
        if (seen.has(key)) continue
        seen.add(key)
        points.push(point)
      }
      last = { x, y }
      for (let i = 0; i < points.length; i += 24) send.current(points.slice(i, i + 24))
    }

    function down(event: PointerEvent) {
      if (event.button !== 0) return
      event.stopImmediatePropagation()
      if (active !== null) return
      active = event.pointerId
      seen.clear()
      canvas.setPointerCapture(active)
      paint(event)
    }
    function move(event: PointerEvent) {
      if (active !== event.pointerId) return
      event.stopImmediatePropagation()
      paint(event)
    }
    function end(event: PointerEvent) {
      if (active !== event.pointerId) return
      event.stopImmediatePropagation()
      if (event.type === 'pointerup') paint(event)
      last = null
      active = null
    }
    function click(event: MouseEvent) {
      if (event.button === 0) event.stopImmediatePropagation()
    }
    canvas.addEventListener('pointerdown', down, true)
    canvas.addEventListener('pointermove', move, true)
    canvas.addEventListener('pointerup', end, true)
    canvas.addEventListener('pointercancel', end, true)
    canvas.addEventListener('lostpointercapture', end, true)
    canvas.addEventListener('click', click, true)
    return () => {
      if (active !== null && canvas.hasPointerCapture(active)) canvas.releasePointerCapture(active)
      canvas.style.cursor = ''
      canvas.removeEventListener('pointerdown', down, true)
      canvas.removeEventListener('pointermove', move, true)
      canvas.removeEventListener('pointerup', end, true)
      canvas.removeEventListener('pointercancel', end, true)
      canvas.removeEventListener('lostpointercapture', end, true)
      canvas.removeEventListener('click', click, true)
    }
  }, [camera, gl, terrain, tool])

  return null
}

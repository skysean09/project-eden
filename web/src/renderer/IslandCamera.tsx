import { useThree } from '@react-three/fiber'
import { useLayoutEffect, useRef, type RefObject } from 'react'
import { MathUtils, MOUSE, OrthographicCamera, TOUCH, Vector3 } from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'

const storageKey = 'eden:island-camera:v1'
const defaultOffset = new Vector3(8.8, 11.5, 13.1)
const defaultTarget = new Vector3(0, .25, 0)
const minZoom = .75
const maxZoom = 2.4

function frameIsland(camera: OrthographicCamera, width: number, height: number) {
  const compact = width <= 680
  const usableWidth = compact ? width * .96 : width * .72
  const usableHeight = height * (compact ? .68 : .86)

  // Offset the projection instead of the world, so orbiting still centres on the island.
  if (width > 0 && height > 0) {
    camera.setViewOffset(width, height, compact ? 0 : -width * .17, compact ? -height * .16 : 0, width, height)
  }
  return Math.max(.01, Math.min(usableWidth / 16.8, usableHeight / 10.5))
}

function readView() {
  try {
    const data = JSON.parse(localStorage.getItem(storageKey) ?? 'null')
    if (!Array.isArray(data) || data.length !== 7 || !data.every(Number.isFinite)) return null
    const [x, y, z, dx, dy, dz, zoom] = data
    const target = new Vector3(x, y, z).clampLength(0, 2.35)
    const offset = new Vector3(dx, dy, dz)
    if (offset.lengthSq() < 1) return null
    return {
      target,
      offset: offset.setLength(defaultOffset.length()),
      zoom: MathUtils.clamp(zoom, minZoom, maxZoom),
    }
  } catch {
    return null
  }
}

export function IslandCamera({ resetRef }: { resetRef: RefObject<(() => void) | null> }) {
  const { camera, gl, get, invalidate, size } = useThree()
  const fit = useRef<((width: number, height: number) => void) | null>(null)

  useLayoutEffect(() => {
    if (!(camera instanceof OrthographicCamera)) return
    const canvas = gl.domElement
    const controls = new OrbitControls(camera, canvas)
    controls.mouseButtons = { LEFT: null, MIDDLE: MOUSE.PAN, RIGHT: MOUSE.ROTATE }
    controls.touches = { ONE: TOUCH.ROTATE, TWO: TOUCH.DOLLY_PAN }
    controls.screenSpacePanning = false
    controls.minPolarAngle = Math.PI / 9
    controls.maxPolarAngle = Math.PI * .40
    controls.maxTargetRadius = 2.35
    const initialSize = get().size
    let fittedZoom = frameIsland(camera, initialSize.width, initialSize.height)
    let saveTimer: number | undefined

    function setZoom(ortho: OrthographicCamera, multiplier: number) {
      ortho.zoom = fittedZoom * MathUtils.clamp(multiplier, minZoom, maxZoom)
      ortho.updateProjectionMatrix()
    }

    function setView(ortho: OrthographicCamera, target: Vector3, offset: Vector3, zoom: number) {
      controls.target.copy(target)
      ortho.position.copy(target).add(offset)
      setZoom(ortho, zoom)
      controls.update()
      invalidate()
    }

    fit.current = (width, height) => {
      const multiplier = camera.zoom / fittedZoom
      fittedZoom = frameIsland(camera, width, height)
      controls.minZoom = fittedZoom * minZoom
      controls.maxZoom = fittedZoom * maxZoom
      setZoom(camera, multiplier)
      invalidate()
    }
    controls.minZoom = fittedZoom * minZoom
    controls.maxZoom = fittedZoom * maxZoom

    const saved = readView()
    setView(camera, saved?.target ?? defaultTarget, saved?.offset ?? defaultOffset, saved?.zoom ?? 1)

    const saveView = () => {
      try {
        const offset = camera.position.clone().sub(controls.target)
        localStorage.setItem(storageKey, JSON.stringify([
          ...controls.target.toArray(), ...offset.toArray(), camera.zoom / fittedZoom,
        ]))
      } catch {
        // The camera still works when storage is unavailable.
      }
    }
    const changed = () => {
      invalidate()
      window.clearTimeout(saveTimer)
      saveTimer = window.setTimeout(saveView, 120)
    }
    const flushView = () => {
      window.clearTimeout(saveTimer)
      saveView()
    }
    resetRef.current = () => {
      setView(camera, defaultTarget, defaultOffset, 1)
      flushView()
    }

    function zoomWithKey(event: KeyboardEvent) {
      if (event.ctrlKey || event.metaKey || event.altKey) return
      const factor = event.key === '+' || event.key === '=' ? 1.15 : event.key === '-' ? 1 / 1.15 : 1
      if (factor !== 1 && camera instanceof OrthographicCamera) {
        event.preventDefault()
        setZoom(camera, camera.zoom / fittedZoom * factor)
        controls.update()
        changed()
      }
    }
    const focus = () => canvas.focus({ preventScroll: true })
    canvas.setAttribute('tabindex', '0')
    canvas.setAttribute('aria-label', '섬 카메라. 방향키로 이동, Shift와 방향키로 회전, 더하기와 빼기로 확대·축소')
    canvas.addEventListener('pointerdown', focus)
    canvas.addEventListener('keydown', zoomWithKey)
    controls.listenToKeyEvents(canvas)
    controls.addEventListener('change', changed)
    controls.addEventListener('end', flushView)
    window.addEventListener('pagehide', flushView)

    return () => {
      window.clearTimeout(saveTimer)
      resetRef.current = null
      fit.current = null
      canvas.removeEventListener('pointerdown', focus)
      canvas.removeEventListener('keydown', zoomWithKey)
      window.removeEventListener('pagehide', flushView)
      controls.removeEventListener('change', changed)
      controls.removeEventListener('end', flushView)
      controls.dispose()
    }
  }, [camera, gl, get, invalidate, resetRef])

  useLayoutEffect(() => {
    fit.current?.(size.width, size.height)
  }, [size.width, size.height])
  return null
}

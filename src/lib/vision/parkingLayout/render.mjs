// Optional render adapters. Neither takes over the app's camera, render loop, or controls.
import { toScene } from './lot.mjs'

const palette = {
  unknown: '#516576',
  available: '#18885c',
  occupied: '#ad364b',
  reserved: '#3474bc',
}
const clamp = (n) => Math.max(0, Math.min(1, n))
function reveal(index, count, progress) {
  const t = clamp((progress - (0.64 * index) / Math.max(1, count - 1)) / 0.36)
  return t * t * (3 - 2 * t)
}

/** Draw onto an existing canvas, in image coordinates. Call after drawing the photo. */
export function drawLot(
  ctx,
  lot,
  { progress = 1, alpha = 0.52, colors = palette } = {},
) {
  ctx.save()
  let i = 0
  for (const row of lot.rows)
    for (const s of row.spaces) {
      const t = reveal(i++, lot.count, progress)
      if (!t) continue
      ctx.save()
      ctx.translate(...s.center)
      ctx.rotate((s.angle * Math.PI) / 180)
      ctx.scale(0.85 + 0.15 * t, 0.85 + 0.15 * t)
      ctx.fillStyle = colors[s.status] ?? palette.unknown
      ctx.globalAlpha = clamp(alpha) * t
      ctx.fillRect(-s.width / 2, -s.depth / 2, s.width, s.depth)
      ctx.globalAlpha = t
      ctx.strokeStyle = s.source === 'inferred' ? '#ffbe55' : '#ecf7ff'
      ctx.lineWidth = Math.max(0.75, s.width * 0.045)
      if (s.source === 'inferred')
        ctx.setLineDash([s.width * 0.15, s.width * 0.12])
      ctx.strokeRect(-s.width / 2, -s.depth / 2, s.width, s.depth)
      ctx.restore()
    }
  ctx.restore()
}

/** Build an instanced Three.js ground overlay. Pass the app's existing THREE namespace. */
export function createLotMesh(
  THREE,
  lot,
  { unitsPerPixel = 1, colors = palette } = {},
) {
  const bays = toScene(lot, unitsPerPixel)
  const group = new THREE.Group()
  const quad = new THREE.PlaneGeometry(1, 1)
  quad.rotateX(-Math.PI / 2)
  function layer() {
    const mat = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide })
    const mesh = new THREE.InstancedMesh(quad, mat, bays.length)
    mesh.frustumCulled = false
    group.add(mesh)
    return mesh
  }
  const lines = layer(),
    tiles = layer()
  const sources = lot.rows.flatMap((row) => row.spaces.map((s) => s.source))
  const temp = new THREE.Object3D()
  const color = new THREE.Color()
  for (const [i, b] of bays.entries()) {
    lines.setColorAt(
      i,
      color.set(sources[i] === 'inferred' ? '#ffbd52' : '#d3dee5'),
    )
    tiles.setColorAt(i, color.set(colors[b.status] ?? palette.unknown))
  }
  function setProgress(progress) {
    for (const [i, b] of bays.entries()) {
      const t = reveal(i, bays.length, progress)
      const [x, , z] = b.position
      temp.position.set(x, b.width * (0.006 + 0.4 * (1 - t)), z)
      temp.rotation.y = b.rotationY
      temp.scale.set(b.width * t, 1, b.depth * t)
      temp.updateMatrix()
      lines.setMatrixAt(i, temp.matrix)
      temp.position.y += b.width * 0.004
      temp.scale.set(b.width * t * 0.94, 1, (b.depth - 0.06 * b.width) * t)
      temp.updateMatrix()
      tiles.setMatrixAt(i, temp.matrix)
    }
    lines.instanceMatrix.needsUpdate = tiles.instanceMatrix.needsUpdate = true
  }
  setProgress(1)
  return {
    group,
    tiles,
    bays,
    setProgress,
    setStatus(index, status) {
      if (!bays[index]) throw new RangeError('Invalid bay index')
      bays[index].status = status
      tiles.setColorAt(index, color.set(colors[status] ?? palette.unknown))
      tiles.instanceColor.needsUpdate = true
    },
    dispose() {
      group.removeFromParent()
      for (const mesh of [tiles, lines]) {
        mesh.dispose()
        mesh.material.dispose()
      }
      quad.dispose()
    },
  }
}

// Arithmetic for a loaded shape in its place. It knows nothing about WebGL.
function dot3(a, b) {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
}

function shapePoint(m, x, y, z) {
  return [0, 1, 2].map(i => m[i] * x + m[i + 4] * y + m[i + 8] * z + m[i + 12])
}

// What an Actor without a model has: one meter of room in every direction, and nothing to draw.
const emptyShape = { parts: [], meshes: [], materials: [], box: { min: [-.5, -.5, -.5], max: [.5, .5, .5] } }

// Pairs of corners, as placeShape orders them.
const boxEdges = new Uint32Array([0, 1, 1, 3, 3, 2, 2, 0, 4, 5, 5, 7, 7, 6, 6, 4, 0, 4, 1, 5, 2, 6, 3, 7])

// The least and the most of some points along each axis.
function boundsOf(points) {
  const along = pick => [0, 1, 2].map(axis => points.reduce((found, point) => pick(found, point[axis]), points[0][axis]))
  return { min: along(Math.min), max: along(Math.max) }
}
const middleOf = ({ min, max }) => min.map((value, axis) => (value + max[axis]) / 2)

function boxCenter(placement) {
  const { corners } = placement
  return corners[0].map((value, i) => (value + corners[7][i]) / 2)
}

// Degrees turn around z first, then x, then y, so y always turns around the world's up.
function placeShape(shape, position, rotation, scale) {
  function turn(degrees) {
    const quarter = degrees / 90
    if (Number.isInteger(quarter)) {
      const i = (quarter % 4 + 4) % 4
      return [[1, 0], [0, 1], [-1, 0], [0, -1]][i]
    }
    const angle = degrees * Math.PI / 180
    return [Math.cos(angle), Math.sin(angle)]
  }

  const [[cx, sx], [cy, sy], [cz, sz]] = rotation.map(turn)
  const axes = [
    [cy * cz + sy * sx * sz, cx * sz, cy * sx * sz - sy * cz],
    [sy * sx * cz - cy * sz, cx * cz, cy * sx * cz + sy * sz],
    [sy * cx, -sx, cy * cx]
  ].map(axis => axis.map(value => value + 0))
  const matrix = axes.flatMap((axis, i) => [...axis.map(value => value * scale[i] + 0), 0])
  matrix.push(...position, 1)

  const { min, max } = shape.box
  const corners = []
  while (corners.length < 8) {
    const i = corners.length
    corners.push(shapePoint(matrix,
      i & 1 ? max[0] : min[0],
      i & 2 ? max[1] : min[1],
      i & 4 ? max[2] : min[2]
    ))
  }
  return { shape, position, rotation, scale, axes, matrix, corners }
}

const edgeCache = new WeakMap()

// Pairs of vertices where a surface ends or creases by more than 25 degrees.
function hardEdges(part) {
  if (edgeCache.has(part)) return edgeCache.get(part)
  const { positions: v, indices } = part
  const count = v.length / 3
  const order = Uint32Array.from({ length: count }, (_, i) => i)
  const weld = new Uint32Array(count)

  // A seam in the file needn't be a crease in the surface.
  function compare(a, b) {
    return v[3 * a] - v[3 * b] || v[3 * a + 1] - v[3 * b + 1] || v[3 * a + 2] - v[3 * b + 2]
  }

  order.sort(compare)
  let first = order[0]
  for (const i of order) {
    if (compare(i, first)) first = i
    weld[i] = first
  }

  const edges = new Map()
  const normals = new Float64Array(indices.length)
  const limit = Math.cos(25 * Math.PI / 180)

  // Keep the first face until a second arrives. A third always makes a hard edge.
  function add(a, b, i) {
    const reverse = b * count + a
    const key = edges.has(reverse) ? reverse : a * count + b
    const j = edges.get(key)
    if (j === undefined) edges.set(key, i)
    else if (j < 0) edges.set(key, -2)
    else {
      const cosine = normals[i] * normals[j] + normals[i + 1] * normals[j + 1] + normals[i + 2] * normals[j + 2]
      edges.set(key, cosine < limit ? -2 : -1)
    }
  }

  let next = 0
  while (next < indices.length) {
    const i = next
    next += 3
    const a = weld[indices[i]]
    const b = weld[indices[i + 1]]
    const c = weld[indices[i + 2]]
    const ux = v[3 * b] - v[3 * a]
    const uy = v[3 * b + 1] - v[3 * a + 1]
    const uz = v[3 * b + 2] - v[3 * a + 2]
    const vx = v[3 * c] - v[3 * a]
    const vy = v[3 * c + 1] - v[3 * a + 1]
    const vz = v[3 * c + 2] - v[3 * a + 2]
    const x = uy * vz - uz * vy
    const y = uz * vx - ux * vz
    const z = ux * vy - uy * vx
    const length = Math.hypot(x, y, z)
    if (!length) continue
    normals[i] = x / length
    normals[i + 1] = y / length
    normals[i + 2] = z / length
    add(a, b, i)
    add(b, c, i)
    add(c, a, i)
  }

  const pairs = []
  for (const [key, face] of edges) {
    if (face !== -1) pairs.push(Math.floor(key / count), key % count)
  }
  const result = new Uint32Array(pairs)
  edgeCache.set(part, result)
  return result
}

// Decodes pictures and finds every edge before drawing. Lets the page draw in between when it takes long.
async function prepareShapes(shapes, arrived) {
  const total = shapes.reduce((sum, shape) => sum + shape.parts.length + (shape.images?.length || 0), 0)
  let done = 0
  let rested = performance.now()
  arrived(0)
  if (!total) {
    arrived(1)
    return
  }

  function finished() {
    done += 1
    if (done < total) arrived(done / total)
  }

  for (const shape of shapes) {
    await decodeImages(shape, finished)
    for (const part of shape.parts) {
      hardEdges(part)
      finished()
      if (performance.now() - rested < 16) continue
      await new Promise(resolve => setTimeout(resolve))
      rested = performance.now()
    }
  }
  arrived(1)
}

// Pairs of vertices for every side of every triangle: the wireframe.
function triangleEdges({ indices }) {
  const edges = new Uint32Array(indices.length * 2)
  for (let index = 0; index < indices.length; index += 3) {
    const [a, b, c] = indices.subarray(index, index + 3)
    edges.set([a, b, b, c, c, a], index * 2)
  }
  return edges
}

function flatAxis(shape) {
  const { min, max } = shape.box
  const sizes = max.map((value, i) => value - min[i])
  const limit = Math.max(...sizes) * 1e-6
  return sizes.findIndex(size => size <= limit)
}

// Where a line meets the shape, and which way the face there points.
// The direction comes toward the viewer, and prefer chooses which hits to keep. Like drawing, it skips the back of what has one side.
function hitShape(placement, origin, direction, prefer) {
  const { position, axes, scale, shape } = placement
  const { min, max } = shape.box

  // Undo the rotation but leave the scale on the geometry. A scale can be zero.
  const delta = origin.map((value, i) => value - position[i])
  const [x, y, z] = axes.map(axis => dot3(axis, delta))
  const [dx, dy, dz] = axes.map(axis => dot3(axis, direction))
  let low = -Infinity
  let high = Infinity

  function slab(i, start, step) {
    const a = min[i] * scale[i] - start
    const b = max[i] * scale[i] - start
    const pad = 1e-10 * Math.max(1, Math.abs(start), Math.abs(a), Math.abs(b))
    if (!step) return a <= pad && b >= -pad
    const left = (a - pad) / step
    const right = (b + pad) / step
    low = Math.max(low, Math.min(left, right))
    high = Math.min(high, Math.max(left, right))
    return low <= high
  }

  if (!slab(0, x, dx) || !slab(1, y, dy) || !slab(2, z, dz)) return null

  const [sx, sy, sz] = scale
  const epsilon = 1e-10
  let best = null
  let face = null
  for (const { positions: v, indices, material } of shape.parts) {
    const { doubleSided } = shape.materials[material]
    let next = 0
    while (next < indices.length) {
      const i = next
      next += 3
      const a = 3 * indices[i]
      const b = 3 * indices[i + 1]
      const c = 3 * indices[i + 2]
      const ux = (v[b] - v[a]) * sx
      const uy = (v[b + 1] - v[a + 1]) * sy
      const uz = (v[b + 2] - v[a + 2]) * sz
      const vx = (v[c] - v[a]) * sx
      const vy = (v[c + 1] - v[a + 1]) * sy
      const vz = (v[c + 2] - v[a + 2]) * sz
      const px = dy * vz - dz * vy
      const py = dz * vx - dx * vz
      const pz = dx * vy - dy * vx
      const det = ux * px + uy * py + uz * pz
      if (!det || det > 0 && !doubleSided) continue

      const tx = x - v[a] * sx
      const ty = y - v[a + 1] * sy
      const tz = z - v[a + 2] * sz
      const u = (tx * px + ty * py + tz * pz) / det
      if (u < -epsilon || u > 1 + epsilon) continue
      const qx = ty * uz - tz * uy
      const qy = tz * ux - tx * uz
      const qz = tx * uy - ty * ux
      const w = (dx * qx + dy * qy + dz * qz) / det
      if (w < -epsilon || u + w > 1 + epsilon) continue
      const t = (vx * qx + vy * qy + vz * qz) / det
      if (Number.isFinite(t) && prefer(t, best)) {
        best = t
        face = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx]
      }
    }
  }
  if (best === null) return null
  const length = Math.hypot(...face)
  const normal = [0, 1, 2].map(i => axes.reduce((sum, axis, j) => sum + axis[i] * face[j], 0) / length)
  return { distance: best, normal }
}

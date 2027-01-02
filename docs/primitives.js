// The shapes Granular makes itself. Each one is an asset like a .glb file, but an Actor sizes it in meters instead of scaling it.
// Starting sizes are in meters, and the order is the one Vision shows. Along x, y and z, resize says which size a square changes.
const primitives = {
  plane: { name: 'Plane', sizes: { width: 1, height: 1 }, resize: ['width', 'height', null] },
  box: { name: 'Box', sizes: { width: 1, height: 1, depth: 1 }, resize: ['width', 'height', 'depth'] },
  sphere: { name: 'Sphere', sizes: { radius: .5 }, resize: ['radius', 'radius', 'radius'] },
  cylinder: { name: 'Cylinder', sizes: { radius: .5, height: 1 }, resize: ['radius', 'height', 'radius'] },
  cone: { name: 'Cone', sizes: { radius: .5, height: 1 }, resize: ['radius', 'height', 'radius'] },
  capsule: { name: 'Capsule', sizes: { radius: .25, height: 1 }, resize: ['radius', 'height', 'radius'] }
}
const plainGray = '#999999' // Until an Actor chooses its own color.
const sizeNames = ['width', 'height', 'depth', 'radius']

// Faces that are flat rectangles, one meter wide. Each has the axis it looks along and the side it is on.
function flatFaces(faces) {
  const positions = []
  const normals = []
  const indices = []
  for (const { axis, side, distance } of faces) {
    const first = positions.length / 3
    for (const [across, up] of [[-.5, -.5], [.5, -.5], [.5, .5], [-.5, .5]]) {
      const point = [0, 0, 0]
      const normal = [0, 0, 0]
      point[axis] = side * distance
      point[(axis + 1) % 3] = side * across
      point[(axis + 2) % 3] = up
      normal[axis] = side
      positions.push(...point)
      normals.push(...normal)
    }
    indices.push(first, first + 1, first + 2, first, first + 2, first + 3)
  }
  return { positions, normals, indices }
}

// Turns outlines around y. Each outline is a list of [radius, y, normal outward, normal up], from the bottom to the top.
// Where two outlines meet there is an edge. Inside one the surface is smooth.
function turnedFaces(outlines) {
  const columns = 48
  const positions = []
  const normals = []
  const indices = []
  for (const outline of outlines) {
    const first = positions.length / 3
    for (const [radius, y, outward, up] of outline) {
      for (let column = 0; column <= columns; column++) {
        const angle = column % columns / columns * 2 * Math.PI
        positions.push(radius * Math.cos(angle), y, radius * Math.sin(angle))
        normals.push(outward * Math.cos(angle), up, outward * Math.sin(angle))
      }
    }
    for (let ring = 0; ring < outline.length - 1; ring++) {
      for (let column = 0; column < columns; column++) {
        const below = first + ring * (columns + 1) + column
        const above = below + columns + 1
        if (outline[ring][0]) indices.push(below, above, below + 1)
        if (outline[ring + 1][0]) indices.push(below + 1, above, above + 1)
      }
    }
  }
  return { positions, normals, indices }
}

// Two half balls, moved apart when the height is more than the two of them.
function roundOutline(radius, height) {
  const steps = 12
  const away = height / 2 - radius
  const half = side => Array.from({ length: steps + 1 }, (_, step) => {
    const angle = (side < 0 ? step - steps : step) / steps * Math.PI / 2
    const outward = Math.abs(angle) === Math.PI / 2 ? 0 : Math.cos(angle)
    return [radius * outward, side * away + radius * Math.sin(angle), outward, Math.sin(angle)]
  })
  return [...half(-1), ...half(1).slice(away ? 0 : 1)]
}

const disc = side => {
  const line = [[0, side / 2, 0, side], [.5, side / 2, 0, side]]
  return side < 0 ? line : line.reverse()
}
const slant = Math.hypot(1, .5)
const primitiveFaces = {
  plane: () => flatFaces([{ axis: 2, side: 1, distance: 0 }]),
  box: () => flatFaces([0, 1, 2].flatMap(axis => [-1, 1].map(side => ({ axis, side, distance: .5 })))),
  sphere: () => turnedFaces([roundOutline(.5, 1)]),
  cylinder: () => turnedFaces([disc(-1), [[.5, -.5, 1, 0], [.5, .5, 1, 0]], disc(1)]),
  cone: () => turnedFaces([disc(-1), [[.5, -.5, 1 / slant, .5 / slant], [0, .5, 1 / slant, .5 / slant]]]),
  capsule: height => turnedFaces([roundOutline(.25, height)])
}

// The same plain data that readGlb returns.
function makePrimitive(kind, height) {
  const { positions, normals, indices } = primitiveFaces[kind](height)
  const box = { min: [0, 1, 2], max: [0, 1, 2] }
  for (const axis of [0, 1, 2]) {
    const values = positions.filter((_, index) => index % 3 === axis)
    box.min[axis] = Math.min(...values)
    box.max[axis] = Math.max(...values)
  }
  return {
    parts: [{ mesh: 0, material: 0, positions: new Float32Array(positions), normals: new Float32Array(normals), indices: new Uint32Array(indices) }],
    meshes: [{ name: primitives[kind].name, vertices: positions.length / 3, triangles: indices.length / 3 }],
    materials: [{ name: 'Gray', color: plainGray, opacity: 1, seeThrough: false, doubleSided: kind === 'plane', unlit: false }],
    box
  }
}

// Every Actor with the same kind shares one shape. Only capsules need one for each proportion, so their ends stay round.
const madeShapes = new Map()
function primitiveShape(kind, height = 1) {
  const key = `${kind} ${height}`
  if (!madeShapes.has(key)) {
    if (madeShapes.size > 200) madeShapes.clear() // Resizing a capsule leaves many behind.
    madeShapes.set(key, makePrimitive(kind, height))
  }
  return madeShapes.get(key)
}

// The same shape with its material in another color. What takes long to prepare belongs to its parts, which stay the same.
function paintedShape(shape, color) {
  const [material] = shape.materials
  return material.color === color ? shape : { ...shape, materials: [{ ...material, color }] }
}

// The shape for some sizes, and how much to stretch it in each direction.
function sizedPrimitive(kind, { width, height, depth, radius }) {
  if (kind === 'plane') return { shape: primitiveShape(kind), scale: [width, height, 1] }
  if (kind === 'box') return { shape: primitiveShape(kind), scale: [width, height, depth] }
  if (kind === 'sphere') return { shape: primitiveShape(kind), scale: [2 * radius, 2 * radius, 2 * radius] }
  if (kind !== 'capsule') return { shape: primitiveShape(kind), scale: [2 * radius, height, 2 * radius] }
  // Never shorter than its two ends. Without a radius only its height is left.
  if (!radius) return { shape: primitiveShape(kind), scale: [0, height, 0] }
  return { shape: primitiveShape(kind, Math.max(.5, height / radius / 4)), scale: [4 * radius, 4 * radius, 4 * radius] }
}

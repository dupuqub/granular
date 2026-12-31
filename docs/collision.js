// Collision reads placements: a position, a scale and the box around a shape. It knows nothing about drawing.
// It answers each axis separately, so a caller can see why a pair has no contact.
// Edges that exactly touch count as meeting.
// Rotation is not considered yet: a turned Actor is checked as if it weren't turned.
function spanOf(placement, axis) {
  const { min, max } = placement.shape.box
  const scale = placement.scale[axis]
  return {
    centre: placement.position[axis] + (min[axis] + max[axis]) / 2 * scale,
    size: (max[axis] - min[axis]) * scale
  }
}
function spansMeet(a, b) {
  return Math.abs(a.centre - b.centre) <= (a.size + b.size) / 2
}
// Something with no thickness, such as a plane in z, meets only what reaches exactly there.
function checkPair(a, b) {
  const [x, y, z] = [0, 1, 2].map(axis => spansMeet(spanOf(a, axis), spanOf(b, axis)))
  return { a, b, x, y, z, contact: x && y && z }
}
function checkAllPairs(placements) {
  return placements.flatMap((a, i) => placements.slice(i + 1).map(b => checkPair(a, b)))
}

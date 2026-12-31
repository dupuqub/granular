// Collision reads flat planes: a centre, a size and one z. It knows nothing about drawing.
// It answers each axis separately, so a caller can see why a pair has no contact.
// Edges that exactly touch count as meeting.
function spansMeet(centreA, sizeA, centreB, sizeB) {
  return Math.abs(centreA - centreB) <= (sizeA + sizeB) / 2
}
function checkPair(a, b) {
  const x = spansMeet(a.x, a.width, b.x, b.width)
  const y = spansMeet(a.y, a.height, b.y, b.height)
  const z = a.z === b.z // A plane has no thickness, so only the same z meets.
  return { a, b, x, y, z, contact: x && y && z }
}
function checkAllPairs(planes) {
  return planes.flatMap((a, i) => planes.slice(i + 1).map(b => checkPair(a, b)))
}

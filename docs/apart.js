// Keeps rectangles from covering each other. Each is { id, x, y, width, height }, where x and y are where the author put it.
// Where they end up is only worked out to show them, so one that gets smaller again lets the others go back.

// Sideways only, for blocks: their height is the order they run in, and so is left to right at the same height.
// From left to right, each goes to the right of everything before it that is at its height. The ones that land at the same x
// are a column, drawn as wide as the widest of what they count with, which is settled. Returns places and widths by ID.
function pushAside(items, gap, toGrid) {
  const level = (one, other) => one.y < other.y + other.height && other.y < one.y + one.height
  let left = [...items].sort((a, b) => a.x - b.x || a.y - b.y)
  const done = []
  while (left.length) {
    // The ones with nothing at their height still to be placed before them. The leftmost of these make the next column.
    const ready = left.filter((item, i) => !left.slice(0, i).some(other => level(item, other))).map(item => {
      const least = Math.max(...done.filter(other => level(item, other)).map(other => other.x + other.width + gap))
      return item.x >= least ? item : { ...item, x: toGrid(least) }
    })
    const x = Math.min(...ready.map(item => item.x))
    const column = ready.filter(item => item.x === x)
    const wide = Math.max(0, ...column.map(item => item.settled || 0))
    done.push(...column.map(item => ({ ...item, width: Math.max(item.width, wide) })))
    left = left.filter(item => !column.some(other => other.id === item.id))
  }
  return new Map(done.map(({ id, x, y, width }) => [id, { x, y, width }]))
}

const coversOther = (item, others, gapX, gapY = 0) => others.find(other =>
  item.x < other.x + other.width + gapX && other.x < item.x + item.width + gapX &&
  item.y < other.y + other.height + gapY && other.y < item.y + item.height + gapY)

// To the right or down, whichever is nearer, for boxes: their place means nothing. The ones nearest to the top left stay.
function pushApart(items, gap, room, toGrid) {
  const done = []
  for (const first of [...items].sort((a, b) => a.x + a.y - b.x - b.y)) {
    const item = { ...first }
    let other
    while ((other = coversOther(item, done, gap, gap))) {
      const [right, down] = [toGrid(other.x + other.width + room), toGrid(other.y + other.height + room)]
      if (right - item.x < down - item.y) item.x = right
      else item.y = down
    }
    done.push(item)
  }
  return new Map(done.map(({ id, x, y }) => [id, { x, y }]))
}

// The free place nearest to where an item is, beside, over or under the others, which don't move.
function freePlace(item, others, { gapX, gapY = 0, room, least }) {
  if (!coversOther(item, others, gapX, gapY)) return { x: item.x, y: item.y }
  const across = [item.x, ...others.flatMap(({ x, width }) => [x + width + gapX, x - item.width - gapX])].filter(x => x >= least)
  const down = [item.y, ...others.flatMap(({ y, height }) => [y + height + room, y - item.height - room])].filter(y => y >= least)
  let best = null
  for (const x of across) {
    for (const y of down) {
      const distance = Math.hypot(x - item.x, y - item.y)
      if (!(best?.distance <= distance) && !coversOther({ ...item, x, y }, others, gapX, gapY)) best = { x, y, distance }
    }
  }
  return { x: best.x, y: best.y }
}

// Keeps rectangles from covering each other. Each is { id, x, y, width, height }, where x and y are where the author put it.
// Where they end up is only worked out to show them, so one that gets smaller again lets the others go back.

// Splits items whose left edges are level into columns: one under another, with no more than reach between them.
function stacks(items, reach) {
  const found = []
  let bottom = -Infinity
  for (const item of [...items].sort((a, b) => a.y - b.y)) {
    if (item.y - bottom > reach) found.push([])
    found[found.length - 1].push(item)
    bottom = Math.max(bottom, item.y + item.height)
  }
  return found
}
const widest = items => Math.max(0, ...items.map(item => item.settled || 0))

// Sideways only, for blocks: their height is the order they run in, and so is left to right at the same height.
// From left to right, each goes to the right of everything before it that is at its height. The ones that land at the same x
// and stacked close are a column, drawn as wide as the widest of what they count with, which is settled. Returns places and widths by ID.
function pushAside(items, gap, toGrid, reach) {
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
    for (const stack of stacks(column, reach)) {
      const wide = widest(stack)
      done.push(...stack.map(item => ({ ...item, width: Math.max(item.width, wide) })))
    }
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

// How far to move some items, all together, to the free place nearest to where they are: beside, over or under the others,
// which don't move.
function freeShift(items, others, { gapX, gapY = 0, room, least }) {
  const free = (x, y) => !items.some(item => coversOther({ ...item, x: item.x + x, y: item.y + y }, others, gapX, gapY))
  if (free(0, 0)) return { x: 0, y: 0 }
  const [left, top] = ['x', 'y'].map(axis => Math.min(...items.map(item => item[axis])))
  const across = new Set([0, ...items.flatMap(item => others.flatMap(({ x, width }) => [x + width + gapX - item.x, x - item.width - gapX - item.x]))].filter(x => left + x >= least))
  const down = new Set([0, ...items.flatMap(item => others.flatMap(({ y, height }) => [y + height + room - item.y, y - item.height - room - item.y]))].filter(y => top + y >= least))
  let best = null
  for (const x of across) {
    for (const y of down) {
      const distance = Math.hypot(x, y)
      if (!(best?.distance <= distance) && free(x, y)) best = { x, y, distance }
    }
  }
  return { x: best.x, y: best.y }
}

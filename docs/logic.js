// Game logic as plain data: boxes that hold blocks, and lines between blocks. Knows nothing about drawing or the page.
// A scene's logic is a list of boxes. Nobody changes that list in place: an edit replaces it, so undo can keep the old one.
//
// box    { id, kind, name, x, y, blocks }
// block  { id, kind, x, y, next, and its own values }. next lists the blocks its lines lead to.
// target { actor, value }: a placed Actor's ID and the name of one of its numbers, such as position.x

const boxKinds = {
  always: { name: 'Run always', start: 'Loop' }
}

// Run answers whether the blocks after this one run too.
const blockKinds = {
  held: {
    name: 'While held', start: { key: null },
    run: ({ key }, world) => world.keys.has(key)
  },
  add: {
    name: 'Add', start: { amount: 0, target: null },
    run({ amount, target }, world) {
      if (target) world.change(target, value => value + amount)
      return true
    }
  }
}

// What runs first is what the author sees: from top to bottom, then from left to right. Lines are followed to their end
// before the next block beside them starts. A block that no line leads to is a start.
const byPlace = (a, b) => a.y - b.y || a.x - b.x

function startsOf(box) {
  const led = new Set(box.blocks.flatMap(block => block.next))
  return box.blocks.filter(block => !led.has(block.id)).sort(byPlace)
}
function followersOf(block, box) {
  return box.blocks.filter(other => block.next.includes(other.id)).sort(byPlace)
}

// Every block in the order a step reaches it, when every key is held.
function logicOrder(logic) {
  const order = []
  for (const box of [...logic].sort(byPlace)) {
    const visit = block => {
      order.push(block.id)
      followersOf(block, box).forEach(visit)
    }
    startsOf(box).forEach(visit)
  }
  return order
}

// One step of the game. World has the keys that are held, and changes values. Returns the IDs of the blocks that ran.
function runLogicStep(logic, world) {
  const ran = new Set()
  for (const box of [...logic].sort(byPlace)) {
    const run = block => {
      if (!blockKinds[block.kind].run(block, world)) return
      ran.add(block.id)
      followersOf(block, box).forEach(run)
    }
    startsOf(box).forEach(run)
  }
  return ran
}

// Whether a line may go from one block to another. A circle would never end.
function canConnect(box, from, to) {
  const reaches = block => block.id === from.id || followersOf(block, box).some(reaches)
  return !reaches(to)
}
// Only one line leads to a block, so a new one takes the place of the old one.
function connectBlocks(box, from, to) {
  for (const block of box.blocks) block.next = block.next.filter(id => id !== to.id)
  from?.next.push(to.id)
}

// Places are on a grid, in pixels, unless the author asked for a free one. Every size on screen follows it too.
const logicCell = 12
const onLogicGrid = value => Math.round(value / logicCell) * logicCell

const nextLogicId = logic => Math.max(0, ...logic.flatMap(box => [box.id, ...box.blocks.map(block => block.id)])) + 1

// The numbers of an Actor that logic can reach.
function numbersOf(actor) {
  const values = valuesOf(actor)
  return Object.keys(values).filter(key => typeof values[key] === 'number')
}

// How a target reads, such as Hero.position.x. The ID is added when another Actor in the scene has the same name.
function pathOf({ actor: id, value }, scene) {
  const actor = scene.actors.find(other => other.placedId === id)
  if (!actor) return `?.${value}`
  const name = nameOf(actor)
  const shared = scene.actors.some(other => other !== actor && nameOf(other).toLowerCase() === name.toLowerCase())
  return `${shared ? `${name} ${id}` : name}.${value}`
}
function logicPaths(scene) {
  return scene.actors.flatMap(actor => numbersOf(actor).map(value => {
    const target = { actor: actor.placedId, value }
    return { path: pathOf(target, scene), target }
  }))
}

// Checks what a scene's file says. An Actor that is gone is not an error: its ID is never used again, and the block shows it.
function checkLogic(logic, path, { checkKeys, checkName, checkId }) {
  const fail = text => { throw new Error(`${path} ${text}`) }
  if (!Array.isArray(logic)) fail('needs an array of boxes for logic.')
  const ids = new Set()
  function checkPlace(item, where) {
    if (!item || typeof item !== 'object') fail(`has something in logic that is not a box or a block.`)
    checkId(item.id, `id of ${where}`)
    if (ids.has(item.id)) fail(`has the id ${item.id} twice in logic.`)
    ids.add(item.id)
    if (!Number.isFinite(item.x) || !Number.isFinite(item.y)) fail(`needs x and y for ${where}.`)
  }
  return logic.map(box => {
    checkPlace(box, `a box in the logic of ${path}`)
    checkName(box, `A box in the logic of ${path}`)
    if (!Object.hasOwn(boxKinds, box.kind)) fail(`has a box of kind "${box.kind}", which Granular doesn't know.`)
    checkKeys(box, ['id', 'kind', 'name', 'x', 'y', 'blocks'], `A box in the logic of ${path}`)
    if (!Array.isArray(box.blocks)) fail('needs an array of blocks in each box.')
    for (const block of box.blocks) {
      checkPlace(block, `a block in the logic of ${path}`)
      if (!Object.hasOwn(blockKinds, block.kind)) fail(`has a block of kind "${block.kind}", which Granular doesn't know.`)
      const { start } = blockKinds[block.kind]
      checkKeys(block, ['id', 'kind', 'x', 'y', 'next', ...Object.keys(start)], `A block in the logic of ${path}`)
      if (!Array.isArray(block.next)) fail('needs an array for next in each block.')
      if ('key' in start && block.key !== null && (typeof block.key !== 'string' || !/^\w+$/.test(block.key))) fail('needs the name of a key, such as KeyD, in logic.')
      if ('amount' in start && !Number.isFinite(block.amount)) fail('needs a number for each amount in logic.')
      if ('target' in start && block.target !== null) {
        const { target } = block
        if (!target || typeof target !== 'object') fail('needs an actor and a value for each target in logic.')
        checkKeys(target, ['actor', 'value'], `A target in the logic of ${path}`)
        checkId(target.actor, `actor of a target in the logic of ${path}`)
        const [group, name, more] = String(target.value).split('.')
        const known = !more && (name === undefined ? lightNumbers.includes(group) : Object.hasOwn(valueNames, group) && valueNames[group].includes(name))
        if (!known) fail(`has the target value "${target.value}", which Granular doesn't know.`)
      }
    }
    const led = box.blocks.flatMap(block => block.next)
    if (led.some(id => !box.blocks.some(block => block.id === id))) fail('has a line to a block that is not in the same box.')
    if (new Set(led).size !== led.length) fail('has two lines to the same block.')
    // With one line to each block, whatever no start reaches goes in a circle.
    if (logicOrder([box]).length !== box.blocks.length) fail('has lines that go in a circle.')
    return box
  })
}

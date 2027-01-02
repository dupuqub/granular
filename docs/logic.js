// Game logic as plain data: boxes that hold blocks, and lines between blocks. Knows nothing about drawing or the page.
// The project has the boxes, and each scene has one Step: the list of boxes that it runs, in order. Scenes can share a box.
// Nobody changes either in place: an edit replaces it, so undo can keep the old one.
//
// step   { x, y, boxes }: IDs of boxes
// box    { id, name, x, y, blocks }
// block  { id, kind, x, y, next, and its own values }. next lists the blocks its lines lead to. If has two exits: next is for
//        true, and nextFalse for false.
// amount, value: what a block reads. A number, a boolean, a string, a target, or a calculation with them, which is a list. See math.js.
// target { main, value } or { actor, value }: every Actor made from a main one, or one placed Actor by its ID, and the name of
//        one of its numbers, such as position.x. A block changes it, or asks about it.
// picked { main: Actors }: what an If before a block left of each main Actor. One that isn't in it means all of them.

const usualRate = 60 // Steps per second.
const mostRate = 240
const newStep = () => ({ x: 0, y: 0, boxes: [] })
const boxesOf = scene => scene.step.boxes.map(id => project.logic.find(box => box.id === id))

// How If compares. A boolean needs no comparison: its question is whether it is true.
const tests = {
  is: { name: 'is', run: (a, b) => a === b },
  not: { name: 'is not', run: (a, b) => a !== b },
  less: { name: '<', run: (a, b) => a < b },
  more: { name: '>', run: (a, b) => a > b },
  most: { name: '≤', run: (a, b) => a <= b },
  least: { name: '≥', run: (a, b) => a >= b }
}
const testsFor = type => type === 'number' ? Object.keys(tests) : ['is', 'not']

// Run gets what is picked so far, and returns it for each exit whose blocks run too: { next, nextFalse }. Nothing when the block
// didn't do its work.
const blockKinds = {
  held: {
    name: 'While held', start: { key: null },
    run: ({ key }, world, picked) => world.keys.has(key) && { next: picked }
  },
  add: {
    name: 'Add', start: { amount: 0, target: null },
    run({ amount, target }, world, picked) {
      if (target) world.change(target, picked, (now, actor) => {
        const more = world.read(amount, actor)
        return typeof now === 'number' && typeof more === 'number' ? now + more : now
      })
      return { next: picked }
    }
  },
  set: {
    name: 'Set', start: { target: null, value: 0 },
    run({ target, value }, world, picked) {
      if (target) world.change(target, picked, (now, actor) => world.read(value, actor))
      return { next: picked }
    }
  },
  // Asks every Actor the path means, all before anything after it runs. Each exit goes on with the ones that answered that way.
  if: {
    name: 'If', start: { target: null, test: 'is', value: 0, nextFalse: [] },
    run({ target, test, value }, world, picked) {
      const answers = { true: [], false: [] }
      for (const actor of target ? world.meant(target, picked) : []) {
        const [one, other] = [actor.values[target.value], world.read(value, actor)]
        if (typeof one === typeof other) answers[tests[test].run(one, other)].push(actor)
      }
      const left = actors => actors.length ? target.main ? { ...picked, [target.main]: actors } : picked : null
      const [next, nextFalse] = [left(answers.true), left(answers.false)]
      return (next || nextFalse) && { next, nextFalse }
    }
  }
}

// What runs first is what the author sees: from top to bottom, then from left to right. Lines are followed to their end
// before the next block beside them starts, and everything after true comes before anything after false. A block that no line
// leads to is a start.
const byPlace = (a, b) => a.y - b.y || a.x - b.x

const exitsOf = block => 'nextFalse' in blockKinds[block.kind].start ? ['next', 'nextFalse'] : ['next']
const linesOf = block => exitsOf(block).flatMap(exit => block[exit])

function startsOf(box) {
  const led = new Set(box.blocks.flatMap(linesOf))
  return box.blocks.filter(block => !led.has(block.id)).sort(byPlace)
}
function followersOf(block, box, exits = exitsOf(block)) {
  return exits.flatMap(exit => box.blocks.filter(other => block[exit].includes(other.id)).sort(byPlace))
}

// A box's blocks in the order it reaches them, when every key is held.
function logicOrder(box) {
  const order = []
  const visit = block => {
    order.push(block.id)
    followersOf(block, box).forEach(visit)
  }
  startsOf(box).forEach(visit)
  return order
}

// One step of the game. World has the keys that are held, changes values, and is told in at which block runs. Returns the blocks that ran, by ID,
// with the exits they went on through.
function runLogicStep(boxes, world) {
  const ran = new Map()
  for (const box of boxes) {
    const run = (block, picked) => {
      world.at = block.id
      const left = blockKinds[block.kind].run(block, world, picked)
      if (!left) return
      const exits = exitsOf(block).filter(exit => left[exit])
      ran.set(block.id, exits)
      for (const exit of exits) for (const next of followersOf(block, box, [exit])) run(next, left[exit])
    }
    for (const block of startsOf(box)) run(block, {})
  }
  return ran
}

// Whether a line may go from one block to another. A circle would never end.
function canConnect(box, from, to) {
  const reaches = block => block.id === from.id || followersOf(block, box).some(reaches)
  return !reaches(to)
}
// Only one line leads to a block, so a new one takes the place of the old one.
function connectBlocks(box, from, to, exit = 'next') {
  for (const block of box.blocks) for (const exit of exitsOf(block)) block[exit] = block[exit].filter(id => id !== to.id)
  from?.[exit].push(to.id)
}

// Places are on a grid, in pixels, unless the author asked for a free one. Every size on screen follows it too.
const logicCell = 12
const onLogicGrid = value => Math.round(value / logicCell) * logicCell

// Takes a box out of the project, and out of every Step that has it.
function deleteBox(id) {
  project.logic = project.logic.filter(box => box.id !== id)
  for (const scene of projectItems) {
    if (scene.step?.boxes.includes(id)) scene.step = { ...scene.step, boxes: scene.step.boxes.filter(other => other !== id) }
  }
}
function unusedBoxName(start) {
  const names = project.logic.map(box => box.name)
  let name = start
  for (let number = 2; names.includes(name); number++) name = `${start} ${number}`
  return name
}
const nextLogicId = logic => Math.max(0, ...logic.flatMap(box => [box.id, ...box.blocks.map(block => block.id)])) + 1

const isPath = value => !!value && typeof value === 'object' && !isMath(value)

// The values of an Actor that logic can reach, all of them or those of one type.
function reachable(actor, type) {
  const values = valuesOf(actor)
  return Object.keys(values).filter(key => key !== 'color' && (!type || typeof values[key] === type))
}

// Whether a name in a path means this Actor: the main one it was made from.
const isOf = (actor, id) => actor.main === id
// The Actors a path means, among some.
function meantBy({ main, actor: placedId }, actors) {
  return actors.filter(actor => main ? isOf(actor, main) : actor.placedId === placedId)
}
// Why a path can't be read for a block that changes me.
function whyUnread(path, me, actors) {
  const count = meantBy(path, actors).length
  return count > 1 && !(path.main && me && isOf(me, path.main)) ? `${pathOf(path)} means ${count} Actors.` : `There is no ${pathOf(path)} here.`
}
// Whose value a block reads while it changes an Actor. A path to the same kind of thing means that Actor's own.
// Any other has to mean exactly one, because nothing says which of several it would be.
function readFrom(path, me, actors) {
  if (path.main && me && isOf(me, path.main)) return me
  const meant = meantBy(path, actors)
  return meant.length === 1 ? meant[0] : null
}
const mainIdOf = path => path && (path.main || everyPlaced().find(actor => actor.placedId === path.actor)?.main)
function typeOfPath(path) {
  const main = projectItems.find(item => item.id && item.id === mainIdOf(path))
  const value = main && valuesOf(everyPlaced().find(actor => isOf(actor, main.id)) || main)[path.value]
  return value === undefined ? null : typeof value
}

// The same boxes with another name for one of a main Actor's values.
function renameInLogic(boxes, mainId, from, to) {
  const next = structuredClone(boxes)
  for (const block of next.flatMap(box => box.blocks)) {
    for (const path of [block.target, block.amount, block.value].flatMap(pathsIn)) {
      if (path.value === from && mainIdOf(path) === mainId) path.value = to
    }
  }
  return next
}

// Another main Actor with the same name makes it say which one.
function thingName(main) {
  const shared = projectItems.some(other => other.id && other !== main && other.name.toLowerCase() === main.name.toLowerCase())
  return shared ? `${main.name} (${main.id})` : main.name
}

const everyPlaced = () => projectItems.flatMap(item => item.actors || [])

// How a target reads. Hero.position.x is every Hero in the scene, and Hero 3.position.x only that one.
function pathOf({ main: id, actor: placedId, value }) {
  if (id) {
    const main = projectItems.find(item => item.id === id)
    return `${main ? thingName(main) : '?'}.${value}`
  }
  const actor = everyPlaced().find(other => other.placedId === placedId)
  return `${actor ? fullName(actor) : '?'}.${value}`
}
function logicPaths(scene) {
  const all = scene.actors.flatMap(actor => reachable(actor).flatMap(value => [{ main: actor.main, value }, { actor: actor.placedId, value }]))
  return all.map(target => ({ path: pathOf(target), target }))
}

// A path is chosen one part at a time: the thing, all of them or one of them when there are several, a group of numbers such as
// position, and one of them. A number of its own, such as strength, is a group without parts.
// Type leaves only the values of that type. Reader is given when a block reads the path: the main Actor whose values it changes.
// A path to that one can mean each Actor's own value, and any other has to name one Actor.
// Takes the wanted parts and follows them as far as they lead. Returns what each part can be and what it is. Only the last one
// can be nothing: what is still to choose. A whole path has a target.
const everyOne = 'All'
const ownOne = 'Own'
function pathSteps(scene, wanted, { type, reader } = {}) {
  const steps = []
  function step(kind, options) {
    const chosen = options.find(option => option.toLowerCase() === wanted[kind]?.toLowerCase()) || null
    steps.push({ kind, options, chosen })
    return chosen
  }
  const mains = [...new Set(scene.actors.map(mainOf))].filter(main => reachable(scene.actors.find(actor => isOf(actor, main.id)), type).length)
  const name = step('name', mains.map(thingName))
  const main = mains.find(main => thingName(main) === name)
  if (!main) return { steps }
  const placed = scene.actors.filter(actor => isOf(actor, main.id))
  const ids = placed.map(actor => String(actor.placedId))
  const every = reader === undefined ? [everyOne] : reader === main.id ? [ownOne] : []
  const id = ids.length > 1 || ids.includes(wanted.id) ? step('id', [...every, ...ids]) : everyOne
  if (!id) return { steps }
  const actor = placed[ids.indexOf(id)]

  const groups = new Map()
  for (const value of reachable(placed[0], type)) {
    const [group, part] = value.split('.')
    groups.set(group, [...groups.get(group) || [], ...part ? [part] : []])
  }
  const usual = Object.keys(valueNames)
  const place = group => usual.includes(group) ? usual.indexOf(group) : usual.length
  const group = step('group', [...groups.keys()].sort((a, b) => place(a) - place(b)))
  if (!group) return { steps, actor }
  const parts = groups.get(group)
  const part = parts.length ? step('part', parts) : ''
  if (part === null) return { steps, actor }
  const value = part ? `${group}.${part}` : group
  return { steps, actor, target: actor ? { actor: actor.placedId, value } : { main: main.id, value } }
}
function partsOf({ main: id, actor: placedId, value }, reader) {
  const actor = everyPlaced().find(other => other.placedId === placedId)
  const main = actor ? mainOf(actor) : projectItems.find(item => item.id && item.id === id)
  const [group, part] = value.split('.')
  return { name: main ? thingName(main) : '?', id: actor ? String(placedId) : reader && reader === id ? ownOne : everyOne, group, part }
}

// Until format 5 each scene had boxes of its own, which ran from top to bottom. Gives them to the project, with new IDs.
function moveLogic(boxes, old, actors, format) {
  const start = nextLogicId(boxes) - 1
  for (const box of old) {
    delete box.kind
    for (const item of [box, ...box.blocks]) {
      item.id += start
      if (format === 2) Object.assign(item, { x: onLogicGrid(item.x), y: onLogicGrid(item.y) })
    }
    box.x += 20 * logicCell // Beside the Step.
    for (const block of box.blocks) {
      block.next = block.next.map(id => id + start)
      // Until format 4 a path without an ID meant the only one there was, and now it means all of them.
      const actor = format < 4 && actors.find(actor => actor.placedId === block.target?.actor)
      if (actor && !actor.name && actors.filter(other => other.main === actor.main).length === 1) block.target = { main: actor.main, value: block.target.value }
    }
  }
  boxes.push(...old)
  return { ...newStep(), boxes: old.sort(byPlace).map(box => box.id) }
}
function checkStep(step, path, boxes, { checkKeys }) {
  const fail = text => { throw new Error(`${path} ${text}`) }
  if (!step || !Number.isFinite(step.x) || !Number.isFinite(step.y) || !Array.isArray(step.boxes)) fail('needs a step with x, y and a list of boxes.')
  checkKeys(step, ['x', 'y', 'boxes'], `The step in ${path}`)
  if (step.boxes.some(id => !boxes.some(box => box.id === id))) fail('has a box in its step that is not in logic.json.')
  if (new Set(step.boxes).size !== step.boxes.length) fail('has the same box twice in its step.')
  return step
}

// Checks what logic.json says. An Actor that is gone is not an error: its ID is never used again, and the block shows it.
function checkLogic(logic, path, { checkKeys, checkName, checkId }) {
  const fail = text => { throw new Error(`${path} ${text}`) }
  if (!Array.isArray(logic)) fail('needs an array of boxes.')
  const ids = new Set()
  function checkPlace(item, where) {
    if (!item || typeof item !== 'object') fail(`has something that is not a box or a block.`)
    checkId(item.id, `id of ${where}`)
    if (ids.has(item.id)) fail(`has the id ${item.id} twice.`)
    ids.add(item.id)
    if (!Number.isFinite(item.x) || !Number.isFinite(item.y)) fail(`needs x and y for ${where}.`)
  }
  return logic.map(box => {
    checkPlace(box, `a box in ${path}`)
    checkName(box, `A box in ${path}`)
    checkKeys(box, ['id', 'name', 'x', 'y', 'blocks'], `A box in ${path}`)
    if (!Array.isArray(box.blocks)) fail('needs an array of blocks in each box.')
    for (const block of box.blocks) {
      checkPlace(block, `a block in ${path}`)
      if (!Object.hasOwn(blockKinds, block.kind)) fail(`has a block of kind "${block.kind}", which Granular doesn't know.`)
      const { start } = blockKinds[block.kind]
      checkKeys(block, ['id', 'kind', 'x', 'y', 'next', ...Object.keys(start)], `A block in ${path}`)
      if (exitsOf(block).some(exit => !Array.isArray(block[exit]))) fail('needs an array for next in each block, and for nextFalse in each If.')
      if ('test' in start && !Object.hasOwn(tests, block.test)) fail(`has the test "${block.test}", which Granular doesn't know.`)
      if ('key' in start && block.key !== null && (typeof block.key !== 'string' || !/^\w+$/.test(block.key))) fail('needs the name of a key, such as KeyD.')
      for (const key of ['amount', 'value']) {
        const old = key in start && isPath(block[key]) && block[key].times // Until v0.0.96 a path had a number to multiply it.
        if (old === undefined || old === false) continue
        if (!Number.isFinite(old)) fail('needs a number for times.')
        const { times, ...path } = block[key]
        block[key] = times === 1 ? path : [path, '*', ...times < 0 ? ['-'] : [], Math.abs(times)]
      }
      for (const math of [block.amount, block.value].filter(isMath)) {
        if (math.some(part => !Number.isFinite(part) && !isPath(part) && !(part && mathSigns.includes(part)))) fail('has something in a calculation that Granular doesn\'t know.')
        mathTree(math)
      }
      if ('amount' in start && !isPath(block.amount) && !isMath(block.amount) && !Number.isFinite(block.amount)) fail('needs a number, a path or a calculation for each amount.')
      if ('value' in start && !isPath(block.value) && !isMath(block.value) && (!Object.hasOwn(freshValues, typeof block.value) || block.value !== block.value)) fail('needs something for each value.')
      for (const target of [block.target, block.amount, block.value].flatMap(pathsIn)) {
        checkKeys(target, ['main', 'actor', 'value'], `A target in ${path}`)
        if (Object.hasOwn(target, 'main') === Object.hasOwn(target, 'actor')) fail('needs either main or actor in each target.')
        if (Object.hasOwn(target, 'actor')) checkId(target.actor, `actor of a target in ${path}`)
        else if (!target.main || typeof target.main !== 'string') fail('needs the name of a main Actor\'s file in main.')
        const [group, name, more] = String(target.value).split('.')
        const known = !more && (name === undefined ? signValues.includes(group) || canBeVariable(group) : Object.hasOwn(valueNames, group) && valueNames[group].includes(name))
        if (!known) fail(`has the target value "${target.value}", which Granular doesn't know.`)
      }
    }
    const led = box.blocks.flatMap(linesOf)
    if (led.some(id => !box.blocks.some(block => block.id === id))) fail('has a line to a block that is not in the same box.')
    if (new Set(led).size !== led.length) fail('has two lines to the same block.')
    // With one line to each block, whatever no start reaches goes in a circle.
    if (logicOrder(box).length !== box.blocks.length) fail('has lines that go in a circle.')
    return box
  })
}

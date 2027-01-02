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
// picked { main: Actors }: what a Pick or If before a block left of each main Actor. One that isn't in it means all of them.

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
function keyCondition(name, state) {
  return { name, start: { key: null },
    run: ({ key }, world, picked) => world[state].has(key) && { next: picked }
  }
}
const blockKinds = {
  and: { name: 'AND', start: {}, gate: values => values.every(Boolean) },
  or: { name: 'OR', start: {}, gate: values => values.some(Boolean) },
  not: { name: 'NOT', start: {}, gate: values => !values[0] },
  pressed: keyCondition('Pressed', 'pressed'),
  held: keyCondition('While held', 'keys'),
  released: keyCondition('Released', 'released'),
  pick: {
    name: 'Pick', start: { subject: null, center: null, amount: 3 },
    run({ subject, center, amount }, world, picked) {
      const origin = world.placed(center)
      if (!subject || !origin) return
      const radius = world.read(amount, origin)
      if (!Number.isFinite(radius) || radius < 0) return
      const near = world.group(subject, picked).filter(actor => {
        const delta = axis => actor.values[axis] - origin.values[axis]
        return Math.hypot(delta('position.x'), delta('position.y'), delta('position.z')) <= radius
      })
      return { next: near.length ? { ...picked, [subject]: near } : null }
    }
  },
  destroy: {
    name: 'Destroy', start: { subject: null },
    run({ subject }, world, picked) {
      // A disconnected action must never fall back to the whole scene.
      if (!subject || !Object.hasOwn(picked, subject)) return
      const victims = world.group(subject, picked)
      if (!victims.length) return
      world.destroy(victims)
      return { next: { ...picked, [subject]: [] } }
    }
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

const manyInputs = block => block.kind === 'and' || block.kind === 'or'
function inputsOf(box, target) {
  return box.blocks.filter(block => linesOf(block).includes(target.id)).sort(byPlace)
    .flatMap(block => exitsOf(block).filter(exit => block[exit].includes(target.id))
      .map(exit => ({ from: block.id, exit })))
}

// Visit a join at its last incoming line. Earlier answers stay as they were
// when their sources ran. The editor numbers this same traversal.
function logicOrder(box) {
  const remaining = new Map()
  for (const id of box.blocks.flatMap(linesOf)) remaining.set(id, (remaining.get(id) || 0) + 1)
  const order = []
  function visit(block) {
    const count = remaining.get(block.id)
    if (count && count > 1) {
      remaining.set(block.id, count - 1)
      return
    }
    order.push(block.id)
    followersOf(block, box).forEach(visit)
  }
  startsOf(box).forEach(visit)
  return order
}

// null is false. An absent answer means the question wasn't reached.
// For each main Actor combine the selections a question actually tested.
// A key applies to everyone. NOT uses the complement within the original scope.
function combineGate(gate, inputs) {
  if (!inputs.length) return
  const active = inputs.filter(Boolean)
  if (!active.length) return
  // Missing answers are unknown. Only a result independent of them is safe.
  if (active.length !== inputs.length) {
    const known = active.map(input => !!input.yes)
    if (gate([...known, false]) !== gate([...known, true])) return
  }
  const mains = new Set(active.flatMap(input => Object.keys(input.scope)))
  const scope = {}, picked = {}
  if (!mains.size) return { scope, yes: gate(inputs.map(input => !!input?.yes)) ? {} : null }
  for (const main of mains) {
    const all = [...new Set(active.flatMap(input => input.scope[main] || []))]
    scope[main] = all
    picked[main] = all.filter(actor => gate(inputs.map(input =>
      !!input?.yes && (!input.yes[main] || input.yes[main].includes(actor)))))
  }
  const pass = Object.values(picked).every(group => group.length)
  return { scope, yes: pass ? picked : null }
}

function runLogicStep(boxes, world) {
  const ran = new Map()
  for (const box of boxes) {
    const answers = new Map()
    const incoming = new Map(box.blocks.map(block => [block.id, []]))
    for (const block of box.blocks) for (const exit of exitsOf(block)) {
      for (const to of block[exit]) incoming.get(to).push({ from: block.id, exit })
    }
    const byId = new Map(box.blocks.map(block => [block.id, block]))
    for (const id of logicOrder(box)) {
      const block = byId.get(id)
      const kind = blockKinds[block.kind]
      const inputs = incoming.get(id).map(({ from, exit }) => answers.get(from)?.[exit])
      world.at = id
      if (kind.gate) {
        const answer = combineGate(kind.gate, inputs)
        if (answer) answers.set(id, { next: answer })
        if (answer?.yes) ran.set(id, ['next'])
        continue
      }
      const picked = inputs.length ? inputs[0]?.yes : {}
      if (!picked) continue
      const left = kind.run(block, world, picked)
      if (!left && !block.key) continue
      const scope = { ...picked }
      if (block.kind === 'if' && block.target.main) {
        scope[block.target.main] = world.meant(block.target, picked)
      }
      if (block.kind === 'pick') scope[block.subject] = world.group(block.subject, picked)
      const outputs = {}
      for (const exit of exitsOf(block)) outputs[exit] = { scope, yes: left?.[exit] || null }
      answers.set(id, outputs)
      if (left) ran.set(id, exitsOf(block).filter(exit => left[exit]))
    }
  }
  return ran
}

function canConnect(box, from, to) {
  const seen = new Set()
  function reaches(block) {
    if (seen.has(block.id)) return false
    seen.add(block.id)
    return block.id === from.id || followersOf(block, box).some(reaches)
  }
  return !reaches(to)
}

function unlink(box, to, source) {
  for (const block of box.blocks) for (const exit of exitsOf(block)) {
    if (!source || (block.id === source.from && exit === source.exit))
      block[exit] = block[exit].filter(id => id !== to)
  }
}

function connectBlocks(box, from, to, exit = 'next') {
  if (!from || !manyInputs(to)) unlink(box, to.id)
  if (from && !from[exit].includes(to.id)) from[exit].push(to.id)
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
// The Actors a path means, among some. An instance variable answers only to its Actor's ID.
function meantBy({ main, actor: placedId, value }, actors) {
  return actors.filter(actor => main ? isOf(actor, main) && !isOwn(actor, value) : actor.placedId === placedId)
}
// Why a path can't be read for a block that changes me.
function whyUnread(path, me, actors) {
  const count = meantBy(path, actors).length
  return count > 1 && !(path.main && me && isOf(me, path.main)) ? `${pathOf(path)} means ${count} Actors.` : `There is no ${pathOf(path)} here.`
}
// Whose value a block reads while it changes an Actor. A path to the same kind of thing means that Actor's own.
// Any other has to mean exactly one, because nothing says which of several it would be.
function readFrom(path, me, actors) {
  if (path.main && me && isOf(me, path.main) && !isOwn(me, path.value)) return me
  const meant = meantBy(path, actors)
  return meant.length === 1 ? meant[0] : null
}
const mainIdOf = path => path && (path.main || everyPlaced().find(actor => actor.placedId === path.actor)?.main)
function typeOfPath(path) {
  const main = projectItems.find(item => item.id && item.id === mainIdOf(path))
  const value = main && valuesOf(meantBy(path, everyPlaced())[0] || main)[path.value]
  return value === undefined ? null : typeof value
}

// The same boxes with another name for a variable of a main Actor, or of one placed Actor.
function renameInLogic(boxes, owner, from, to) {
  const next = structuredClone(boxes)
  for (const block of next.flatMap(box => box.blocks)) {
    for (const path of [block.target, block.amount, block.value].flatMap(pathsIn)) {
      if (path.value === from && (owner.id ? mainIdOf(path) === owner.id : path.actor === owner.placedId)) path.value = to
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
  const all = scene.actors.flatMap(actor => reachable(actor).flatMap(value => [...isOwn(actor, value) ? [] : [{ main: actor.main, value }], { actor: actor.placedId, value }]))
  return all.map(target => ({ path: pathOf(target), target }))
}

// A path is chosen one part at a time: the thing, all of them or one of them when there are several, a group of numbers such as
// position, and one of them. A number of its own, such as strength, is a group without parts.
// Type leaves only the values of that type. Reader is given when a block reads the path: the main Actor whose values it changes.
// A path to that one can mean each Actor's own value, and any other has to name one Actor.
// Takes the wanted parts and follows them as far as they lead. Returns what each part can be and what it is. Only the last one
// can be nothing: what is still to choose. A whole path has a target.
// An instance variable is there after choosing its Actor's ID, and never after All. So one Actor alone is asked for too, when it has any.
const everyOne = 'All'
const ownOne = 'Own'
function pathSteps(scene, wanted, { type, reader } = {}) {
  const steps = []
  function step(kind, options) {
    const chosen = options.find(option => option.toLowerCase() === wanted[kind]?.toLowerCase()) || null
    steps.push({ kind, options, chosen })
    return chosen
  }
  const mains = [...new Set(scene.actors.map(mainOf))].filter(main => scene.actors.some(actor => isOf(actor, main.id) && reachable(actor, type).length))
  const name = step('name', mains.map(thingName))
  const main = mains.find(main => thingName(main) === name)
  if (!main) return { steps }
  const all = scene.actors.filter(actor => isOf(actor, main.id))
  const placed = all.filter(actor => reachable(actor, type).length)
  const shared = reachable(all[0], type).filter(value => !isOwn(all[0], value))
  const ids = placed.map(actor => String(actor.placedId))
  const every = !shared.length ? [] : reader === main.id ? [ownOne] : reader === undefined || all.length === 1 ? [everyOne] : []
  const asks = ids.length > 1 || ids.includes(wanted.id) || placed.some(actor => reachable(actor, type).some(value => isOwn(actor, value)))
  const id = asks ? step('id', [...every, ...ids]) : everyOne
  if (!id) return { steps }
  const actor = placed[ids.indexOf(id)]

  const groups = new Map()
  for (const value of actor ? reachable(actor, type) : shared) {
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
      if ('subject' in start && block.subject !== null && (!block.subject || typeof block.subject !== 'string')) fail('needs an Actor type.')
      if ('center' in start && block.center !== null) checkId(block.center, 'Pick center')
      if ('test' in start && !Object.hasOwn(tests, block.test)) fail(`has the test "${block.test}", which Granular doesn't know.`)
      if ('key' in start && block.key !== null && (typeof block.key !== 'string' || !/^\w+$/.test(block.key))) fail('needs the name of a key, such as KeyD.')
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
    if (box.blocks.some(block => exitsOf(block).some(exit => new Set(block[exit]).size !== block[exit].length))) fail('has a repeated line.')
    if (box.blocks.some(block => !manyInputs(block) && inputsOf(box, block).length > 1)) fail('has two lines to the same block.')
    // A cycle never receives its last incoming line.
    if (logicOrder(box).length !== box.blocks.length) fail('has lines that go in a circle.')
    return box
  })
}

// Run with: node tests/same-game.js
// The same start and the same keys on the same steps have to give the same game. This plays recorded keys twice, goes back and
// plays them again, and compares every value of every step. The clock and Math.random fail while a step runs.
const { readFileSync } = require('node:fs')
const { createHash } = require('node:crypto')
const vm = require('node:vm')
const path = require('node:path')

const files = ['references.js', 'math.js', 'logic.js', 'play.js']
const code = files.map(file => readFileSync(path.join(__dirname, '../docs', file), 'utf8')).join('\n')

// What a game with every kind of block needs, and no page.
const setting = `
  const isVariable = key => !key.includes('.')
  const canBeNegative = key => !key.startsWith('size.')
  const find = () => null
  const path = (name, value) => name.id ? { actor: name.id, value } : { main: name, value }
  const block = (id, kind, more) => ({ id, kind, x: 0, y: id * 36, next: [], ...structuredClone(blockKinds[kind].start), ...more })
  const shape = { parts: [] }
  const project = { stepsPerSecond: 60, logic: [
    { id: 1, name: 'Keys', x: 0, y: 0, blocks: [
      block(2, 'set', { target: path('hero', 'going'), value: 0 }),
      block(3, 'held', { key: 'KeyD', next: [4] }),
      block(4, 'add', { target: path('hero', 'going'), amount: 1 }),
      block(5, 'held', { key: 'KeyA', next: [6] }),
      block(6, 'add', { target: path('hero', 'going'), amount: -1 })
    ] },
    { id: 10, name: 'Moves', x: 0, y: 0, blocks: [
      block(11, 'add', { target: path('hero', 'position.x'), amount: [path('hero', 'going'), '*', .07] }),
      block(12, 'if', { target: path('hero', 'position.x'), test: 'more', value: [path('floor', 'size.width'), '/', 2], next: [13], nextFalse: [14] }),
      block(13, 'set', { target: path('hero', 'position.x'), value: ['-', path('floor', 'size.width'), '/', 2] }),
      block(14, 'add', { target: path('goblin', 'position.z'), amount: ['(', path('hero', 'position.x'), '-', path('goblin', 'position.x'), ')', '/', 37] }),
      block(15, 'if', { target: path('goblin', 'position.z'), test: 'less', value: 0, next: [16] }),
      block(16, 'set', { target: path('goblin', 'brave'), value: true }),
      block(17, 'add', { target: path('hero', 'position.y'), amount: [1, '/', path('hero', 'going')] }),
      block(18, 'add', { target: path({ id: 4 }, 'steps'), amount: 1 }),
      block(19, 'add', { target: path('goblin', 'steps'), amount: 100 })
    ] }
  ] }
  const main = (id, values) => ({ id, name: id, shape, values: { 'position.x': 0, 'position.y': 0, 'position.z': 0, ...values } })
  const scene = { step: { boxes: [1, 10] }, actors: [
    { placedId: 1, main: 'floor', values: {} }, { placedId: 2, main: 'hero', values: {} },
    ...[3, 4, 5].map(placedId => ({ placedId, main: 'goblin', values: { 'position.x': placedId / 3, ...placedId === 4 && { steps: 0 } } }))
  ] }
  const projectItems = [main('floor', { 'size.width': 8.3 }), main('hero', { going: 0 }), main('goblin', { brave: false }), scene]
`
const play = `
  startGame(scene, () => {})
  playing.pause(true)
  const seen = () => JSON.stringify([playing.step, playing.actors.map(({ values }) => values), [...playing.ran], [...playing.wrong]])
  function goOn(keys) {
    heldKeys.clear()
    for (const key of keys) heldKeys.add(key)
    inStep = true
    playing.next()
    inStep = false
    return seen()
  }
  const all = recorded.map(goOn)
  heldKeys.clear()
  const end = playing.lastStep
  for (const step of [end - 53, 0, end - 411, end + 10]) {
    playing.seek(step)
    const expected = Math.min(end, Math.max(end - 600, step))
    if (seen() !== all[expected - 1] || playing.lastStep !== end) throw Error('seek mismatch at ' + step)
  }
  // All the way back, and then the same again with no key held.
  const before = [all.at(-1)]
  while (playing.canGoBack) {
    playing.back()
    before.push(seen())
  }
  const again = []
  while (playing.repeats) {
    playing.next()
    again.push(seen())
  }
  // Only Goblin 4 has steps, so a path to every Goblin doesn't reach them.
  const own = playing.actors.map(({ values }) => values.steps)
  ;({ all, before, again, own, count: recorded.length })
`

// Keys that are always the same too: each is held for a while, from a small sequence with a fixed start.
let seed = 42
const chance = most => (seed = seed * 48271 % 2147483647) % most
const recorded = []
while (recorded.length < 900) {
  const keys = ['KeyA', 'KeyD'].filter(() => chance(3) < 2)
  recorded.push(...Array.from({ length: 1 + chance(40) }, () => keys))
}

function run() {
  const sandbox = { recorded, inStep: false, structuredClone, window: { addEventListener() {} }, requestAnimationFrame() {} }
  const never = (name, work) => () => {
    if (sandbox.inStep) throw new Error(`A step used ${name}.`)
    return work()
  }
  sandbox.performance = { now: never('performance.now', () => performance.now()) }
  vm.createContext(sandbox)
  sandbox.noTime = never('Date.now', Date.now)
  sandbox.noChance = never('Math.random', Math.random)
  vm.runInContext('Date.now = noTime; Math.random = noChance', sandbox)
  return vm.runInContext(`${code}\n${setting}\n{ ${play} }`, sandbox)
}

function same(what, one, other) {
  const at = one.findIndex((value, i) => value !== other[i])
  if (one.length === other.length && at < 0) return console.log(`ok    ${what}, ${one.length} steps`)
  console.log(`FAIL  ${what}: ${one.length} and ${other.length} steps, first different at ${at}\n${one[at]}\n${other[at]}`)
  process.exitCode = 1
}

const [one, two] = [run(), run()]
const kept = one.before.length - 1
same('the same keys give the same game', one.all, two.all)
same('going back shows each step as it was', one.before.slice(0, -1), one.all.slice(-kept).reverse())
same('going on again gives the same', one.again, one.all.slice(-kept))
if (String(one.own) !== String([,,, one.count, undefined])) same('an instance variable answers only to its ID', [String(one.own)], [one.count])
else console.log('ok    an instance variable answers only to its ID')
console.log(`      ${createHash('sha256').update(one.all.join()).digest('hex').slice(0, 16)}`)

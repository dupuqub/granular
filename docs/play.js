// Runs a scene's logic in steps. A game never changes the project: it has Actors of its own, and Stop throws them away.
// The project says how many steps there are in a second. When the computer is late the game slows down, and never skips.
// A picture shows one step, or as many as it takes when the project asks for more than 60.
// Paused, it stays on a finished step, and goes on or back one step at a time.
//
// The same start, blocks and keys on the same steps give the same game. So nothing in a step may read the clock, the pictures
// per second, Math.random, or whether a file has arrived. Anything of that kind has to be kept with the step, as the keys are.
// Chance, when there is any, comes from a seed, which is one of the game's values. tests/same-game.js checks this.
let playing = null // { scene, actors, step, ran, wrong, paused, canGoBack, lastStep, repeats, and the work of pause, next and back }
const longestPast = 10 // Seconds.

// Keys by where they are on the keyboard, such as KeyD. One that was pressed and let go between two steps still counts for one.
const heldKeys = new Set()
const tappedKeys = new Set()
const releasedKeys = new Set()

function clearTransitions() {
  tappedKeys.clear()
  releasedKeys.clear()
}

function startGame(scene, shown) {
  // Each one holds every value it needs, so nothing in a game looks in the project.
  let actors = scene.actors.map(actor => {
    const { file, shape } = mainOf(actor)
    return { placedId: actor.placedId, main: actor.main, file, shape, values: valuesOf(actor), own: ownVariables(actor) }
  })
  let last = new Map() // What ran in the last step.
  const touched = new Set() // The Actors that it changed.
  let lastWrong = new Map() // The blocks that couldn't do their work in it, and why.
  const game = playing = { scene, actors, step: 0, ran: last, wrong: lastWrong, paused: false, pause, next, back, seek, get firstStep() { return steps[0].step } }
  heldKeys.clear()
  clearTransitions()

  function read(value, me) {
    const wrong = text => { lastWrong.set(world.at, text) }
    function readPath(path) {
      const found = readFrom(path, me, actors)?.values[path.value]
      if (found === undefined) wrong(whyUnread(path, me, actors))
      return found
    }
    return isMath(value) ? workOut(value, readPath, wrong) : isPath(value) ? readPath(value) : value
  }
  // The Actors a path means among those picked, if they have that value.
  function meant(path, picked) {
    return meantBy(path, path.main && Object.hasOwn(picked, path.main) ? group(path.main, picked) : actors).filter(({ values }) => Object.hasOwn(values, path.value))
  }
  // Every Actor a target means changes from its own value. All of them are worked out first, so none reads what another just became.
  function change(target, picked, work) {
    const key = target.value
    const changes = meant(target, picked).map(actor => {
      const now = actor.values[key]
      const result = work(now, actor)
      if (typeof result !== 'number') return [actor, result]
      // Adding .05 twenty times should give 1, and not .99999999.
      const tidied = Number(result.toPrecision(14))
      return [actor, !Number.isFinite(tidied) ? now : canBeNegative(key) ? tidied : Math.max(0, tidied)]
    })
    for (const [actor, result] of changes) {
      if (typeof result !== typeof actor.values[key]) continue
      if (!touched.has(actor)) actor.values = { ...actor.values } // The step before keeps its own.
      touched.add(actor)
      actor.values[key] = result
    }
  }

  const placed = id => actors.find(actor => actor.placedId === id)
  function group(main, picked) {
    const subset = Object.hasOwn(picked, main) ? new Set(picked[main]) : null
    return actors.filter(actor => actor.main === main && (!subset || subset.has(actor)))
  }
  function destroy(victims) {
    const removed = new Set(victims)
    game.actors = actors = actors.filter(actor => !removed.has(actor))
  }
  const world = { keys: null, change, read, meant, placed, group, destroy }
  // Every step is kept with the keys it had, for ten seconds. Values that didn't change are shared, so this stays small.
  const keep = keys => ({ step: game.step, keys, actors, values: actors.map(actor => actor.values), ran: last, wrong: lastWrong })
  const steps = [keep()]
  let at = 0 // The one that shows. Those after it are still there to repeat.
  function takeStep(keys) {
    world.keys = new Set(keys.held)
    world.pressed = new Set(keys.pressed)
    world.released = new Set(keys.released)
    touched.clear()
    lastWrong = new Map()
    last = runLogicStep(boxesOf(scene), world)
    game.step += 1
    steps[++at] = keep(keys)
    if (steps.length > longestPast * project.stepsPerSecond + 1) {
      steps.shift()
      at -= 1
    }
  }
  // Record both edges even when a whole tap falls between two steps.
  function keysNow() {
    return {
      held: [...new Set([...heldKeys, ...tappedKeys])].sort(),
      pressed: [...tappedKeys].sort(),
      released: [...releasedKeys].sort()
    }
  }
  function repeats() {
    if (at >= steps.length - 1) return false
    if (!heldKeys.size && !tappedKeys.size && !releasedKeys.size) return true
    return JSON.stringify(keysNow()) === JSON.stringify(steps[at + 1].keys)
  }
  function takeNewStep() {
    steps.length = at + 1
    const keys = keysNow()
    clearTransitions()
    takeStep(keys)
  }
  const tell = () => Object.assign(game, { ran: last, wrong: lastWrong, canGoBack: at > 0, lastStep: steps.at(-1).step, repeats: repeats() })
  function show() {
    tell()
    shown()
  }
  // Going on after going back is a new game from there, and what came after is gone.
  function pause(paused) {
    game.paused = paused
    if (!paused) steps.length = at + 1
    show()
  }
  // Exactly one step, the same as it was or with the keys that are held now. In a game that runs, it stops on the step it is at.
  function next() {
    if (!game.paused) return pause(true)
    if (repeats()) {
      clearTransitions()
      takeStep(steps[at + 1].keys)
    } else takeNewStep()
    show()
  }
  function back() {
    if (!game.paused) return pause(true)
    if (at) seek(game.step - 1)
  }
  // Seek reads a snapshot directly, leaving both sides of the cursor intact.
  function seek(number) {
    if (!Number.isFinite(number)) return
    game.paused = true
    at = Math.max(0, Math.min(steps.length - 1, Math.round(number) - game.firstStep))
    const { step, values, ran, wrong } = steps[at]
    game.actors = actors = steps[at].actors
    actors.forEach((actor, i) => { actor.values = values[i] })
    game.step = step
    last = ran
    lastWrong = wrong
    clearTransitions()
    show()
  }
  game.keysChanged = () => { if (game.paused && at < steps.length - 1 && game.repeats !== repeats()) show() }
  tell()

  let due = performance.now()
  function frame(now) {
    if (playing !== game) return
    requestAnimationFrame(frame) // Before the picture asks for its own, so each picture shows the step just made.
    if (game.paused) {
      due = now
      return
    }
    const { stepsPerSecond } = project
    const most = Math.ceil(stepsPerSecond / 60)
    const ran = new Map()
    const wrong = new Map()
    let count = 0
    while (count < most && now >= due - 2) { // Pictures are never exactly on time.
      due += 1000 / stepsPerSecond
      count += 1
      takeNewStep()
      for (const [id, exits] of last) ran.set(id, [...ran.get(id) || [], ...exits])
      for (const [id, text] of lastWrong) wrong.set(id, text)
    }
    if (!count) return
    due = Math.max(due, now)
    Object.assign(game, { ran, wrong, canGoBack: true, lastStep: game.step })
    shown()
  }
  requestAnimationFrame(frame)
}

function stopGame() {
  playing = null
}

// Reserve the transport shortcuts only when the scene has no binding for them.
function gameBinds(code) {
  return boxesOf(playing.scene).some(box => box.blocks.some(block => block.key === code))
}

// Only the focused scene captures browser shortcuts. Always let a key up
// finish a press, even when focus has since moved into an editor field.
function gameKey(event) {
  if (!playing || event.code === 'F11') return
  if (event.type === 'keyup' && heldKeys.delete(event.code)) {
    releasedKeys.add(event.code)
    playing.keysChanged()
  }
  const { target } = event
  if (!target.matches?.('canvas[aria-label="Scene view"]') || find('dialog[open], [popover]:popover-open, details[open]')) return
  const plain = !event.ctrlKey && !event.altKey && !event.metaKey && !event.shiftKey
  if (plain && ['F5', 'F6', 'F7', 'F8', 'F10'].includes(event.code) && !gameBinds(event.code)) return
  if (event.key === 'Tab' && !gameBinds('Tab') && !event.ctrlKey && !event.altKey && !event.metaKey) return
  if (event.type === 'keydown' && event.code && !event.repeat && !heldKeys.has(event.code)) {
    heldKeys.add(event.code)
    tappedKeys.add(event.code)
  }
  playing.keysChanged()
  event.preventDefault()
  event.stopImmediatePropagation()
}
window.addEventListener('keydown', gameKey, true)
window.addEventListener('keyup', gameKey, true)
function releaseGameKeys() {
  if (playing) for (const key of heldKeys) releasedKeys.add(key)
  heldKeys.clear()
  playing?.keysChanged()
}
window.addEventListener('blur', releaseGameKeys)
window.addEventListener('focusout', event => {
  if (playing && event.target.matches?.('canvas[aria-label="Scene view"]')) releaseGameKeys()
})

const keySigns = { ArrowLeft: '←', ArrowRight: '→', ArrowUp: '↑', ArrowDown: '↓' }
function keyLabel(code) {
  if (!code) return '…'
  return keySigns[code] || code.replace(/^(Key|Digit)(?=.$)/, '').replace(/([a-z])([A-Z])/g, '$1 $2')
}

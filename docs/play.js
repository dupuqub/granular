// Runs a scene's logic in steps. A game never changes the project: it has Actors of its own, and Stop throws them away.
// There are 60 steps a second, and at most one for each picture. When the computer is late the game slows down, and never skips.
const stepTime = 1000 / 60
let playing = null // { scene, actors, step, ran }

// Keys by where they are on the keyboard, such as KeyD. One that was pressed and let go between two steps still counts for one.
const heldKeys = new Set()
const tappedKeys = new Set()

function startGame(scene, shown) {
  // Each one holds every value it needs, so nothing in a game looks in the project.
  const actors = scene.actors.map(actor => {
    const { file, shape } = mainOf(actor)
    return { placedId: actor.placedId, main: actor.main, file, shape, values: valuesOf(actor) }
  })
  const game = playing = { scene, actors, step: 0, ran: new Set() }
  heldKeys.clear()
  tappedKeys.clear()

  // Every Actor a target means changes from its own value.
  function change({ main, actor, value }, work) {
    for (const { values } of actors.filter(other => main ? other.main === main : other.placedId === actor)) changeOne(values, value, work)
  }
  function changeOne(values, value, work) {
    if (typeof values[value] !== 'number') return // Its model has no such value.
    // Adding .05 twenty times should give 1, and not .99999999.
    const result = Number(work(values[value]).toPrecision(14))
    if (!Number.isFinite(result)) return
    // Only positions and rotations can be below zero.
    values[value] = /^(position|rotation)\./.test(value) ? result : Math.max(0, result)
  }

  let due = performance.now()
  function frame(now) {
    if (playing !== game) return
    requestAnimationFrame(frame) // Before the picture asks for its own, so each picture shows the step just made.
    if (now < due - 2) return // Pictures are never exactly on time.
    due = Math.max(due + stepTime, now)
    const keys = new Set([...heldKeys, ...tappedKeys])
    tappedKeys.clear()
    game.ran = runLogicStep(scene.logic, { keys, change })
    game.step += 1
    shown()
  }
  requestAnimationFrame(frame)
}

function stopGame() {
  playing = null
}

// While a game runs the keys are the game's. Typing, a button reached with Tab, function keys and the browser's own combinations work as always.
function gameKey(event) {
  if (!playing) return
  if (event.type === 'keyup') heldKeys.delete(event.code)
  const { target } = event
  if (target.matches?.('input, textarea, select') || find('dialog[open]')) return
  if (target.matches?.('button:focus-visible') && ['Enter', ' '].includes(event.key)) return
  if (event.ctrlKey && event.key !== 'Control' || event.metaKey || /^F\d+$/.test(event.key)) return
  if (event.type === 'keydown' && event.code) {
    heldKeys.add(event.code)
    if (!event.repeat) tappedKeys.add(event.code)
  }
  if (event.key === 'Tab') return
  event.preventDefault()
  event.stopImmediatePropagation()
}
window.addEventListener('keydown', gameKey, true)
window.addEventListener('keyup', gameKey, true)
window.addEventListener('blur', () => heldKeys.clear())

const keySigns = { ArrowLeft: '←', ArrowRight: '→', ArrowUp: '↑', ArrowDown: '↓' }
function keyLabel(code) {
  if (!code) return '…'
  return keySigns[code] || code.replace(/^(Key|Digit)(?=.$)/, '').replace(/([a-z])([A-Z])/g, '$1 $2')
}

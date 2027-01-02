// Runs a scene's logic in steps. A game never changes the project: it has Actors of its own, and Stop throws them away.
// The project says how many steps there are in a second. When the computer is late the game slows down, and never skips.
// A picture shows one step, or as many as it takes when the project asks for more than 60.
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

  function read(value, me) {
    if (!isPath(value)) return value
    const found = readFrom(value, me, actors)?.values[value.value]
    return typeof found === 'number' ? found * value.times : found
  }
  // The Actors a path means among those picked, if they have that value.
  function meant(path, picked) {
    return meantBy(path, picked[path.main] || actors).filter(({ values }) => Object.hasOwn(values, path.value))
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
    for (const [{ values }, result] of changes) if (typeof result === typeof values[key]) values[key] = result
  }

  let due = performance.now()
  function frame(now) {
    if (playing !== game) return
    requestAnimationFrame(frame) // Before the picture asks for its own, so each picture shows the step just made.
    const { stepsPerSecond } = project
    const most = Math.ceil(stepsPerSecond / 60)
    const ran = new Set()
    let count = 0
    while (count < most && now >= due - 2) { // Pictures are never exactly on time.
      due += 1000 / stepsPerSecond
      count += 1
      const keys = new Set([...heldKeys, ...tappedKeys])
      tappedKeys.clear()
      for (const id of runLogicStep(boxesOf(scene), { keys, change, read, meant })) ran.add(id)
    }
    if (!count) return
    due = Math.max(due, now)
    game.ran = ran
    game.step += count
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

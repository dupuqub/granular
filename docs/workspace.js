// Selection and open documents are independent.
const workspace = find('#workspace')
// The interface pieces that belong to an item: its button, its tab and its picture.
const pieces = new Map()
// A place in Stage, not part of the project's data. It shows every model.
const assets = { name: 'Models' }
// The loading log is a tab like any other. There is only one, and each load starts it over.
const logItem = { name: 'Log' }
let project = null // The open project, as loadProject returned it.
let loading = null // The log of the load that is going on.
let cameFrom = null
let selected = null
let active = null
const opened = []
const narrow = matchMedia('(max-width: 800px)')

function element(tag, text) {
  const node = document.createElement(tag)
  node.textContent = text
  return node
}
function showZone(zone) {
  workspace.dataset.zone = zone
  for (const button of workspace.querySelectorAll('[data-show]')) {
    button.setAttribute('aria-pressed', button.dataset.show === zone)
  }
  if (project && zone === 'project') restoreScroll()
}
for (const button of workspace.querySelectorAll('[data-show]')) {
  button.onclick = () => showZone(button.dataset.show)
}
showZone('stage')

const rowNames = { position: 'Position', rotation: 'Rotation', scale: 'Scale' }

function tidy(number) {
  return Number(number.toPrecision(3))
}

// Stays open from one Actor to the next, to color several.
let colorOpen = false

// One table of values. A placed Actor can change any of them, for itself alone.
function showFields(item) {
  const target = find('#inspector')
  target.replaceChildren()
  showLive = null
  if (!item) return
  const main = mainOf(item)
  const heading = element('div', main ? main.name : item.group)
  heading.className = 'caption'
  target.append(heading)

  function addRow(name, ...cells) {
    const row = element('div', '')
    row.className = 'row'
    const label = element('span', name)
    label.className = 'row-name'
    label.title = name
    const holder = element('div', '')
    holder.className = 'cells'
    holder.append(...cells)
    row.append(label, holder)
    target.append(row)
    return row
  }

  function addFact(name, text, color) {
    const fact = element('span', text)
    fact.className = 'fact'
    fact.title = text
    if (color) {
      const swatch = element('i', '')
      swatch.style.background = color
      fact.prepend(swatch)
    }
    addRow(name, fact)
  }

  function nameInput() {
    const input = document.createElement('input')
    input.type = 'text'
    input.setAttribute('aria-label', 'Name')
    input.value = nameOf(item)
    input.onchange = () => {
      const typed = input.value.trim()
      // Without a name of its own, a placed Actor goes back to its main object's.
      if (main) item.name = typed && typed !== main.name ? typed : undefined
      else item.name = typed || item.name
      input.value = nameOf(item)
      showChange(item)
      recordStep(item)
    }
    return input
  }

  // Finishing one number can change another, such as a capsule's height.
  const cellsShown = []

  // The dot takes the place of the letter, so it takes no room from the number.
  // What a placed Actor's value would be without its own, for the dot and the value itself.
  function sourceValue(key) {
    const value = main.values[key]
    return value === '' ? 'empty' : value
  }
  function explainDot(dot, name, key) {
    dot.title = `${name} is different from ${main.name} (${sourceValue(key)}). Click to put it back.`
    dot.setAttribute('aria-label', dot.title)
  }

  function numberCell(key, name, mark = '') {
    const cell = element('div', '')
    cell.className = 'cell'
    const letter = element('span', mark)
    letter.setAttribute('aria-hidden', 'true')
    const dot = element('button', '')
    dot.className = 'different'
    const input = document.createElement('input')
    input.type = 'number'
    input.step = 'any'
    if (!canBeNegative(key)) input.min = 0
    if (key === 'angle') input.max = 180
    if (key === 'fov') Object.assign(input, { min: 1, max: 170 })
    input.setAttribute('aria-label', name)

    function show() {
      input.value = shownValues(item)[key]
      showDifference()
    }
    function showDifference() {
      const differs = !!main && differsFromSource(item, key)
      input.title = `${name}: ${input.value}${differs ? ` (${main.name}: ${sourceValue(key)})` : ''}`
      dot.hidden = !differs
      letter.hidden = differs
      if (!differs) return
      explainDot(dot, name, key)
    }
    function changed() {
      show()
      showChange(item)
    }
    // Escape goes back to how the value was when the field was entered, or at the last Enter.
    let before = null
    function remember() {
      before = { own: Object.hasOwn(item.values, key), value: item.values[key] }
    }
    function finish() {
      // Only now, because typing 45 passes through 4, and an Actor whose own value is 4 must keep it.
      fitSizes(item)
      if (item.id) for (const name of Object.keys(item.values)) followWhereEqual(item, name)
      remember()
      changed()
      for (const showCell of cellsShown) showCell()
      recordStep(item)
    }
    input.onfocus = remember
    input.onblur = finish
    // The wheel, arrow keys, typing and pasting all arrive here. Rewriting the field would disturb typing.
    input.oninput = () => {
      if (!input.value || !input.validity.valid) return
      setValue(item, key, Number(input.value))
      showDifference()
      showChange(item)
    }
    input.onkeydown = event => {
      if (event.key === 'Enter') finish()
      if (event.key !== 'Escape' || !before) return
      if (before.own) item.values[key] = before.value
      else delete item.values[key]
      changed()
    }
    dot.onclick = () => {
      delete item.values[key]
      changed()
      recordStep(item)
      input.focus()
    }
    cellsShown.push(show)
    show()
    cell.append(letter, dot, input)
    return cell
  }

  // A boolean or a string. Each click or finished text is a change.
  function plainCell(key) {
    const cell = element('div', '')
    cell.className = 'cell'
    const dot = element('button', '')
    dot.className = 'different'
    const isText = typeof valuesOf(item)[key] === 'string'
    const control = document.createElement(isText ? 'input' : 'button')
    control.setAttribute('aria-label', key)
    function show() {
      const value = shownValues(item)[key]
      if (isText) control.value = value
      else {
        control.textContent = value
        control.setAttribute('aria-pressed', value)
      }
      dot.hidden = !main || !differsFromSource(item, key)
      control.title = `${key}: ${isText ? value : control.textContent}${dot.hidden ? '' : ` (${main.name}: ${sourceValue(key)})`}`
      if (!dot.hidden) explainDot(dot, key, key)
    }
    function finish(work) {
      work()
      if (item.id) followWhereEqual(item, key)
      for (const showCell of cellsShown) showCell()
      showChange(item)
      recordStep(item)
      checkSaved()
    }
    if (isText) {
      control.type = 'text'
      control.onchange = () => finish(() => setValue(item, key, control.value))
      control.onkeydown = event => { if (event.key === 'Escape') show() }
    } else control.onclick = () => finish(() => setValue(item, key, !valuesOf(item)[key]))
    dot.onclick = () => finish(() => { delete item.values[key] })
    cellsShown.push(show)
    show()
    cell.append(dot, control)
    return cell
  }

  // What the author adds to a main Actor. Everything made from it has the same ones, each with its own value,
  // so adding, naming and deleting from a placed one is for all of them.
  function addVariables() {
    const source = main || item
    const variables = variablesOf(item)
    const names = variables.map(({ name }) => name)
    const caption = element('div', main ? 'Instance' : 'Actor')
    caption.className = 'caption'
    target.append(caption)
    const change = (owner, from, to) => {
      renameValue(owner, from, to)
      if (to) project.logic = renameInLogic(project.logic, owner.id, from, to)
      recordStep(item)
      showFields(item)
      showChange(source)
    }
    function startNaming(name) {
      const input = target.querySelector(`[data-variable="${name}"]`)
      input.focus()
      input.select()
    }
    const add = element('button', '+')
    add.title = `Add to every ${source.name}`
    add.setAttribute('aria-label', add.title)
    const kinds = { Number: 'number', Boolean: 'boolean', String: 'string' }
    add.onclick = () => showChoices(add, Object.entries(kinds).map(([title, type]) => [title, () => {
      let name = 'variable'
      for (let number = 2; names.includes(name); number++) name = `variable${number}`
      source.values[name] = freshValues[type]
      recordStep(item)
      showFields(item)
      showChange(source)
      startNaming(name)
    }]))
    caption.append(add)
    for (const { name, from } of variables) {
      const row = addRow(name, typeof from.values[name] === 'number' ? numberCell(name, name) : plainCell(name))
      const input = document.createElement('input')
      input.type = 'text'
      input.value = name
      input.dataset.variable = name
      input.setAttribute('aria-label', `Name of ${name}`)
      let now = name // A new name draws every row again, so this field only does it once.
      function finish() {
        const typed = input.value.trim()
        if (now === name && typed !== name && canBeVariable(typed) && !names.includes(typed)) {
          now = typed
          change(from, name, typed)
        } else input.value = now
      }
      input.onchange = finish
      input.onkeydown = event => {
        if (event.key === 'Escape') input.value = name
        if (event.key !== 'Enter' && (event.key !== 'Tab' || event.shiftKey)) return
        event.preventDefault()
        finish()
        const value = target.querySelector(`.row:has([data-variable="${now}"]) .cell > :last-child`) // Next to type.
        value.focus()
        value.select?.()
      }
      const label = row.querySelector('.row-name')
      label.replaceChildren(input)
      label.classList.add('named')
      const remove = element('button', '×')
      remove.className = 'remove'
      remove.title = `Remove from every ${from.name}`
      remove.setAttribute('aria-label', remove.title)
      remove.onclick = () => change(from, name, null)
      row.append(remove)
      giveMenu(row, () => [['Rename', () => startNaming(name)], ['Delete', () => change(from, name, null)]])
    }
  }

  // The picker opens under its row and moves the rows below, so it covers nothing.
  function addColor() {
    const cell = element('div', '')
    cell.className = 'cell'
    const dot = element('button', '')
    dot.className = 'different'
    const swatch = element('button', '')
    swatch.className = 'swatch'
    let picker = null
    let first = null

    function show() {
      const { color } = valuesOf(item)
      swatch.style.setProperty('--color', color)
      swatch.title = `Color: ${color}`
      swatch.setAttribute('aria-label', swatch.title)
      dot.hidden = !main || !differsFromSource(item, 'color')
      if (dot.hidden) return
      explainDot(dot, 'Color', 'color')
    }
    function change(color) {
      setValue(item, 'color', color)
      show()
      showChange(item)
    }
    function finish() {
      if (item.id) followWhereEqual(item, 'color')
      show()
      recordStep(item)
    }
    function close(back) {
      if (back) {
        change(first)
        finish()
      }
      open(false)
      swatch.focus()
    }
    function open(on) {
      colorOpen = on
      swatch.setAttribute('aria-expanded', on)
      const shown = picker
      picker = null
      shown?.root.remove()
      if (!on) return
      first = valuesOf(item).color
      picker = createColorPicker(first, colorsInUse, { change, finish, close })
      cell.closest('.row').after(picker.root)
    }
    swatch.onclick = () => open(!picker)
    dot.onclick = () => {
      delete item.values.color
      show()
      picker?.show(valuesOf(item).color)
      showChange(item)
      recordStep(item)
      swatch.focus()
    }
    cell.append(dot, swatch)
    addRow('Color', cell)
    show()
    open(colorOpen)
  }

  // Only the number that counts is shown: how wide a camera with perspective sees, or how high a flat one.
  function addLens() {
    addRow('Flat', plainCell('flat'))
    const wide = addRow('FOV', numberCell('fov', 'Field of view'))
    wide.querySelector('.row-name').title = 'Field of view'
    const high = addRow('Height', numberCell('size.height', 'Height'))
    const show = () => {
      const { flat } = shownValues(item)
      wide.hidden = flat
      high.hidden = !flat
    }
    cellsShown.push(show)
    show()
  }

  if (!isAsset(item)) addRow('Name', nameInput())
  if (main) addFact('ID', String(item.placedId))
  const values = valuesOf(item)
  for (const vector of vectors) {
    if (Object.hasOwn(values, `${vector}.x`)) {
      addRow(rowNames[vector], ...axisNames.map(axis => numberCell(`${vector}.${axis}`, `${rowNames[vector]} ${axis}`, axis)))
    }
  }
  const source = main || item
  const primitive = primitives[source.file]
  for (const name of Object.keys(primitive?.sizes || {})) {
    const title = name[0].toUpperCase() + name.slice(1)
    addRow(title, numberCell(`size.${name}`, title))
  }
  if (values.color) addColor()
  if (isCamera(source)) addLens()
  if (item.actors) {
    const button = element('button', 'Open in Stage')
    button.className = 'open-scene'
    button.onclick = () => openItem(item)
    target.append(button)
  }
  for (const name of ['strength', 'angle']) {
    const title = name[0].toUpperCase() + name.slice(1)
    if (Object.hasOwn(values, name)) addRow(title, numberCell(name, title))
  }

  if (!source.shape) return
  const light = lights[source.file]
  const rowName = light ? 'Light' : primitive ? 'Shape' : 'File'
  const fileName = (light || primitive)?.name || source.file || 'None'
  const camera = isCamera(source) // There is only one kind.
  if (item.id && !camera) {
    const button = element('button', fileName)
    button.className = 'fact'
    button.title = light ? 'Choose a light' : 'Choose a model'
    const change = asset => setModel(item, asset)
    button.onclick = () => showChoices(button, light ? lightChoices(change) : [['None', () => change()], ...shapeChoices(change), ...modelChoices(change)], { chosen: fileName })
    addRow(rowName, button)
  } else if (!camera) addFact(rowName, fileName)
  showLive = () => { for (const showCell of cellsShown) showCell() }
  if (!isAsset(item)) return addVariables()

  const { box, meshes, materials } = item.shape
  const count = key => meshes.reduce((sum, mesh) => sum + mesh[key], 0).toLocaleString('en')
  addFact('Size', box.max.map((value, axis) => tidy(value - box.min[axis])).join('×') + ' m')
  addFact('Meshes', String(meshes.length))
  addFact('Vertices', count('vertices'))
  addFact('Triangles', count('triangles'))
  const caption = element('div', 'Materials')
  caption.className = 'caption'
  target.append(caption)
  for (const { name, color, opacity } of materials) {
    addFact(name, opacity < 1 ? `${color} ${Math.round(opacity * 100)}%` : color, color)
  }
}

function showName(item) {
  const { button, tab, marks } = pieces.get(item)
  button.title = fullName(item)
  if (item === placedScene) showPlaced()
  button.textContent = nameOf(item)
  if (item.main) button.append(' ', element('span', item.placedId))
  for (const [key, mark] of Object.entries(marks || {})) {
    const { on, off, icons } = actorMarks[key]
    mark.title = `${item[key] ? off : on} ${fullName(item)}`
    mark.setAttribute('aria-label', `${on} ${fullName(item)}`)
    mark.setAttribute('aria-pressed', !!item[key])
    mark.querySelector('use').setAttribute('href', icons[Number(!!item[key])])
  }
  const { logicTab } = pieces.get(item)
  if (logicTab && pieces.get(logicTab).tab) nameTab(logicTab)
  if (tab) nameTab(item)
}
function nameTab(item) {
  const { tab } = pieces.get(item)
  tab.firstChild.textContent = item.name
  tab.lastChild.setAttribute('aria-label', 'Close ' + item.name)
}

// While a game runs, Vision shows the values that its Actor has there.
let showLive = null // Writes the values on screen again.
function shownValues(item) {
  return playing?.actors.find(actor => actor.placedId === item.placedId)?.values || valuesOf(item)
}

// Everything else that shows an item, after one of its fields changed.
function showChange(item) {
  showName(item)
  if (item.id) referencesTo(item).forEach(showName)
  refreshStage()
  checkSaved()
}

function showWholeScene() {
  pieces.get(active)?.view?.showAll?.()
}

function resetView() {
  pieces.get(active)?.view?.resetView?.()
}

function refreshStage() {
  if (!active) return
  const { view, tab } = pieces.get(active)
  const { logic } = pieces.get(sceneOf(active))
  const game = playing?.scene === sceneOf(active) ? playing : null
  const camera = active.actors ? seenCamera(active) : null
  view.refresh(game ? null : pointedAt || selected, game?.actors, !!pointedAt, camera)
  if (logicOpen || active.logicOf) logic?.refresh(game?.ran, game?.wrong)
  if (game) {
    showLive?.()
    // After going back, how far it had come is there too, for as long as the next step would only repeat it.
    const more = element('i', game.lastStep > game.step ? ` / ${game.lastStep}` : '')
    stepNumber.replaceChildren(String(game.step), more)
    stepNumber.classList.toggle('repeats', game.repeats)
    backButton.disabled = game.paused && !game.canGoBack
  }
  if (view.title) tab.firstChild.textContent = view.title()
}

// A scene shows its actors, Models every model and a main Actor itself.
function showInStage(item) {
  const editor = find('#editor')
  const piece = pieces.get(item)
  const lost = piece.view?.isLost?.() ? piece.view : null
  if (lost) freeView(item)
  piece.view ||= item.logicOf ? createLogicTab(item)
    : item.actors
    ? createSceneView(item, { select: inspect, changed: actorChanged, finished: actorFinished, remove: removeActor, depthChanged: showDimensions, lastView: sceneViews.get(item), viewChanged: view => rememberSceneView(item, view), leftCamera: () => seeAs('editor') })
    : item.id ? createActorView(item, piece)
    : createAssetsView({ choose: inspect, changed: assetsChanged, depthChanged: showDimensions })
  const model = lost?.shown?.()
  if (model) piece.view.open(model)
  if (piece.view.root.parentNode !== editor) editor.replaceChildren(piece.view.root)
  if (item.actors) showLogic(item)
  refreshStage()
  if (item === logItem || item === assets || item.logicOf) return
  const index = drawn.indexOf(item)
  if (index >= 0) drawn.splice(index, 1)
  drawn.push(item)
  while (drawn.length > mostDrawn) {
    pieces.get(drawn[0]).view.keepView()
    freeView(drawn[0])
  }
}

// Under a scene's picture, its Step and the project's logic. One button opens and closes it for every scene.
let logicOpen = false
let logicShare = 50 // Percent of the height.
function logicFor(scene) {
  return pieces.get(scene).logic ||= createLogicView(scene, { picked: logicPicked, changed: logicChanged, pointed: pointAt, move: () => moveLogicView(scene) })
}
function showLogic(scene) {
  const piece = pieces.get(scene)
  logicFor(scene).showPlace(false)
  piece.logicDivider ||= createLogicDivider(piece.logic.root)
  if (!logicOpen) {
    piece.logicDivider.remove()
    piece.logic.root.remove()
  } else if (piece.logic.root.parentNode !== piece.view.root) piece.view.root.append(piece.logicDivider, piece.logic.root)
}

// Logic can also have a tab of its own, beside the scenes. It is the same view, which is wherever it was shown last.
// The tab belongs to an item that isn't part of the project: { logicOf: its scene, name }.
const sceneOf = item => item?.logicOf || item
function createLogicTab({ logicOf: scene }) {
  const logic = logicFor(scene)
  return { root: logic.root, refresh: () => logic.showPlace(true), keepView() {}, focus: () => logic.root.focus({ preventScroll: true }) }
}
function logicTabOf(scene) {
  const piece = pieces.get(scene)
  if (!piece.logicTab) {
    piece.logicTab = { logicOf: scene, get name() { return `${scene.name} logic` } }
    pieces.set(piece.logicTab, {})
  }
  return piece.logicTab
}
const openLogic = scene => openItem(logicTabOf(scene))
// Sending it to a tab leaves the author in the scene.
function moveLogicView(scene) {
  const inTab = !!active.logicOf
  openLogicPanel(inTab)
  if (!inTab) {
    addTab(logicTabOf(scene))
    showLogic(scene)
    refreshStage()
    return pieces.get(scene).view.focus()
  }
  openItem(scene) // First, so that a game goes on.
  closeTab(pieces.get(scene).logicTab)
}
function openLogicPanel(open) {
  logicOpen = open
  logicButton.setAttribute('aria-pressed', open)
}

// An Actor that a list means, outlined until the pointer leaves it.
let pointedAt = null
function pointAt(actor) {
  if (pointedAt === actor) return
  pointedAt = actor
  refreshStage()
}

// Makes sure a scene's logic is on screen, under the scene or in its tab, wherever it is now.
function bringLogic(scene) {
  if (sceneOf(active) !== scene || !active.logicOf && !logicOpen) openLogic(scene)
  else showZone('stage')
  return logicFor(scene)
}

// A box picked there is selected, as in the tree. Anything else there selects nothing, so the scene stands for it.
function logicPicked(id, scene) {
  if (id) inspect(boxItem(id))
  else if (selected?.box) inspect(scene)
  else clearSelection()
}

function putInStep(scene, id, on) {
  const boxes = scene.step.boxes.filter(other => other !== id)
  scene.step = { ...scene.step, boxes: on ? [...boxes, id] : boxes }
  logicChanged(scene)
}

function logicChanged(scene) {
  matchTree()
  for (const { id } of project.logic) showName(boxItem(id))
  recordStep(scene)
  if (selected?.box) boxOf(selected.box) ? showFields(selected) : inspect(scene)
  refreshStage()
  checkSaved()
}

function createLogicDivider(below) {
  const divider = element('div', '')
  divider.className = 'logic-divider'
  divider.tabIndex = 0
  for (const [name, value] of Object.entries({ role: 'separator', 'aria-label': 'Logic height', 'aria-orientation': 'horizontal' })) divider.setAttribute(name, value)
  function share(percent) {
    logicShare = Math.max(20, Math.min(80, percent))
    workspace.style.setProperty('--logic', logicShare + '%')
  }
  moveWith(divider, -1, () => below.offsetHeight, height => share(height / divider.parentNode.clientHeight * 100), true)
  return divider
}

// Play and Stop, for the scene in front. Leaving the scene stops it. Project and Vision rest meanwhile, because the game has its own Actors.
const playButton = find('#play')
const logicButton = find('#show-logic')
const pauseButton = find('#pause')
const nextButton = find('#next-step')
const backButton = find('#step-back')
const stepNumber = find('#step-number')
function play() {
  const scene = sceneOf(active)
  finishField()
  find('#choices').hidePopover()
  startGame(scene, refreshStage)
  // Play is seen through the game's camera, and Stop goes back to what was seen before.
  const piece = pieces.get(scene)
  if (cameraOf(playing.actors)) {
    playing.before = { asGame: piece.asGame, view: piece.view?.getView() }
    piece.asGame = true
  }
  showPlaying()
  refreshStage()
  showDimensions()
  pieces.get(active).view.focus()
}
function stop() {
  if (!playing) return
  const { scene, before } = playing
  stopGame()
  const piece = pieces.get(scene)
  if (before && piece) {
    piece.asGame = before.asGame
    if (before.view) piece.view?.setView(before.view)
  }
  showLive?.()
  showPlaying()
  refreshStage()
  showDimensions()
}
function showPlaying() {
  const label = playing ? 'Stop' : 'Play'
  playButton.title = label
  playButton.setAttribute('aria-label', label)
  playButton.setAttribute('aria-pressed', !!playing)
  playButton.querySelector('use').setAttribute('href', playing ? '#stop' : '#start')
  for (const zone of ['#project', '#vision']) find(zone).inert = !!playing
  find('#vision').classList.toggle('live', !!playing)
  for (const part of [pauseButton, backButton, nextButton, stepNumber]) part.hidden = !playing
  const pauseLabel = playing?.paused ? 'Continue' : 'Pause'
  pauseButton.title = `${pauseLabel} (F8)`
  pauseButton.setAttribute('aria-label', pauseLabel)
  pauseButton.setAttribute('aria-pressed', !!playing?.paused)
}
function pauseGame() {
  playing.pause(!playing.paused)
  showPlaying()
}
function nextStep() {
  playing.next()
  showPlaying()
}
function stepBack() {
  playing.back()
  showPlaying()
}
pauseButton.onclick = pauseGame
backButton.onclick = stepBack
nextButton.onclick = nextStep
// The keyboard stays with the game, so a key can be held while these are clicked.
for (const button of [pauseButton, backButton, nextButton]) button.onpointerdown = event => event.preventDefault()
// Function keys are never the game's. Holding one for steps goes on, step after step.
window.addEventListener('keydown', event => {
  const work = { F8: pauseGame, F9: stepBack, F10: nextStep }[event.key]
  if (!work || !playing || event.ctrlKey || event.shiftKey || event.altKey || event.metaKey || find('dialog[open]')) return
  event.preventDefault()
  event.stopImmediatePropagation()
  if (!event.repeat || work !== pauseGame) work()
}, true)
playButton.onclick = () => playing ? stop() : play()
logicButton.onclick = () => {
  openLogicPanel(!logicOpen)
  showLogic(active)
  refreshStage()
}

// The picture is the editor's, or what the game's camera sees, while editing and while playing. Each scene has its own choice.
const eyes = find('#eyes')
function seenCamera(scene) {
  const piece = pieces.get(scene)
  const camera = cameraOf(playing?.scene === scene ? playing.actors : scene.actors)
  if (!camera) piece.asGame = false
  eyes.hidden = !camera || !active.actors
  for (const button of eyes.children) button.setAttribute('aria-pressed', (button.dataset.eyes === 'game') === !!piece.asGame)
  return piece.asGame ? camera : null
}
function seeAs(who) {
  const piece = pieces.get(active)
  piece.asGame = who === 'game'
  refreshStage()
  showDimensions()
}
for (const button of eyes.children) {
  button.onclick = () => seeAs(button.dataset.eyes)
  button.onpointerdown = event => event.preventDefault() // As for pause, the keyboard stays with the game.
}

// Browsers limit how many WebGL pictures exist at once, and drop the oldest without asking.
// So only the scenes and main Actors shown last keep theirs. The others are drawn again, from the same place, when they show.
const mostDrawn = 6
const drawn = []
function freeView(item) {
  const index = drawn.indexOf(item)
  if (index >= 0) drawn.splice(index, 1)
  const piece = pieces.get(item)
  if (!piece?.view) return
  freePictures(piece.view)
  piece.view = null
}

// A picture can also be lost while it shows, such as when the graphics card restarts.
find('#editor').addEventListener('webglcontextlost', event => {
  if (active && active !== logItem && pieces.get(active).view?.root.contains(event.target)) activate(active)
}, true)

// A main Actor alone, with its starting values. Its place is up to each scene, so it has no arrows here.
function createActorView(actor, piece) {
  const view = createSceneView({ actors: [actor] }, { select() {}, changed() {}, depthChanged: showDimensions, depth: 1, lit: true, lastView: piece.lastView, viewChanged: last => { piece.lastView = last } })
  return { ...view, refresh: () => view.refresh(null) }
}

function freePictures(view) {
  for (const canvas of view.root.querySelectorAll('canvas')) {
    const gl = canvas.getContext('webgl2')
    gl?.getExtension('WEBGL_lose_context')?.loseContext()
  }
}

function assetsChanged() {
  refreshStage()
  showDimensions()
}

function actorChanged(actor) {
  if (actor === selected) showFields(actor)
  refreshStage()
  checkSaved()
}

function actorFinished(actor) {
  fitSizes(actor)
  actorChanged(actor)
  recordStep(actor)
}

function inspect(item) {
  if (item !== selected && !item?.actors) reveal(item) // A scene is also what stays selected when nothing in it is.
  selected = item
  for (const [entry, piece] of pieces) {
    piece.button?.setAttribute('aria-pressed', entry === selected)
  }
  showFields(item)
  showRemove()
  refreshStage()
}

// Like a click on empty space: the scene takes the place of the Actor that was selected in it.
function clearSelection() {
  const scene = projectItems.find(item => item.actors?.includes(selected))
  if (scene) inspect(scene)
}

// What the icons beside a placed Actor do, for the editor only. Stage doesn't show a hidden one,
// and lets the pointer through a locked one. Project and Vision still change both.
const actorMarks = {
  hidden: { on: 'Hide', off: 'Show', icons: ['#eye', '#eye-off'] },
  locked: { on: 'Lock', off: 'Unlock', icons: ['#unlocked', '#locked'] }
}
function toggleMark(actor, key) {
  actor[key] = !actor[key] || undefined
  recordStep(actor)
  showChange(actor)
}

function isDelete(event) {
  return event.key === 'Delete' && !event.repeat && !event.ctrlKey && !event.altKey && !event.metaKey && !event.shiftKey
}

// What the right button offers for something in Project or an Actor in Stage.
function itemMenu(item) {
  if (loading) return null
  inspect(item)
  function rename() {
    if (narrow.matches) showZone('vision')
    find('#inspector input').select()
  }
  const scene = item.box && openScene()
  const inStep = scene?.step.boxes.includes(item.box)
  const marks = Object.entries(actorMarks).map(([key, { on, off }]) => [item[key] ? off : on, () => toggleMark(item, key)])
  return [
    ...item.main ? [] : [['Open', () => openItem(item)]],
    ...item.actors ? [['Open logic', () => openLogic(item)]] : [],
    ...isAsset(item) ? [] : [['Rename', rename]],
    ...scene ? [[inStep ? 'Remove from Step' : 'Add to Step', () => putInStep(scene, item.box, !inStep)]] : [],
    ...item.main ? [['Duplicate', () => duplicateActor(item)], ...marks] : [],
    ['Delete', () => removeItem(item)]
  ]
}
giveMenu(find('#editor'), event => {
  const actor = event.target.matches('.scene canvas') && pieces.get(active)?.view?.actorAt?.(event)
  return actor?.main ? itemMenu(actor) : null
})
// Nothing anywhere else, and no browser menu either.
for (const part of [workspace, find('#choices')]) giveMenu(part, () => null)

// Takes a placed Actor out of its scene. A main object is never removed.
function removeActor(actor) {
  const scene = projectItems.find(item => item.actors?.includes(actor))
  if (!scene) return
  const wasFocused = pieces.get(actor).button === document.activeElement
  scene.actors.splice(scene.actors.indexOf(actor), 1)
  recordStep(actor)
  inspect(scene)
  forgetItem(actor)
  if (wasFocused) pieces.get(scene).button.focus()
  checkSaved()
}

function forgetItem(item) {
  const { logicTab } = pieces.get(item)
  if (logicTab) {
    if (opened.includes(logicTab)) closeTab(logicTab)
    pieces.delete(logicTab)
  }
  if (opened.includes(item)) closeTab(item)
  freeView(item)
  const { row } = pieces.get(item)
  row.remove()
  pieces.delete(item)
}

// Takes anything out of the project. What uses it is named first, because it changes too.
async function removeItem(item) {
  if (!item || loading || playing) return
  if (item.main) return removeActor(item)
  const from = project
  const users = isAsset(item) ? projectItems.filter(other => other.id && other.file === item.file) : item.id ? referencesTo(item) : []
  if (users.length) {
    const dialog = find('#deleting')
    dialog.querySelector('h2').textContent = `Delete ${fullName(item)}?`
    dialog.querySelector('p').textContent = isAsset(item) ? 'These Actors use it and will have no model:' : 'These use it and will be deleted too:'
    dialog.querySelector('ul').replaceChildren(...users.map(user => {
      const scene = projectItems.find(other => other.actors?.includes(user))
      return element('li', scene ? `${scene.name} / ${fullName(user)}` : user.name)
    }))
    if (await ask(dialog) !== 'delete' || project !== from) return
  }
  const wasFocused = pieces.get(item).button === document.activeElement
  const siblings = item.box ? project.logic.map(({ id }) => boxItem(id)) : projectItems.filter(other => other.group === item.group)
  const index = siblings.indexOf(item)
  const next = siblings[index + 1] || siblings[index - 1] || null
  for (const user of users) {
    if (isAsset(item)) giveModel(user, null)
    else {
      const { actors } = projectItems.find(other => other.actors?.includes(user))
      actors.splice(actors.indexOf(user), 1)
    }
  }
  if (item.box) deleteBox(item.box)
  else projectItems.splice(projectItems.indexOf(item), 1)
  recordStep(item)
  selected = null
  matchTree()
  inspect(next)
  if (wasFocused) (next ? pieces.get(next).button : folds.get(item.group).title).focus()
  checkSaved()
}

// Puts new items after the last one of their kind, as one step.
function addItem(...items) {
  const kinds = ['Assets', 'Actors', 'Scenes']
  const { group } = items[0]
  const index = projectItems.findLastIndex(item => kinds.indexOf(item.group) <= kinds.indexOf(group)) + 1
  projectItems.splice(index, 0, ...items)
  matchTree()
  recordStep(items.at(-1))
  inspect(items.at(-1))
  reveal(items.at(-1))
  checkSaved()
}

// What a new Actor can start from. The words between them are headings.
function shapeChoices(done) {
  return ['Primitives', ...Object.entries(primitives).map(([kind, { name }]) => [name, () => done({ file: kind, shape: primitiveShape(kind) })])]
}

function lightChoices(done) {
  return ['Lights', ...Object.entries(lights).map(([kind, { name }]) => [name, () => done({ file: kind, shape: lightShape })])]
}

function cameraChoices(done) {
  return ['Cameras', ...Object.entries(cameras).map(([kind, { name }]) => [name, () => done({ file: kind, shape: lightShape })])]
}

function modelChoices(done) {
  const models = projectItems.filter(isAsset)
  return models.length ? ['Models', ...models.map(asset => [asset.name, () => done(asset)])] : []
}

// A new main Actor, with its name ready to type over.
function makeActor(asset) {
  addItem(newMain(asset))
  if (narrow.matches) showZone('vision')
  find('#inspector input').select()
}

function setModel(main, asset) {
  giveModel(main, asset)
  matchTree()
  reveal(main)
  recordStep(main)
  inspect(main)
  checkSaved()
}

// Adds .glb files from the author's computer. One that can't be read says why in the log and the others still come in.
async function importModels(files) {
  if (!project || loading) return
  const target = project
  const added = []
  const problems = []
  let chosen = null
  for (const file of files) {
    try {
      if (!/\.glb$/i.test(file.name)) throw new Error(`${file.name} is not a .glb file.`)
      const bytes = await file.arrayBuffer()
      const word = file.name.replace(/\.glb$/i, '').replace(/[\\/:]/g, '-').trim() || 'model'
      const known = [...projectItems.filter(isAsset), ...added]
      const same = known.find(asset => asset.bytes && asset.name.toLowerCase().startsWith(word.toLowerCase()) && sameBytes(asset.bytes, bytes))
      if (same) {
        chosen = same
        continue
      }
      const shape = readGlb(bytes, file.name)
      await prepareShapes([shape], () => {})
      added.push({ word, name: `${word}.glb`, shape, bytes })
    } catch (error) {
      problems.push(error.message)
    }
  }
  if (project !== target || loading) return
  // Only now, because another import may have taken a name meanwhile.
  const taken = new Set(projectItems.filter(isAsset).map(asset => asset.file.toLowerCase()))
  const models = added.map(({ word, shape, bytes }) => {
    let path = `models/${word}.glb`
    for (let number = 2; taken.has(path.toLowerCase()); number++) path = `models/${word}-${number}.glb`
    taken.add(path.toLowerCase())
    return createAsset(path, shape, bytes)
  })
  if (!projectItems.includes(chosen)) chosen = null
  if (models.length) addItem(...models)
  else if (chosen) inspect(chosen)
  if (models.length > 1) openModels()
  else if (models.length || chosen) openItem(models[0] || chosen)
  if (!problems.length) return
  const { view, log } = pieces.get(logItem)
  for (const problem of problems) log.say(problem, true)
  log.say(problems.length === 1 ? 'model not imported' : `${problems.length} models not imported`, true)
  openItem(logItem)
  view.follow()
}

function sameBytes(first, second) {
  if (first.byteLength !== second.byteLength) return false
  const other = new Uint8Array(second)
  return new Uint8Array(first).every((byte, index) => byte === other[index])
}

find('#import').onchange = event => {
  importModels([...event.target.files])
  event.target.value = '' // Otherwise the same file can't be chosen twice in a row.
}

// Files dropped on Project come in. Anywhere else the browser would leave Granular to open them.
for (const type of ['dragover', 'drop', 'dragleave']) {
  window.addEventListener(type, event => {
    if (!event.dataTransfer?.types.includes('Files')) return
    event.preventDefault()
    const welcome = !!project && !loading && !find('dialog[open]') && !!event.target.closest?.('#project')
    event.dataTransfer.dropEffect = welcome ? 'copy' : 'none'
    find('#project').classList.toggle('receiving', welcome && type === 'dragover')
    if (welcome && type === 'drop') importModels([...event.dataTransfer.files])
  })
}

function addActor(scene, actor, index = scene.actors.length) {
  actor.placedId = project.nextId++ // Never used again, even after a delete or an undo.
  scene.actors.splice(index, 0, actor)
  matchTree()
  recordStep(actor)
  inspect(actor)
  checkSaved()
}

// The main Actor that uses a model: the first one, or a new one that isn't in the project yet.
function mainFor(asset) {
  const existing = projectItems.find(item => item.id && item.file === asset.file)
  if (existing) return existing
  return newMain(asset)
}

// The copy goes beside the Actor, touching it, so pressing again builds a row.
function duplicateActor(actor) {
  const scene = projectItems.find(item => item.actors?.includes(actor))
  if (!scene || playing || pieces.get(active)?.view?.isDragging?.()) return
  const { button } = pieces.get(actor)
  const wasFocused = button === document.activeElement
  if (document.activeElement.matches('#inspector input')) document.activeElement.blur()
  const { corners } = placementFrom(actor)
  const sizes = axisNames.map((_, i) => Math.max(...corners.map(corner => corner[i])) - Math.min(...corners.map(corner => corner[i])))
  const i = Math.max(0, sizes.findIndex(size => size > .001))
  const key = `position.${axisNames[i]}`
  const values = { ...actor.values, [key]: Number((actor.values[key] + sizes[i]).toFixed(4)) }
  const copy = { name: actor.name, main: actor.main, values }
  addActor(scene, copy, scene.actors.indexOf(actor) + 1)
  if (wasFocused) pieces.get(copy).button.focus()
}

// Carrying an Actor or a model from Project to Stage or SCENE, or a box to a Step. A mouse starts by moving, a finger by staying still,
// because a finger that moves scrolls the list.
let carried = null

function startCarrying(item, event) {
  if (loading || carried || event.button || !(item.id || isAsset(item) || item.box)) return
  const button = event.currentTarget
  const start = { clientX: event.clientX, clientY: event.clientY }
  const touch = event.pointerType === 'touch'
  const carry = carried = { on: false, at: start }
  const stop = new AbortController()
  const listen = (target, type, work, options) => target.addEventListener(type, work, { signal: stop.signal, ...options })
  const waiting = touch && setTimeout(pickUp, 350)

  const inside = ({ left, right, top, bottom }, at) => at.clientX >= left && at.clientX < right && at.clientY >= top && at.clientY < bottom
  const scenePart = find('#scene')

  function pickUp() {
    if (item.box) Object.assign(carry, { on: true })
    else holdActor()
    carry.tag = element('div', carry.main?.name || item.name)
    carry.tag.className = 'carried'
    document.body.append(carry.tag)
    document.body.classList.add('carrying')
    if (touch) showZone('stage')
    move(carry.at)
  }

  function holdActor() {
    const main = item.id ? item : mainFor(item)
    Object.assign(carry, { on: true, main, actor: { main: main.id, values: {}, shape: main.shape } })
    // Until the main Actor is in the project, the one on its way holds its values.
    if (!projectItems.includes(main)) carry.actor.values = { ...main.values }
  }

  // A box has one place to go: the Step of the scene in front.
  function moveBox(at) {
    if (!carry.logic && inside(find('#stage').getBoundingClientRect(), at)) {
      const scene = openScene() || opened.findLast(other => other.actors) || firstSceneOf(project)
      if (scene) carry.logic = bringLogic(scene)
    }
    carry.landing = !!carry.logic?.showBox(item.box, at)
  }

  function move(at) {
    carry.at = at
    if (item.box) moveBox(at)
    else moveActor(at)
    carry.tag.hidden = item.box ? carry.landing : !!carry.position && !carry.listed
    carry.tag.style.transform = `translate(${at.clientX + 12}px, ${at.clientY + 12}px)`
  }

  // Over SCENE it goes to the middle of the picture, or to what the scene was last looked at from, when its logic is in front.
  function moveActor(at) {
    const bounds = find('#editor').getBoundingClientRect()
    const stage = find('#stage').getBoundingClientRect()
    carry.listed = inside(scenePart.getBoundingClientRect(), at)
    if (inside(stage, at) || carry.listed && !openScene()) bringScene()
    carry.scene = openScene()
    scenePart.classList.toggle('receiving', carry.listed && !!carry.scene)
    const view = active?.actors && (carry.listed || inside(find('#editor').hidden ? stage : bounds, at)) ? pieces.get(active).view : null
    if (carry.view && carry.view !== view) carry.view.hideGuest()
    carry.view = view
    const middle = () => {
      const { left, top, width, height } = view.root.querySelector('canvas').getBoundingClientRect()
      return { clientX: left + width / 2, clientY: top + height / 2, ctrlKey: at.ctrlKey }
    }
    carry.position = view?.showGuest(carry.actor, carry.listed ? middle() : at)
    if (!view && carry.listed && carry.scene) carry.position = (sceneViews.get(carry.scene)?.look || [0, 0, 0]).map(value => Number(value.toFixed(2)))
  }

  function finish(drop) {
    clearTimeout(waiting)
    stop.abort()
    carried = null
    if (!carry.on) return
    carry.tag.remove()
    document.body.classList.remove('carrying')
    carry.view?.hideGuest()
    scenePart.classList.remove('receiving')
    carry.logic?.dropBox(drop && carry.landing)
    if (!drop || !carry.position) return
    const { main, position } = carry
    if (!projectItems.includes(main)) projectItems.splice(projectItems.findLastIndex(other => other.id || isAsset(other)) + 1, 0, main)
    const values = Object.fromEntries(axisNames.map((axis, i) => [`position.${axis}`, position[i]]))
    if (isCamera(main)) Object.assign(values, firstAim(carry.scene, main, position))
    addActor(carry.scene, { main: main.id, values })
    carry.view?.focus()
  }

  button.setPointerCapture(event.pointerId)
  listen(window, 'pointermove', at => {
    if (at.pointerId !== event.pointerId) return
    const far = Math.hypot(at.clientX - start.clientX, at.clientY - start.clientY) > 5
    if (carry.on) move(at)
    else if (far) touch ? finish(false) : pickUp()
    if (!carry.on) carry.at = at
  })
  listen(window, 'pointerup', at => {
    if (at.pointerId !== event.pointerId) return
    if (carry.on) {
      move(at)
      // The browser still sends a click to the name where this began.
      const swallow = click => { click.stopPropagation(); click.preventDefault() }
      window.addEventListener('click', swallow, { capture: true, once: true })
      setTimeout(() => window.removeEventListener('click', swallow, true))
    }
    finish(true)
  })
  listen(window, 'pointercancel', at => { if (at.pointerId === event.pointerId) finish(false) })
  listen(window, 'blur', () => finish(false))
  listen(button, 'touchmove', at => { if (carry.on) at.preventDefault() }, { passive: false })
  listen(window, 'contextmenu', at => at.preventDefault())
  // Nothing else may change the project meanwhile.
  listen(window, 'keydown', key => {
    if (!carry.on) return
    key.preventDefault()
    key.stopImmediatePropagation()
    if (key.key === 'Escape') finish(false)
  }, { capture: true })
}

// Something carried over Stage needs a scene there: the one in front, the last one open, or the project's first.
function bringScene() {
  if (active?.actors) return
  openItem(opened.findLast(item => item.actors) || firstSceneOf(project))
}

// Direction is -1 to undo and 1 to redo.
function undoOrRedo(direction) {
  if (!project || pieces.get(active)?.view?.isDragging?.()) return
  // Leaving the field finishes what was being changed in it, which makes that a step too.
  if (document.activeElement.matches('#inspector input, .logic input')) document.activeElement.blur()
  find('#choices').hidePopover() // It may offer a model that this takes away.
  recordStep(selected)
  const moved = moveInHistory(direction)
  if (!moved) return
  const { item } = moved
  selected = item
  matchTree()
  reveal(item)
  for (const entry of pieces.keys()) if (pieces.get(entry).button) showName(entry)
  inspect(item)
  checkSaved()
}


// While a project loads, only the log and its tab react.
function blockWorkspace(blocked) {
  const tabs = opened.filter(item => item !== logItem).map(item => pieces.get(item).tab)
  const zones = [...workspace.children].filter(zone => zone.id !== 'stage')
  for (const part of [find('header'), find('.stage-head'), ...zones, ...tabs]) part.inert = blocked
}

function startLoading() {
  cameFrom = active
  loading = startLog()
  openItem(logItem)
  blockWorkspace(true)
  pieces.get(logItem).view.root.focus()
  return loading
}

// Each project starts with an empty log. It may stay closed.
function startLog() {
  if (!pieces.get(logItem)) pieces.set(logItem, { view: createLogView() })
  const piece = pieces.get(logItem)
  return piece.log = piece.view.startOver()
}

function endLoading() {
  loading = null
  blockWorkspace(false)
}

// Closing the log during a load gives up on the load, and shows again what was there before.
function giveUp() {
  loading.stopped = true
  endLoading()
  closeTab(logItem)
  if (opened.includes(cameFrom)) activate(cameFrom)
}

// Takes away everything of the open project but the log.
function clearProject() {
  stop()
  if (viewsWaiting) writeSceneViews()
  if (scrollWaiting) writeScroll()
  // Closed tabs included.
  for (const item of pieces.keys()) if (item !== logItem) freeView(item)
  const logPiece = pieces.get(logItem)
  selected = null
  opened.splice(0, Infinity, ...opened.filter(item => item === logItem))
  pieces.clear()
  if (logPiece) pieces.set(logItem, logPiece)
  pieces.set(assets, {})
  find('#tabs').replaceChildren(...opened.map(() => logPiece.tab))
  tree.replaceChildren()
  placedList.replaceChildren()
}

// Replaces the open project, if any, with one that loadProject has already checked.
function showProject(loaded) {
  clearProject()
  project = loaded
  projectItems = project.items
  loadSceneViews(project)
  loadFolds(project)
  loadScroll(project)
  project.keptText = everyText()
  showProjectName()
  matchTree()
  workspace.classList.add('has-project')
  startHistory()
  inspect(firstSceneOf(project) || null)
  restoreScroll()
  showSaved()
}

function showProjectName() {
  find('#project-name').textContent = find('#project-name').title = project.name
  showIdle()
}

// Back to how Granular starts, unless the question about unsaved changes is cancelled.
async function closeProject() {
  closeMenus()
  if (await canLeaveProject()) leaveProject()
}

function leaveProject() {
  clearTimeout(checking)
  clearProject()
  project = null
  projectItems = []
  // The log was about this project, and its tab would cover the lobby.
  if (opened.includes(logItem)) closeTab(logItem)
  activate(null)
  startHistory()
  find('#project-name').textContent = find('#project-name').title = ''
  workspace.classList.remove('has-project')
  showPlaced()
  showSaved()
  showZone('stage')
  inspect(null)
}
find('#close-project').onclick = find('#menu-close-project').onclick = closeProject

// What Stage shows while a project is open and no tab is.
function showIdle() {
  find('#idle').hidden = !project || !!active
  if (find('#idle').hidden) return
  find('#idle h2').textContent = project.name
  const scenes = projectItems.filter(item => item.actors)
  find('#idle .caption').hidden = !scenes.length
  find('#idle-scenes').replaceChildren(...scenes.map(scene => {
    const button = element('button', scene.name)
    button.onclick = () => {
      inspect(scene)
      openItem(scene)
    }
    return button
  }))
}

// Save can be used while the project differs from its saved copy. One that was never saved here has none.
const saveButton = find('#save-project')
// The next ID alone is nothing to save: until the project is, no file has the ones it skipped.
const everyText = (of = project) => [...Object.values(projectTexts({ ...of, nextId: undefined })), ...of.items.filter(isAsset).map(asset => asset.number)].join('')
let saving = null // The save that is going on.

// A name counts from when its field is left.
function finishField() {
  const field = document.activeElement
  if (!field.matches('#inspector input, .logic input')) return
  field.blur()
  field.focus()
}

// Whether closing the project now would lose something. A project nobody changed has nothing to lose.
function hasUnsaved() {
  return !!project && project.keptText !== everyText()
}

// The browser asks with its own words, for every way out that a page can't block.
let leaving = false // The question was already answered here.
window.addEventListener('beforeunload', event => {
  finishField()
  if (hasUnsaved() && !leaving) event.preventDefault()
})

let checking = null

function showSaved() {
  const unsaved = hasUnsaved()
  saveButton.disabled = !project || !!saving || !!project.savedId && !unsaved
  find('#menu-close-project').disabled = !project
  find('#unsaved-dot').hidden = !unsaved
}

// A drag changes values many times a second, and looking once after it is enough.
function checkSaved() {
  clearTimeout(checking)
  checking = setTimeout(showSaved, 150)
  showIdle()
}

// Answers whether the project is safely kept. A save asked for during another one waits for it.
async function saveProject() {
  closeMenus()
  const saved = project
  while (saving) await saving
  if (!project || project !== saved || loading) return false
  finishField()
  if (saved.savedId && saved.keptText === everyText()) return true
  const work = keepProject(saved)
  saving = work
  showSaved()
  const kept = await work
  saving = null
  showSaved()
  listRecent()
  return kept
}

// The files are opened before they replace the last good copy, so what is kept always opens.
// When another tab saved the same project since, that one stays and this one becomes a project of its own.
async function keepProject(saved) {
  const { view, log } = pieces.get(logItem)
  const encoder = new TextEncoder()
  let separate = false
  try {
    while (true) {
      const text = everyText(saved)
      const texts = Object.entries(projectTexts(saved)).map(([path, words]) => [path, encoder.encode(words)])
      const models = saved.items.filter(item => isAsset(item) && item.bytes).map(asset => [asset.file, asset.bytes])
      const files = Object.fromEntries([...models, ...texts])
      await checkOpens(files)
      const id = saved.savedId || Date.now().toString(36) + Math.random().toString(36).slice(2)
      const savedAt = await saveFiles(id, saved.name, files, saved.savedAt)
      if (savedAt) {
        Object.assign(saved, { savedId: id, savedAt, keptText: text })
        break
      }
      const names = (await savedProjects()).map(other => other.name)
      const { name } = saved
      for (let number = 2; names.includes(saved.name); number++) saved.name = `${name} ${number}`
      Object.assign(saved, { savedId: null, savedAt: null, keptText: null })
      separate = true
    }
    if (saved === project) {
      writeSceneViews()
      writeFolds()
      writeScroll()
    }
    if (separate) log.say(`another tab saved this project too, so this one is now ${saved.name}`)
    log.say('project saved')
    if (separate) showLog(saved)
    return true
  } catch (error) {
    log.say(error.message, true)
    log.say('project not saved', true)
    showLog(saved)
    return false
  } finally {
    if (saved === project) showProjectName()
  }

  function showLog(about) {
    if (!loading && about === project) openItem(logItem)
    view.follow()
  }
}
saveButton.onclick = saveProject

// The grid's button and the 2D | 3D toggle appear only when the open tab can be seen both ways.
const dimensions = find('#dimensions')
const showGridsFor = createGridMenu(refreshStage)
function showDimensions() {
  const view = active && pieces.get(active).view
  const depth = view?.getDepth?.() ?? null
  const asGame = !!active && !!pieces.get(active).asGame
  showGridsFor(asGame ? null : depth)
  if (!active?.actors) eyes.hidden = true
  dimensions.hidden = depth === null || asGame && !!playing
  if (dimensions.hidden) return
  for (const button of dimensions.children) {
    button.setAttribute('aria-pressed', !asGame && Number(button.dataset.depth) === depth)
  }
}
for (const button of dimensions.children) {
  button.onclick = () => pieces.get(active).view.setDepth(Number(button.dataset.depth))
}

function activate(item) {
  if (playing && playing.scene !== sceneOf(item)) stop()
  active = item
  find('#game').hidden = !sceneOf(item)?.actors
  logicButton.hidden = !!item?.logicOf
  find('#lobby').hidden = !!item || !!project
  showIdle()
  find('#tabs').hidden = find('#editor').hidden = !item
  for (const entry of opened) {
    pieces.get(entry).tab.classList.toggle('active', entry === item)
    pieces.get(entry).tab.firstChild.setAttribute('aria-pressed', entry === item)
  }
  if (item) {
    showInStage(item)
    pieces.get(item).tab.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  } else find('#editor').replaceChildren()
  showPlaced()
  showDimensions()
}
function closeTab(item) {
  if (playing?.scene === item) stop()
  const index = opened.indexOf(item)
  opened.splice(index, 1)
  pieces.get(item).tab.remove()
  pieces.get(item).tab = null
  if (item !== logItem && item !== assets) {
    pieces.get(item).view?.keepView() // A tab that was never in front has none.
    freeView(item)
  }
  if (active === item) activate(opened[index] || opened[index - 1] || null)
}
function openItem(item) {
  if (!item) return
  if (item.main) return openItem(projectItems.find(other => other.actors?.includes(item))) // It is seen in its scene.
  if (isAsset(item)) {
    openItem(assets)
    pieces.get(assets).view.open(item)
    return
  }
  if (item.box) {
    const front = openScene()
    const scene = front || projectItems.find(other => other.step?.boxes.includes(item.box)) || firstSceneOf(project)
    if (scene) bringLogic(scene).goTo(item.box)
    return
  }
  showZone('stage')
  addTab(item)
  activate(item)
}
function addTab(item) {
  if (opened.includes(item)) return
  opened.push(item)
  pieces.get(item).tab = document.createElement('div')
  const title = element('button', item.name)
  title.onclick = () => activate(item)
  const close = element('button', '×')
  close.setAttribute('aria-label', 'Close ' + item.name)
  close.onclick = () => item === logItem && loading ? giveUp() : closeTab(item)
  giveMenu(pieces.get(item).tab, () => [...item.actors ? [['Open logic', () => openLogic(item)]] : [], ['Close', close.onclick]])
  pieces.get(item).tab.append(title, close)
  makeDraggable(pieces.get(item).tab, title, {
    allowed: () => !loading,
    done: tabs => opened.sort((a, b) => tabs.indexOf(pieces.get(a).tab) - tabs.indexOf(pieces.get(b).tab))
  })
  find('#tabs').append(pieces.get(item).tab)
}

function openModels() {
  openItem(assets)
  pieces.get(assets).view.open(null)
}

// Reserve enough room for Stage even when both panels are expanded.
const widths = [236, 252]
const dividers = [...workspace.querySelectorAll('.split')]
function resizePane(index, width) {
  const max = workspace.clientWidth - widths[1-index] - 360
  widths[index] = Math.max(180, Math.min(max, width))
  workspace.style.setProperty(index ? '--right' : '--left', widths[index] + 'px')
  dividers.forEach((divider, i) => {
    divider.setAttribute('aria-valuemin', 180)
    divider.setAttribute('aria-valuemax', workspace.clientWidth - widths[1-i] - 360)
    divider.setAttribute('aria-valuenow', widths[i])
  })
}
// Pointer, touch and arrow keys, for every divider. Direction is -1 when moving right, or down, makes the side smaller.
function moveWith(divider, direction, size, resize, upright = false) {
  const axis = upright ? 'clientY' : 'clientX'
  const [less, more] = upright ? ['ArrowUp', 'ArrowDown'] : ['ArrowLeft', 'ArrowRight']
  divider.onpointerdown = event => {
    event.preventDefault()
    divider.setPointerCapture(event.pointerId)
    const start = size()
    divider.onpointermove = move => resize(start + direction * (move[axis] - event[axis]))
  }
  divider.onlostpointercapture = () => { divider.onpointermove = null }
  divider.onkeydown = event => {
    if (event.key !== less && event.key !== more) return
    event.preventDefault()
    resize(size() + direction * (event.key === more ? 10 : -10))
  }
}
dividers.forEach((divider, i) => {
  moveWith(divider, i ? -1 : 1, () => widths[i], width => {
    resizePane(i, width)
    try { localStorage.setItem('granular-widths', JSON.stringify(widths)) } catch {} // Some browsers block storage. The division still moves.
  })
})

// Names and values share Vision by percentage, so the division holds when the panel changes width.
const table = find('#table')
const namesDivider = find('#names-divider')
let namesShare = 42
function shareNames(percent) {
  if (!Number.isFinite(percent)) return
  namesShare = Math.max(15, Math.min(75, percent))
  workspace.style.setProperty('--names', namesShare + '%')
  namesDivider.setAttribute('aria-valuemin', 15)
  namesDivider.setAttribute('aria-valuemax', 75)
  namesDivider.setAttribute('aria-valuenow', Math.round(namesShare))
}
moveWith(namesDivider, 1, () => table.clientWidth * namesShare / 100, width => {
  shareNames(width / table.clientWidth * 100)
  try { localStorage.setItem('granular-names', namesShare) } catch {} // Some browsers block storage. The division still moves.
})
shareNames(namesShare)
try { shareNames(parseFloat(localStorage.getItem('granular-names'))) } catch {}

function fitWorkspace() {
  if (!narrow.matches) widths.forEach((width, i) => resizePane(i, width))
}
try {
  const kept = JSON.parse(localStorage.getItem('granular-widths'))
  if (kept?.length === 2 && kept.every(Number.isFinite)) widths.splice(0, 2, ...kept)
} catch {}
window.addEventListener('resize', fitWorkspace)
fitWorkspace()

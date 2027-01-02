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
    updateTimeline(game)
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
// The scene in front, the last one that was open, or the project's first.
const sceneAtHand = () => openScene() || opened.findLast(item => item.actors) || firstSceneOf(project)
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
const timeline = find('#timeline')
const scrub = timeline.querySelector('input')
const preview = timeline.querySelector('output')
const [oldest, latest] = timeline.querySelectorAll('button')
const timelineMenu = find('#toggle-timeline')
let timelineOn = true
function updateTimeline(game) {
  if (!timelineOn) return
  const start = game.firstStep, end = game.lastStep
  scrub.min = start
  scrub.max = end
  scrub.value = game.step
  scrub.style.setProperty('--past', 100 * (game.step - start) / (end - start || 1) + '%')
  oldest.textContent = start
  latest.textContent = end
  if (!preview.hidden) preview.textContent = Math.round(start + hoverFraction * (end - start))
}
let hoverFraction = 0
scrub.onpointermove = event => {
  const rect = scrub.getBoundingClientRect()
  hoverFraction = Math.max(0, Math.min(1, (event.clientX - rect.left - 6) / Math.max(1, rect.width - 12)))
  preview.style.left = 'clamp(20px,' + hoverFraction * 100 + '%,100% - 20px)'
  preview.textContent = Math.round(playing.firstStep + hoverFraction * (playing.lastStep - playing.firstStep))
  preview.hidden = false
}
scrub.onpointerleave = () => { preview.hidden = true }
function seekStep(step) {
  playing.seek(step)
  showPlaying()
}
function focusGame() {
  if (playing) pieces.get(active).view.focus()
}
scrub.onpointerdown = event => {
  if (event.button !== 0) return
  if (!playing.paused) pauseGame()
  scrub.setPointerCapture(event.pointerId)
}
scrub.oninput = () => seekStep(scrub.valueAsNumber)
scrub.onlostpointercapture = () => {
  preview.hidden = true
  focusGame()
}
for (const edge of [oldest, latest]) {
  edge.onpointerdown = event => event.preventDefault()
  edge.onclick = () => {
    seekStep(edge === oldest ? playing.firstStep : playing.lastStep)
    focusGame()
  }
}
timelineMenu.onclick = () => {
  closeMenus()
  timelineOn = !timelineOn
  timelineMenu.setAttribute('aria-pressed', timelineOn)
  timelineMenu.querySelector('small').textContent = timelineOn ? 'On' : 'Off'
  timeline.hidden = !playing || !timelineOn
  if (playing) updateTimeline(playing)
  focusGame()
}
const maximizeStage = find('#maximize-stage')
function stageSize(maximized) {
  workspace.classList.toggle('maximized', maximized)
  maximizeStage.firstChild.textContent = maximized ? 'Restore Stage' : 'Maximize Stage'
  if (maximized) showZone('stage')
}
maximizeStage.onclick = () => {
  closeMenus()
  stageSize(!workspace.classList.contains('maximized'))
  focusGame()
}
const fullscreenButton = find('#fullscreen')
fullscreenButton.disabled = !document.fullscreenEnabled
document.addEventListener('fullscreenchange', () => {
  fullscreenButton.firstChild.textContent = document.fullscreenElement ? 'Exit fullscreen ' : 'Fullscreen '
})
fullscreenButton.onclick = async () => {
  closeMenus()
  try {
    if (document.fullscreenElement) await document.exitFullscreen()
    else await document.documentElement.requestFullscreen()
  } catch {
    fullscreenButton.title = 'Fullscreen unavailable. Try F11.'
  }
  focusGame()
}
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
  playButton.title = playing ? 'Stop (F5)' : 'Play (F7)'
  playButton.setAttribute('aria-label', label)
  playButton.setAttribute('aria-pressed', !!playing)
  playButton.querySelector('use').setAttribute('href', playing ? '#stop' : '#start')
  for (const zone of ['#project', '#vision']) find(zone).inert = !!playing
  find('#vision').classList.toggle('live', !!playing)
  for (const part of [pauseButton, backButton, nextButton, stepNumber]) part.hidden = !playing
  timeline.hidden = !playing || !timelineOn
  const pauseLabel = playing?.paused ? 'Continue' : 'Pause'
  pauseButton.title = `${pauseLabel} (F7)`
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
// A focused game's bindings take priority. Only the two step keys repeat.
window.addEventListener('keydown', event => {
  if (event.ctrlKey || event.shiftKey || event.altKey || event.metaKey || find('dialog[open]')) return
  const key = event.key
  let work
  if (key === 'F10' && !maximizeStage.disabled) work = maximizeStage.onclick
  if (key === 'F7' && sceneOf(active)?.actors) work = playing ? pauseGame : play
  if (key === 'F5' && playing) work = stop
  if (key === 'F6' && playing) work = stepBack
  if (key === 'F8' && playing) work = nextStep
  if (!work) return
  event.preventDefault()
  event.stopImmediatePropagation()
  if (!event.repeat || work === stepBack || work === nextStep) work()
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
  if (!camera && playing?.scene !== scene) piece.asGame = false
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
  const scene = sceneWith(selected)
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
  const scene = sceneWith(actor)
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
      const scene = sceneWith(user)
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
      const { actors } = sceneWith(user)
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
      const stemOf = name => name.replace(/\.glb$/i, '')
      const word = stemOf(file.name).replace(/[\\/:]/g, '-').trim() || 'model'
      const alike = (one, other) => one.startsWith(other) || other.startsWith(one)
      const known = [...projectItems.filter(isAsset), ...added]
      const same = known.find(asset => asset.bytes && alike(stemOf(asset.name).toLowerCase(), word.toLowerCase()) && sameBytes(asset.bytes, bytes))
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
  const scene = sceneWith(actor)
  if (!scene || playing || pieces.get(active)?.view?.isDragging?.()) return
  const { button } = pieces.get(actor)
  const wasFocused = button === document.activeElement
  if (document.activeElement.matches('#inspector input')) document.activeElement.blur()
  const { min, max } = boundsOf(placementFrom(actor).corners)
  const sizes = max.map((value, i) => value - min[i])
  const i = Math.max(0, sizes.findIndex(size => size > .001))
  const key = `position.${axisNames[i]}`
  const values = { ...actor.values, [key]: Number((actor.values[key] + sizes[i]).toFixed(4)) }
  const copy = { name: actor.name, main: actor.main, values }
  addActor(scene, copy, scene.actors.indexOf(actor) + 1)
  if (wasFocused) pieces.get(copy).button.focus()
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
  sceneViews.clear()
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
  maximizeStage.disabled = !item
  if (!item) stageSize(false)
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
  if (item.main) return openItem(sceneWith(item)) // It is seen in its scene.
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

// Temporary Astra demo. Open a fresh in-memory project through the regular loader.
if (new URLSearchParams(location.search).get('demo') === 'range') {
  const demo = document.createElement('script')
  demo.src = 'playground.js'
  demo.onload = async () => {
    if (project || loading) return
    await openProject(folderOf(playground()))
    if (!project || project.name !== 'Astra range') return
    openItem(firstSceneOf(project))
    play()
  }
  document.head.append(demo)
}

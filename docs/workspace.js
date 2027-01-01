// Selection and open documents are independent.
const workspace = find('#workspace')
// The interface pieces that belong to an item: its button, its tab and its picture.
const pieces = new Map()
// Assets is a place in Stage, not part of the project's data. It shows every model.
const assets = { name: 'Assets' }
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
}
for (const button of workspace.querySelectorAll('[data-show]')) {
  button.onclick = () => showZone(button.dataset.show)
}
showZone('stage')

const rowNames = { position: 'Position', rotation: 'Rotation', scale: 'Scale' }

function tidy(number) {
  return Number(number.toPrecision(3))
}

// One table of values. A placed Actor can change any of them, for itself alone.
function showFields(target, item) {
  target.replaceChildren()
  if (!item) return
  const main = mainOf(item)
  const heading = element(main ? 'button' : 'div', main ? main.name + ' →' : item.group)
  heading.className = 'caption'
  if (main) {
    heading.title = `Go to ${main.name} in Actors`
    heading.onclick = () => {
      inspect(main)
      openItem(main)
    }
  }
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
    input.value = item.name
    input.onchange = () => {
      item.name = input.value.trim() || item.name
      input.value = item.name
      showChange(target, item)
      recordStep(item)
    }
    return input
  }

  // The dot takes the place of the letter, so it takes no room from the number.
  function numberCell(vector, axis) {
    const key = `${vector}.${axis}`
    const name = `${rowNames[vector]} ${axis}`
    const cell = element('div', '')
    cell.className = 'cell'
    const letter = element('span', axis)
    letter.setAttribute('aria-hidden', 'true')
    const dot = element('button', '')
    dot.className = 'different'
    const input = document.createElement('input')
    input.type = 'number'
    input.step = 'any'
    if (vector === 'scale') input.min = 0
    input.setAttribute('aria-label', name)

    function show() {
      input.value = valuesOf(item)[key]
      showDifference()
    }
    function showDifference() {
      input.title = `${name}: ${input.value}`
      const differs = !!main && differsFromSource(item, key)
      dot.hidden = !differs
      letter.hidden = differs
      if (!differs) return
      dot.title = `${name} is different from ${main.name} (${main.values[key]}). Click to put it back.`
      dot.setAttribute('aria-label', dot.title)
    }
    function changed() {
      show()
      showChange(target, item)
    }
    // Escape goes back to how the value was when the field was entered, or at the last Enter.
    let before = null
    function remember() {
      before = { own: Object.hasOwn(item.values, key), value: item.values[key] }
    }
    function finish() {
      // Only now, because typing 45 passes through 4, and an Actor whose own value is 4 must keep it.
      if (item.id) followWhereEqual(item, key)
      remember()
      changed()
      recordStep(item)
    }
    input.onfocus = remember
    input.onblur = finish
    // The wheel, arrow keys, typing and pasting all arrive here. Rewriting the field would disturb typing.
    input.oninput = () => {
      if (!input.value || !input.validity.valid) return
      setValue(item, key, Number(input.value))
      showDifference()
      showChange(target, item)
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
    show()
    cell.append(letter, dot, input)
    return cell
  }

  if (!isAsset(item)) addRow('Name', nameInput())
  const values = valuesOf(item)
  for (const vector of vectors) {
    if (Object.hasOwn(values, `${vector}.x`)) {
      addRow(rowNames[vector], ...axisNames.map(axis => numberCell(vector, axis)))
    }
  }

  const source = main || item
  if (!source.shape) return
  addFact('File', source.file)
  if (!isAsset(item)) return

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
  const { button, tab } = pieces.get(item)
  button.textContent = item.name
  if (!tab) return
  tab.firstChild.textContent = item.name
  tab.lastChild.setAttribute('aria-label', 'Close ' + item.name)
}

// Everything else that shows an item, after one of its fields changed.
function showChange(target, item) {
  showName(item)
  if (active === selected && item === active) {
    if (target === find('#editor')) showFields(find('#inspector'), item)
    else showInStage(item)
  }
  refreshStage()
  checkSaved()
}

function showWholeScene() {
  pieces.get(active)?.view?.showAll?.()
}

function refreshStage() {
  if (!active) return
  const view = pieces.get(active).view
  if (view) {
    view.refresh(selected)
    if (view.title) pieces.get(active).tab.firstChild.textContent = view.title()
  }
  else if (selected?.id && mainOf(active) === selected) showFields(find('#editor'), active)
}
// A scene shows its actors, Assets its models and a main Actor itself. A placed Actor still shows its fields.
function showInStage(item) {
  const editor = find('#editor')
  const drawn = !!item.actors || !!item.id || item === assets || item === logItem
  editor.classList.toggle('has-scene', drawn)
  if (!drawn) return showFields(editor, item)
  const piece = pieces.get(item)
  piece.view ||= item.actors
    ? createSceneView(item, { select: inspect, changed: actorChanged, finished: recordStep, remove: removeActor, depthChanged: showDimensions })
    : item.id ? createActorView(item)
    : createAssetsView(projectItems.filter(isAsset), { choose: inspect, changed: assetsChanged, depthChanged: showDimensions })
  if (piece.view.root.parentNode !== editor) editor.replaceChildren(piece.view.root)
  refreshStage()
}

// A main Actor alone, with its starting values. Its place is up to each scene, so it has no arrows here.
function createActorView(actor) {
  const view = createSceneView({ actors: [actor] }, { select() {}, changed() {}, depthChanged: showDimensions, depth: 1, lit: true })
  return { ...view, refresh: () => view.refresh(null) }
}

// Browsers limit how many WebGL pictures exist at once.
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
  if (actor === selected) showFields(find('#inspector'), actor)
  refreshStage()
  checkSaved()
}

function inspect(item) {
  selected = item
  for (const [entry, piece] of pieces) {
    piece.button?.setAttribute('aria-pressed', entry === selected)
  }
  showFields(find('#inspector'), item)
  find('#open-item').hidden = !item
  refreshStage()
}

function isDelete(event) {
  return event.key === 'Delete' && !event.repeat && !event.ctrlKey && !event.altKey && !event.metaKey && !event.shiftKey
}

// Takes a placed Actor out of its scene. A main object is never removed.
function removeActor(actor) {
  const scene = projectItems.find(item => item.actors?.includes(actor))
  if (!scene) return
  const wasFocused = pieces.get(actor).button === document.activeElement
  scene.actors.splice(scene.actors.indexOf(actor), 1)
  recordStep(actor)
  inspect(scene)
  forgetActor(actor)
  if (wasFocused) pieces.get(scene).button.focus()
  checkSaved()
}

function forgetActor(actor) {
  if (opened.includes(actor)) closeTab(actor)
  pieces.get(actor).button.remove()
  pieces.delete(actor)
}

// Project lists the same items as the data, in the same order.
function matchTree() {
  const listed = new Set(projectItems.flatMap(item => [item, ...item.actors || []]))
  for (const [item, { button }] of [...pieces]) {
    if (button && !listed.has(item)) forgetActor(item)
  }
  for (const group of find('#tree').children) {
    let last = group.querySelector('summary')
    for (const item of listed) {
      const title = item.main ? 'Scenes' : item.group
      if (title !== group.dataset.title) continue
      if (!pieces.has(item)) addToTree(item, group, !!item.main)
      const { button } = pieces.get(item)
      if (last.nextSibling !== button) last.after(button)
      last = button
    }
  }
}

// The name without its number, then the first number that is free.
function freeName(name, others) {
  const base = name.replace(/ \d+$/, '')
  let number = 1
  while (others.some(other => other.name === `${base} ${number}`)) number++
  return `${base} ${number}`
}

function addActor(scene, actor, index = scene.actors.length) {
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
  const word = asset.file.split('/').pop().replace(/\.glb$/i, '')
  const start = word.replace(/[^a-zA-Z0-9_-]+/g, '-').replace(/^-+|-+$/g, '') || 'actor'
  const taken = new Set(projectItems.filter(item => item.id).map(item => item.id.toLowerCase()))
  let id = start
  for (let number = 2; taken.has(id.toLowerCase()); number++) id = `${start}-${number}`
  return createMain(id, word[0].toUpperCase() + word.slice(1), asset.file, asset.shape)
}

// The copy goes beside the Actor, touching it, so pressing again builds a row.
function duplicateActor(actor) {
  const scene = projectItems.find(item => item.actors?.includes(actor))
  if (!scene || pieces.get(active)?.view?.isDragging?.()) return
  const { button } = pieces.get(actor)
  const wasFocused = button === document.activeElement
  if (document.activeElement.matches('#inspector input, #editor input')) document.activeElement.blur()
  const { corners } = placementFrom(actor)
  const sizes = axisNames.map((_, i) => Math.max(...corners.map(corner => corner[i])) - Math.min(...corners.map(corner => corner[i])))
  const i = Math.max(0, sizes.findIndex(size => size > .001))
  const key = `position.${axisNames[i]}`
  const values = { ...actor.values, [key]: Number((actor.values[key] + sizes[i]).toFixed(4)) }
  const copy = { name: freeName(actor.name, scene.actors), main: actor.main, values }
  addActor(scene, copy, scene.actors.indexOf(actor) + 1)
  if (wasFocused) pieces.get(copy).button.focus()
}

// Carrying an Actor or a model from Project to Stage. A mouse starts by moving, a finger by staying still,
// because a finger that moves scrolls the list.
let carried = null

function startCarrying(item, event) {
  if (loading || carried || event.button || !(item.id || isAsset(item))) return
  const button = event.currentTarget
  const start = { clientX: event.clientX, clientY: event.clientY }
  const touch = event.pointerType === 'touch'
  const carry = carried = { on: false, at: start }
  const stop = new AbortController()
  const listen = (target, type, work, options) => target.addEventListener(type, work, { signal: stop.signal, ...options })
  const waiting = touch && setTimeout(pickUp, 350)

  function pickUp() {
    const main = item.id ? item : mainFor(item)
    Object.assign(carry, { on: true, main, actor: { main: main.id, values: {}, shape: main.shape } })
    // Until the main Actor is in the project, the one on its way holds its values.
    if (!projectItems.includes(main)) carry.actor.values = { ...main.values }
    carry.tag = element('div', main.name)
    carry.tag.className = 'carried'
    document.body.append(carry.tag)
    document.body.classList.add('carrying')
    if (touch) showZone('stage')
    move(carry.at)
  }

  function move(at) {
    carry.at = at
    const bounds = find('#editor').getBoundingClientRect()
    const stage = find('#stage').getBoundingClientRect()
    const inside = ({ left, right, top, bottom }) => at.clientX >= left && at.clientX < right && at.clientY >= top && at.clientY < bottom
    if (inside(stage)) bringScene()
    const view = active?.actors && inside(find('#editor').hidden ? stage : bounds) ? pieces.get(active).view : null
    if (carry.view && carry.view !== view) carry.view.hideGuest()
    carry.view = view
    carry.position = view?.showGuest(carry.actor, at)
    carry.tag.hidden = !!carry.position
    carry.tag.style.transform = `translate(${at.clientX + 12}px, ${at.clientY + 12}px)`
  }

  function finish(drop) {
    clearTimeout(waiting)
    stop.abort()
    carried = null
    if (!carry.on) return
    carry.tag.remove()
    document.body.classList.remove('carrying')
    carry.view?.hideGuest()
    if (!drop || !carry.position) return
    const { main, position } = carry
    if (!projectItems.includes(main)) projectItems.splice(projectItems.findLastIndex(other => other.id || isAsset(other)) + 1, 0, main)
    const values = Object.fromEntries(axisNames.map((axis, i) => [`position.${axis}`, position[i]]))
    addActor(active, { name: freeName(main.name, active.actors), main: main.id, values })
    carry.view.focus()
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
  openItem(opened.findLast(item => item.actors) || project.firstScene)
}

// Direction is -1 to undo and 1 to redo.
function undoOrRedo(direction) {
  if (!project || pieces.get(active)?.view?.isDragging?.()) return
  // Leaving the field finishes what was being changed in it, which makes that a step too.
  if (document.activeElement.matches('#inspector input, #editor input')) document.activeElement.blur()
  recordStep(selected)
  const item = moveInHistory(direction)
  if (!item) return
  selected = item
  matchTree()
  for (const entry of pieces.keys()) if (pieces.get(entry).button) showName(entry)
  inspect(item)
  if (active && !pieces.get(active).view) showInStage(active)
  checkSaved()
}


function addToTree(item, group, nested) {
  const button = element('button', item.name)
  pieces.set(item, { button })
  button.classList.toggle('nested', nested)
  button.onclick = () => {
    inspect(item)
    if (narrow.matches) showZone('vision')
  }
  button.ondblclick = () => openItem(item)
  button.onkeydown = event => {
    if (event.key === 'Enter') {
      event.preventDefault()
      openItem(item)
    }
    if (isDelete(event) && selected === item) removeActor(item)
  }
  button.onpointerdown = event => startCarrying(item, event)
  group.append(button)
}

// While a project loads, only the log and its tab react.
function blockWorkspace(blocked) {
  const tabs = opened.filter(item => item !== logItem).map(item => pieces.get(item).tab)
  const zones = [...workspace.children].filter(zone => zone.id !== 'stage')
  for (const part of [find('header'), find('.stage-head'), ...zones, ...tabs]) part.inert = blocked
}

function startLoading() {
  cameFrom = active
  if (!pieces.has(logItem)) pieces.set(logItem, { view: createLogView() })
  const { view } = pieces.get(logItem)
  loading = pieces.get(logItem).log = view.startOver()
  openItem(logItem)
  blockWorkspace(true)
  view.root.focus()
  return loading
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

// Replaces everything but the log with a project that loadProject has already checked.
function showProject(loaded) {
  // Closed tabs included.
  for (const [item, { view }] of pieces) {
    if (view && item !== logItem) freePictures(view)
  }
  const logPiece = pieces.get(logItem)
  selected = null
  opened.splice(0, opened.length, logItem)
  pieces.clear()
  pieces.set(logItem, logPiece)
  pieces.set(assets, {})
  find('#tabs').replaceChildren(logPiece.tab)
  find('#tree').replaceChildren()

  project = loaded
  projectItems = project.items
  project.keptText = everyText()
  find('#project-name').textContent = project.name
  for (const title of ['Assets', 'Actors', 'Scenes']) {
    const group = document.createElement('details')
    group.open = true
    group.dataset.title = title
    const summary = element('summary', title === assets.name ? '' : title)
    if (title === assets.name) {
      // The name opens Assets. The sign beside it still folds the list.
      const name = element('button', title)
      name.onclick = event => {
        event.preventDefault()
        openItem(assets)
        pieces.get(assets).view.open(null)
      }
      summary.append(name)
    }
    group.append(summary)
    find('#tree').append(group)
  }
  matchTree()
  workspace.classList.add('has-project')
  startHistory()
  inspect(project.firstScene)
  showSaved()
}

// Save can be used while the project differs from its saved copy. An example has none until the first save.
const saveButton = find('#save-project')
const everyText = () => Object.values(projectTexts(project)).join('')
let saving = false

// A name counts from when its field is left.
function finishField() {
  const field = document.activeElement
  if (!field.matches('#inspector input, #editor input')) return
  field.blur()
  field.focus()
}

// Whether closing the project now would lose something. An example nobody changed has nothing to lose.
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
  saveButton.disabled = saving || !!project.savedId && !hasUnsaved()
}

// A drag changes values many times a second, and looking once after it is enough.
function checkSaved() {
  clearTimeout(checking)
  checking = setTimeout(showSaved, 150)
}

// Answers whether the project is safely kept.
async function saveProject() {
  closeMenus()
  if (!project || saving || loading) return false
  finishField()
  const saved = project
  const text = everyText()
  if (saved.savedId && saved.keptText === text) return true
  saving = true
  let kept = false
  showSaved()
  const { view, log } = pieces.get(logItem)
  try {
    const encoder = new TextEncoder()
    const texts = Object.entries(projectTexts(saved)).map(([path, words]) => [path, encoder.encode(words)])
    const id = saved.savedId || Date.now().toString(36) + Math.random().toString(36).slice(2)
    await saveFiles(id, saved.name, { ...saved.models, ...Object.fromEntries(texts) })
    saved.savedId = id
    saved.keptText = text
    kept = true
    log.say('project saved')
  } catch (error) {
    log.say(error.message, true)
    log.say('project not saved', true)
    if (!loading) openItem(logItem)
    view.follow()
  }
  saving = false
  showSaved()
  listSaved()
  return kept
}
saveButton.onclick = saveProject
find('#open-item').onclick = () => openItem(selected)

// The 2D | 3D toggle appears only when the open tab can be seen both ways.
const dimensions = find('#dimensions')
function showDimensions() {
  const view = active && pieces.get(active).view
  dimensions.hidden = (view?.getDepth?.() ?? null) === null
  if (dimensions.hidden) return
  for (const button of dimensions.children) {
    button.setAttribute('aria-pressed', Number(button.dataset.depth) === view.getDepth())
  }
}
for (const button of dimensions.children) {
  button.onclick = () => pieces.get(active).view.setDepth(Number(button.dataset.depth))
}

function activate(item) {
  active = item
  find('#lobby').hidden = !!item
  find('#tabs').hidden = find('#editor').hidden = !item
  for (const entry of opened) {
    pieces.get(entry).tab.classList.toggle('active', entry === item)
    pieces.get(entry).tab.firstChild.setAttribute('aria-pressed', entry === item)
  }
  if (item) {
    showInStage(item)
    pieces.get(item).tab.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  } else find('#editor').replaceChildren()
  showDimensions()
}
function closeTab(item) {
  const index = opened.indexOf(item)
  opened.splice(index, 1)
  pieces.get(item).tab.remove()
  pieces.get(item).tab = null
  if (item.id) { // Each open main Actor has pictures of its own.
    freePictures(pieces.get(item).view)
    pieces.get(item).view = null
  }
  if (active === item) activate(opened[index] || opened[index - 1] || null)
}
function openItem(item) {
  if (!item) return
  if (isAsset(item)) {
    openItem(assets)
    pieces.get(assets).view.open(item)
    return
  }
  showZone('stage')
  if (!opened.includes(item)) {
    opened.push(item)
    pieces.get(item).tab = document.createElement('div')
    const title = element('button', item.name)
    title.onclick = () => activate(item)
    const close = element('button', '×')
    close.setAttribute('aria-label', 'Close ' + item.name)
    close.onclick = () => item === logItem && loading ? giveUp() : closeTab(item)
    pieces.get(item).tab.append(title, close)
    find('#tabs').append(pieces.get(item).tab)
  }
  activate(item)
}

// Reserve enough room for Stage even when both panels are expanded.
const widths = [210, 252]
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
// Pointer, touch and arrow keys, for every divider. Direction is -1 when moving right makes the side smaller.
function moveWith(divider, direction, size, resize) {
  divider.onpointerdown = event => {
    event.preventDefault()
    divider.setPointerCapture(event.pointerId)
    const start = size()
    divider.onpointermove = move => resize(start + direction * (move.clientX - event.clientX))
  }
  divider.onlostpointercapture = () => { divider.onpointermove = null }
  divider.onkeydown = event => {
    if (!['ArrowLeft', 'ArrowRight'].includes(event.key)) return
    event.preventDefault()
    resize(size() + direction * (event.key === 'ArrowRight' ? 10 : -10))
  }
}
dividers.forEach((divider, i) => {
  moveWith(divider, i ? -1 : 1, () => widths[i], width => resizePane(i, width))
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
window.addEventListener('resize', fitWorkspace)
fitWorkspace()

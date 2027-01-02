// The Project bar. PROJECT, on top, is one tree with everything the project is made of. SCENE, below, lists what is placed in
// the open scene. A branch of the tree holds items, or more branches, as deep as needed.
const keptFolds = rememberedByProject('granular-folds')
const keptScroll = rememberedByProject('granular-scroll')
const tree = find('#tree')
const placedList = find('#placed')
let folded = new Set() // Names of branches, such as Assets/Models.
let folds = new Map()

// Each kind of file has its branch in Assets, shown when there is one. Open is what its name does.
const assetKinds = [
  { name: 'Models', has: ({ file }) => /\.glb$/i.test(file), open: () => openModels() }
]
const assetPath = asset => `Assets/${assetKinds.find(({ has }) => has(asset)).name}`

// What the tree shows now: { path, name, add, open, branches or items }. Add is for the + and open for a name that does more than fold.
function projectTree() {
  const of = group => projectItems.filter(item => item.group === group)
  return [
    {
      path: 'Assets', name: 'Assets', add: ['Import files', () => find('#import').click()],
      branches: assetKinds.map(({ name, has, open }) => ({ path: `Assets/${name}`, name, open, items: of('Assets').filter(has) })).filter(({ items }) => items.length)
    },
    { path: 'Actors', name: 'Actors', add: ['New Actor', chooseActor], items: of('Actors') },
    { path: 'Logic', name: 'Logic', add: ['New box', newBox], items: project.logic.map(({ id }) => boxItem(id)) },
    { path: 'Scenes', name: 'Scenes', add: ['New Scene', newScene], items: of('Scenes') }
  ]
}

// An edit replaces a box, so the tree and Vision keep one of these instead, which finds the box by its ID.
let boxItems = new Map()
const boxOf = id => project.logic.find(box => box.id === id)
function boxItem(id) {
  if (!boxItems.has(id)) {
    boxItems.set(id, {
      group: 'Logic', box: id, values: {},
      get name() { return boxOf(id)?.name },
      set name(name) { project.logic = project.logic.map(box => box.id === id ? { ...box, name } : box) }
    })
  }
  return boxItems.get(id)
}

// Folding

function loadFolds({ savedId }) {
  const kept = keptFolds.of(savedId)
  folded = new Set(Array.isArray(kept) ? kept.filter(name => typeof name === 'string') : [])
  folds = new Map()
  boxItems = new Map()
}
function writeFolds() {
  if (project?.savedId) keptFolds.keep(project.savedId, [...folded])
}
function setFolded(path, on) {
  if (folded.has(path) === on) return
  if (on) folded.add(path)
  else folded.delete(path)
  folds.get(path)?.show()
  writeFolds()
}

// A heading with an arrow, and what is under it. Every branch is one of these.
function createFold({ path, name, add, open }) {
  const root = element('div', '')
  const head = element('div', '')
  const body = element('div', '')
  const arrow = element('button', '')
  const title = open ? element('button', name) : arrow
  const count = element('span', '')
  root.className = 'fold'
  head.className = 'fold-head'
  body.className = 'fold-body'
  count.className = 'fold-count'
  body.style.setProperty('--depth', path.split('/').length)
  arrow.className = 'fold-arrow'
  arrow.innerHTML = '<svg aria-hidden="true" viewBox="0 0 24 24"><path d="m6 9 6 6 6-6"/></svg>'
  head.append(arrow)
  if (open) {
    arrow.setAttribute('aria-label', `Fold ${name}`)
    arrow.tabIndex = -1 // Left and Right do the same on the name.
    title.onclick = open
    head.append(title)
  } else arrow.append(name)
  title.classList.add('stop', 'fold-title')
  title.append(count)
  if (add) {
    const button = element('button', '+')
    button.className = 'fold-add'
    button.title = add[0]
    button.setAttribute('aria-label', add[0])
    button.onclick = () => add[1](button)
    head.append(button)
  }
  root.append(head, body)

  function show() {
    body.hidden = folded.has(path)
    arrow.setAttribute('aria-expanded', !body.hidden)
  }
  arrow.onclick = () => setFolded(path, !folded.has(path))
  const fold = { path, root, body, title, count, show }
  folds.set(path, fold)
  show()
  return fold
}

// The tree lists the same items as the data, in the same order.
function matchTree() {
  const branches = projectTree()
  const listed = new Set([...projectItems.flatMap(item => [item, ...item.actors || []]), ...project.logic.map(({ id }) => boxItem(id))])
  for (const [item, { button }] of [...pieces]) {
    if (button && !listed.has(item)) forgetItem(item)
  }
  for (const item of listed) if (!pieces.has(item)) addToTree(item)

  function rowOf(branch) {
    const fold = folds.get(branch.path) || createFold(branch)
    const rows = branch.branches ? branch.branches.map(rowOf) : branch.items.map(item => pieces.get(item).row)
    matchRows(fold.body, rows)
    const total = ({ branches, items }) => branches ? branches.reduce((sum, inner) => sum + total(inner), 0) : items.length
    fold.count.textContent = total(branch) || ''
    return fold.root
  }
  matchRows(tree, branches.map(rowOf))
  showPlaced()
  if (!projectItems.some(isAsset) && opened.includes(assets)) closeTab(assets)
}

// Puts a list's rows in order, moving only the ones that are out of place. The focused one stays focused.
function matchRows(body, rows) {
  for (const row of [...body.children]) if (!rows.includes(row)) row.remove()
  for (const [index, row] of rows.entries()) {
    if (body.children[index] !== row) body.insertBefore(row, body.children[index] || null)
  }
}

function addToTree(item) {
  const button = element('button', '')
  const row = element('div', '')
  const piece = { button, row }
  pieces.set(item, piece)
  row.className = 'item'
  button.className = 'stop'
  button.walkTo = () => inspect(item)
  row.append(button)
  if (item.main) {
    piece.marks = Object.fromEntries(Object.keys(actorMarks).map(key => {
      const mark = element('button', '')
      mark.className = 'mark'
      mark.innerHTML = '<svg aria-hidden="true"><use/></svg>'
      mark.onclick = () => toggleMark(item, key)
      return [key, mark]
    }))
    row.append(...Object.values(piece.marks))
  }
  showName(item)
  // On narrow screens Vision takes Project's place, so a double click can't happen. A scene opens at once there,
  // and anything else when it is already selected.
  button.onclick = () => {
    const again = selected === item
    inspect(item)
    if (!narrow.matches) return
    if (item.actors || again) openItem(item)
    else showZone('vision')
  }
  button.ondblclick = () => openItem(item)
  button.onkeydown = event => {
    if (event.key === 'Enter') {
      event.preventDefault()
      openItem(item)
    }
    if (isDelete(event) && selected === item) removeItem(item)
  }
  letCarry(item, button)
  giveMenu(row, () => itemMenu(item))
}

// Unfolds what an item is under, unless the folds stay, and brings it into sight.
function reveal(item, keepFolds) {
  if (!item) return
  if (!item.main && !keepFolds) {
    const parts = (isAsset(item) ? assetPath(item) : item.group).split('/')
    parts.forEach((_, i) => setFolded(parts.slice(0, i + 1).join('/'), false))
  }
  const row = pieces.get(item)?.row
  if (row?.isConnected && !row.contains(document.activeElement)) row.scrollIntoView({ block: 'nearest' })
}

// SCENE follows the tab in front. A scene's logic tab counts as the scene.
let placedScene = null
let placedScroll = new Map() // By scene.
const openScene = () => sceneOf(active)?.actors ? sceneOf(active) : null
function showPlaced() {
  const scene = openScene()
  const changed = scene !== placedScene
  placedScene = scene
  find('#scene').classList.toggle('none', !scene)
  find('#scene-name').textContent = find('#scene-name').title = scene?.name || ''
  matchRows(placedList, (scene?.actors || []).map(actor => pieces.get(actor).row))
  if (changed && scene) placedList.scrollTop = placedScroll.get(scene) || 0
}

// Where both lists are scrolled to, for saved projects. A list that isn't on screen can't scroll, so that waits until Project shows.
let scrollWaiting = null
let treeScroll = null
function loadScroll({ savedId, items }) {
  const { tree, scenes } = keptScroll.of(savedId) || {}
  treeScroll = Number(tree) || 0
  placedScene = null
  placedScroll = new Map(items.filter(item => item.actors && scenes?.[item.fileName] > 0).map(scene => [scene, scenes[scene.fileName]]))
}
function restoreScroll() {
  if (!tree.clientHeight || !project) return
  if (treeScroll !== null) tree.scrollTop = treeScroll
  treeScroll = null
  if (placedScene) placedList.scrollTop = placedScroll.get(placedScene) || 0
}
function writeScroll() {
  clearTimeout(scrollWaiting)
  scrollWaiting = null
  if (!project?.savedId) return
  const scenes = projectItems.filter(item => placedScroll.get(item)).map(scene => [scene.fileName, placedScroll.get(scene)])
  keptScroll.keep(project.savedId, { tree: treeScroll ?? tree.scrollTop, scenes: Object.fromEntries(scenes) })
}
for (const list of [tree, placedList]) {
  list.onscroll = () => {
    if (!project || !list.clientHeight) return
    if (list === placedList && placedScene) placedScroll.set(placedScene, list.scrollTop)
    clearTimeout(scrollWaiting)
    scrollWaiting = setTimeout(writeScroll, 300)
  }
}
window.addEventListener('pagehide', () => { if (scrollWaiting) writeScroll() })

// The arrow keys walk a list, and select what they reach. Left and Right fold, or go out to the heading and in again.
for (const list of [tree, placedList]) {
  list.onkeydown = event => {
    if (event.ctrlKey || event.altKey || event.metaKey || event.shiftKey) return
    const here = event.target.closest('.item, .fold-head')?.querySelector('.stop')
    const turn = { ArrowUp: -1, ArrowDown: 1 }[event.key]
    const side = { ArrowLeft: -1, ArrowRight: 1 }[event.key]
    if (!here || !turn && !side) return
    event.preventDefault()
    const stops = [...list.querySelectorAll('.stop')].filter(stop => !stop.closest('[hidden]'))
    const go = stop => {
      if (!stop) return
      stop.focus()
      stop.walkTo?.()
    }
    const next = stops[stops.indexOf(here) + (turn || 1)]
    if (turn) return go(next)
    const fold = [...folds.values()].find(({ title }) => title === here)
    if (fold && folded.has(fold.path) === (side > 0)) return setFolded(fold.path, side < 0)
    if (side < 0) go(here.closest('.fold-body')?.parentNode.querySelector('.stop'))
    else if (fold?.body.contains(next)) go(next)
  }
}

// The division between the two, as a share of the height.
const sceneDivider = find('#scene-divider')
let sceneShare = 40
function shareScene(percent) {
  if (!Number.isFinite(percent)) return
  sceneShare = Math.max(12, Math.min(85, percent))
  workspace.style.setProperty('--scene', sceneShare + '%')
  sceneDivider.setAttribute('aria-valuemin', 12)
  sceneDivider.setAttribute('aria-valuemax', 85)
  sceneDivider.setAttribute('aria-valuenow', Math.round(sceneShare))
}
moveWith(sceneDivider, -1, () => find('#scene').offsetHeight, height => {
  shareScene(height / sceneDivider.parentNode.clientHeight * 100)
  try { localStorage.setItem('granular-scene-height', sceneShare) } catch {} // Some browsers block storage. The division still moves.
}, true)
shareScene(sceneShare)
try { shareScene(parseFloat(localStorage.getItem('granular-scene-height'))) } catch {}

// What + does

function chooseActor(button) {
  const kinds = [shapeChoices, lightChoices, cameraChoices, modelChoices].flatMap(choices => choices(makeActor))
  showChoices(button, [['None', () => makeActor()], ...kinds])
}

function newScene() {
  const scene = { group: 'Scenes', fileName: freeFileName('scene', item => item.actors), name: unusedName('Scene', 'Scenes'), values: {}, actors: [], step: newStep() }
  addItem(scene)
  openItem(scene)
}

// The same as + in a scene's logic, which also adds the box to its Step. Without any scene, the box waits in the tree.
function newBox() {
  const scene = sceneAtHand()
  if (scene) {
    bringLogic(scene).addBox()
    return reveal(selected) // It was asked for in Project, so it shows there.
  }
  const id = nextLogicId(project.logic)
  project.logic = [...project.logic, { id, name: unusedBoxName('Box'), x: 0, y: 0, blocks: [] }]
  matchTree()
  recordStep(boxItem(id))
  inspect(boxItem(id))
  if (narrow.matches) showZone('vision')
  find('#inspector input').select()
  checkSaved()
}

const removeButton = find('#remove')
function showRemove() {
  const label = selected ? `Delete ${fullName(selected)}` : 'Delete'
  removeButton.disabled = !selected
  removeButton.title = label
  removeButton.setAttribute('aria-label', label)
}
removeButton.onclick = () => removeItem(selected)

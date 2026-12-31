// Selection and open documents are independent.
const workspace = find('#workspace')
// The interface pieces that belong to an item: its button, its tab and its picture.
const pieces = new Map()
// The Gallery is a place in Stage, not part of the project's data. It shows every main object.
const gallery = { name: 'Gallery' }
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

function showFields(target, item) {
  target.replaceChildren()
  if (!item) return
  function heading(text) {
    const title = element('div', text)
    title.className = 'caption'
    title.title = text
    target.append(title)
  }
  function addRow(tag, label, value, meaning) {
    const row = element(tag, '')
    row.className = 'row'
    const name = element('span', label)
    name.title = label
    const cell = element('span', '')
    cell.append(value)
    if (meaning) cell.append(sharedMark(meaning))
    row.append(name, cell)
    target.append(row)
  }
  function field(label, object, key, meaning) {
    const input = document.createElement('input')
    input.type = key === 'Color' ? 'color' : typeof object[key] === 'number' ? 'number' : 'text'
    input.step = 'any'
    input.value = object[key]
    if (key === 'Width' || key === 'Height') input.min = 0
    input.onchange = () => {
      const value = input.value.trim()
      if (value && input.validity.valid) object[key] = input.type === 'number' ? Number(value) : value
      input.value = object[key]
      pieces.get(item).button.textContent = item.name
      if (pieces.get(item).tab) {
        pieces.get(item).tab.firstChild.textContent = item.name
        pieces.get(item).tab.lastChild.setAttribute('aria-label', 'Close ' + item.name)
      }
      if (active === selected && item === active) {
        if (target === find('#editor')) showFields(find('#inspector'), item)
        else showInStage(item)
      }
      refreshStage()
    }
    if (input.type === 'color') input.oninput = input.onchange // Show the color while it is being picked.
    addRow('label', label, input, meaning)
  }
  // A value that comes from the main object is shown here and changed there.
  function given(key, value, main) {
    const shown = element('span', value)
    shown.className = 'given'
    shown.title = value
    if (key === 'Color') {
      const swatch = document.createElement('i')
      swatch.style.background = value
      shown.prepend(swatch)
    }
    addRow('div', key, shown, 'From ' + main.name)
  }
  heading(item.group)
  field('Name', item, 'name')
  if (item.section) heading(item.section)
  for (const key of Object.keys(item.values)) {
    const following = item.id ? followersOf(item, key).length : 0
    field(key, item.values, key, following && `Changes ${following} of ${referencesTo(item).length} references`)
  }
  const main = mainOf(item)
  if (!main) return
  const go = element('button', `From ${main.name} →`)
  go.className = 'caption'
  go.title = `Go to ${main.name} in Gallery`
  go.onclick = () => {
    inspect(main)
    openItem(main)
  }
  target.append(go)
  for (const key of Object.keys(main.values)) {
    if (!Object.hasOwn(item.values, key)) given(key, main.values[key], main)
  }
}

function showWholeScene() {
  pieces.get(active)?.view?.showAll?.()
}

function refreshStage() {
  if (!active) return
  const view = pieces.get(active).view
  if (view) view.refresh(selected)
  else if (selected?.id && mainOf(active) === selected) showFields(find('#editor'), active)
}
// A scene shows its actors and the Gallery shows main objects. Everything else still shows its fields.
function showInStage(item) {
  const editor = find('#editor')
  const drawn = !!item.actors || item === gallery
  editor.classList.toggle('has-scene', drawn)
  if (!drawn) return showFields(editor, item)
  const piece = pieces.get(item)
  piece.view ||= item.actors
    ? createSceneView(item, { select: inspect, changed: actorChanged, depthChanged: showDimensions })
    : createGalleryView(projectItems.filter(other => other.id), chooseInGallery)
  if (piece.view.root.parentNode !== editor) editor.replaceChildren(piece.view.root)
  refreshStage()
}

function actorChanged(actor) {
  if (actor === selected) showFields(find('#inspector'), actor)
  refreshStage()
}

function chooseInGallery(main) {
  inspect(main)
  if (narrow.matches) showZone('vision')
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
  }
  group.append(button)
}

// Replaces whatever is open with a project that loadProject has already checked.
function showProject(project) {
  // Browsers limit how many WebGL pictures exist at once, so free the old project's, closed tabs included.
  for (const { view } of pieces.values()) {
    if (!view) continue
    for (const canvas of view.root.querySelectorAll('canvas')) {
      const gl = canvas.getContext('webgl2')
      gl?.getExtension('WEBGL_lose_context')?.loseContext()
    }
  }
  active = null
  selected = null
  opened.length = 0
  pieces.clear()
  pieces.set(gallery, {})
  find('#tabs').replaceChildren()
  find('#editor').replaceChildren()
  find('#tree').replaceChildren()

  projectItems = project.items
  find('#project .caption').textContent = project.name
  const groups = new Map()
  for (const item of projectItems) {
    if (!groups.has(item.group)) {
      const group = document.createElement('details')
      group.open = true
      group.append(element('summary', item.group))
      groups.set(item.group, group)
      find('#tree').append(group)
    }
    const group = groups.get(item.group)
    addToTree(item, group, false)
    for (const actor of item.actors || []) addToTree(actor, group, true)
  }
  workspace.classList.add('has-project')
  inspect(project.firstScene)
  openItem(project.firstScene)
}
find('#open-item').onclick = () => openItem(selected)

// The 2D | 3D toggle appears only when the open tab can be seen both ways.
const dimensions = find('#dimensions')
function showDimensions() {
  const view = active && pieces.get(active).view
  dimensions.hidden = !view?.setDepth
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
function openItem(item) {
  if (!item) return
  if (item.id) item = gallery // A main object is seen in the Gallery.
  showZone('stage')
  if (!opened.includes(item)) {
    opened.push(item)
    pieces.get(item).tab = document.createElement('div')
    const title = element('button', item.name)
    title.onclick = () => activate(item)
    const close = element('button', '×')
    close.setAttribute('aria-label', 'Close ' + item.name)
    close.onclick = () => {
      const index = opened.indexOf(item)
      opened.splice(index, 1)
      pieces.get(item).tab.remove()
      pieces.get(item).tab = null
      if (active === item) activate(opened[index] || opened[index - 1] || null)
    }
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

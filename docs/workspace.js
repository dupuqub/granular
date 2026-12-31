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
    target.append(title)
  }
  function field(label, object, key) {
    const row = element('label', label)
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
    row.append(input)
    const fields = element('div', '')
    fields.className = 'fields'
    fields.append(row)
    target.append(fields)
    return fields
  }
  // A value that comes from the main object is shown here and changed there.
  function given(key, value) {
    const row = element('label', key)
    const shown = element('span', value)
    shown.className = 'given'
    if (key === 'Color') {
      const swatch = document.createElement('i')
      swatch.style.background = value
      shown.prepend(swatch)
    }
    row.append(shown)
    const fields = element('div', '')
    fields.className = 'fields'
    fields.append(row)
    target.append(fields)
  }
  heading(item.group)
  field('Name', item, 'name')
  if (item.section) heading(item.section)
  for (const key of Object.keys(item.values)) {
    const fields = field(key, item.values, key)
    if (item.id) {
      const total = referencesTo(item).length
      const following = followersOf(item, key).length
      fields.append(element('small', following ? `Changes ${following} of ${total} references` : `Changes none: all ${total} have their own`))
    }
  }
  const main = mainOf(item)
  if (!main) return
  heading('From ' + main.name)
  for (const key of Object.keys(main.values)) {
    if (!Object.hasOwn(item.values, key)) given(key, main.values[key])
  }
  const go = element('button', `Go to ${main.name} in Gallery →`)
  go.className = 'go-main'
  go.onclick = () => {
    inspect(main)
    openItem(main)
  }
  target.append(go)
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
dividers.forEach((divider, i) => {
  const direction = i ? -1 : 1
  divider.onpointerdown = event => {
    event.preventDefault()
    divider.setPointerCapture(event.pointerId)
    const start = widths[i]
    divider.onpointermove = move => resizePane(i, start + direction * (move.clientX - event.clientX))
  }
  divider.onlostpointercapture = () => { divider.onpointermove = null }
  divider.onkeydown = event => {
    if (!['ArrowLeft', 'ArrowRight'].includes(event.key)) return
    event.preventDefault()
    resizePane(i, widths[i] + direction * (event.key === 'ArrowRight' ? 10 : -10))
  }
})
function fitWorkspace() {
  if (!narrow.matches) widths.forEach((width, i) => resizePane(i, width))
}
window.addEventListener('resize', fitWorkspace)
fitWorkspace()

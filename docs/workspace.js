// UI sample only. Selection and open documents are independent.
const workspace = document.querySelector('#workspace')
// Everything Project lists, with a scene's actors right after it.
const allItems = projectItems.flatMap(item => [item, ...(item.actors || [])])
// The interface pieces that belong to an item: its button, its tab and its picture.
const pieces = new Map(allItems.map(item => [item, {}]))
let selected = projectItems[0]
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
  function heading(text) {
    const title = element('div', text)
    title.className = 'caption'
    target.append(title)
  }
  function field(label, object, key) {
    const row = element('label', label)
    const input = document.createElement('input')
    input.type = typeof object[key] === 'number' ? 'number' : 'text'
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
      refreshScene()
    }
    row.append(input)
    const fields = element('div', '')
    fields.className = 'fields'
    fields.append(row)
    target.append(fields)
  }
  heading(item.group)
  field('Name', item, 'name')
  if (item.section) heading(item.section)
  for (const key of Object.keys(item.values)) field(key, item.values, key)
}

function refreshScene() {
  if (active?.actors) pieces.get(active).view.refresh(selected)
}
// A scene shows its actors. Everything else still shows its fields.
function showInStage(item) {
  const editor = find('#editor')
  editor.classList.toggle('has-scene', !!item.actors)
  if (!item.actors) return showFields(editor, item)
  pieces.get(item).view ||= createSceneView(item)
  if (pieces.get(item).view.root.parentNode !== editor) editor.replaceChildren(pieces.get(item).view.root)
  refreshScene()
}

function inspect(item) {
  selected = item
  for (const entry of allItems) pieces.get(entry).button.setAttribute('aria-pressed', entry === selected)
  showFields(find('#inspector'), item)
  refreshScene()
}
const groups = new Map()
function addToTree(item, groupName, nested) {
  if (!groups.has(groupName)) {
    const group = document.createElement('details')
    group.open = true
    group.append(element('summary', groupName))
    groups.set(groupName, group)
    find('#tree').append(group)
  }
  const button = element('button', item.name)
  pieces.get(item).button = button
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
  groups.get(groupName).append(button)
}
for (const item of projectItems) {
  addToTree(item, item.group, false)
  for (const actor of item.actors || []) addToTree(actor, item.group, true)
}
inspect(selected)
find('#open-item').onclick = () => openItem(selected)

function activate(item) {
  active = item
  find('#lobby').hidden = !!item
  find('#tabs').hidden = find('#editor').hidden = !item
  find('#count').hidden = !!item
  for (const entry of opened) {
    pieces.get(entry).tab.classList.toggle('active', entry === item)
    pieces.get(entry).tab.firstChild.setAttribute('aria-pressed', entry === item)
  }
  if (item) {
    showInStage(item)
    pieces.get(item).tab.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  } else find('#editor').replaceChildren()
}
function openItem(item) {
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

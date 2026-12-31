// UI sample only. Selection and open documents are independent.
const workspace = document.querySelector('#workspace')
const projectItems = [
  { group: 'Scenes', name: 'Test room', section: 'Dimensions', values: { Width: 1280, Height: 720 } },
  { group: 'Actors', name: 'Player', section: 'Variables', values: { Speed: 240, JumpForce: 420, Health: 3 } },
  { group: 'Actors', name: 'Moving wall', section: 'Variables', values: { Speed: 60, Travel: 180 } },
  { group: 'Art', name: 'Wall tile', section: 'Pixels', values: { Width: 32, Height: 32 } },
  { group: 'Sounds', name: 'Jump', section: 'Playback', values: { Volume: 80, Pitch: 1 } }
]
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
    input.onchange = () => {
      const value = input.value.trim()
      if (value) object[key] = input.type === 'number' ? Number(value) : value
      input.value = object[key]
      item.button.textContent = item.name
      if (item.tab) {
        item.tab.firstChild.textContent = item.name
        item.tab.lastChild.setAttribute('aria-label', 'Close ' + item.name)
      }
      if (active === selected && item === active) {
        showFields(target === find('#editor') ? find('#inspector') : find('#editor'), item)
      }
    }
    row.append(input)
    const fields = element('div', '')
    fields.className = 'fields'
    fields.append(row)
    target.append(fields)
  }
  heading(item.group)
  field('Name', item, 'name')
  heading(item.section)
  for (const key of Object.keys(item.values)) field(key, item.values, key)
}

function inspect(item) {
  selected = item
  for (const entry of projectItems) entry.button.setAttribute('aria-pressed', entry === selected)
  showFields(find('#inspector'), item)
}
const groups = new Map()
for (const item of projectItems) {
  if (!groups.has(item.group)) {
    const group = document.createElement('details')
    group.open = true
    group.append(element('summary', item.group))
    groups.set(item.group, group)
    find('#tree').append(group)
  }
  const button = element('button', item.name)
  item.button = button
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
  groups.get(item.group).append(button)
}
inspect(selected)
find('#open-item').onclick = () => openItem(selected)

function activate(item) {
  active = item
  find('#lobby').hidden = !!item
  find('#tabs').hidden = find('#editor').hidden = !item
  find('#count').hidden = !!item
  for (const entry of opened) {
    entry.tab.classList.toggle('active', entry === item)
    entry.tab.firstChild.setAttribute('aria-pressed', entry === item)
  }
  if (item) {
    showFields(find('#editor'), item)
    item.tab.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  } else find('#editor').replaceChildren()
}
function openItem(item) {
  showZone('stage')
  if (!opened.includes(item)) {
    opened.push(item)
    item.tab = document.createElement('div')
    const title = element('button', item.name)
    title.onclick = () => activate(item)
    const close = element('button', '×')
    close.setAttribute('aria-label', 'Close ' + item.name)
    close.onclick = () => {
      const index = opened.indexOf(item)
      opened.splice(index, 1)
      item.tab.remove()
      item.tab = null
      if (active === item) activate(opened[index] || opened[index - 1] || null)
    }
    item.tab.append(title, close)
    find('#tabs').append(item.tab)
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

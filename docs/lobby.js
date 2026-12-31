// Each example is a project folder.
const examples = [
  {
    title: 'Planes',
    image: 'planes.svg',
    question: 'Do planes that overlap touch?',
    project: 'projects/planes/'
  }
]

const find = selector => document.querySelector(selector)
const cards = find('#cards')
const views = find('.views')

for (const example of examples) {
  const card = document.createElement('button')
  card.className = 'card'
  card.innerHTML = `
    <img alt="" src="${example.image}?v=0.0.31">
    <span><strong>${example.title}</strong>${example.question}</span>
    <svg aria-hidden="true"><use href="#arrow"/></svg>`
  card.onclick = () => openExample(example.project)
  cards.append(card)
}

function selectSection(recent) {
  find('#recent').setAttribute('aria-pressed', recent)
  find('#examples').setAttribute('aria-pressed', !recent)
  find('#empty').hidden = !recent
  cards.hidden = views.hidden = recent
}

find('#examples').onclick = () => selectSection(false)
find('#recent').onclick = () => selectSection(true)
find('#browse').onclick = () => {
  selectSection(false)
  find('#examples').focus()
}

const [grid, list] = views.querySelectorAll('button')
function selectView(isList) {
  cards.classList.toggle('list', isList)
  grid.setAttribute('aria-pressed', !isList)
  list.setAttribute('aria-pressed', isList)
}

grid.onclick = () => selectView(false)
list.onclick = () => selectView(true)

selectSection(false)

const actions = {
  examples: () => selectSection(false),
  recent: () => selectSection(true),
  layout: () => {
    selectSection(false)
    selectView(!cards.classList.contains('list'))
  },
  shortcuts: () => find('#shortcuts').showModal(),
}

function closeMenus(except) {
  for (const menu of document.querySelectorAll('.menus details[open]')) {
    if (menu === except) continue
    if (menu.contains(document.activeElement)) menu.querySelector('summary').focus()
    menu.open = false
  }
}
const projectDialog = find('#open-project')
const projectList = projectDialog.querySelector('fieldset')
const projectError = projectDialog.querySelector('[role=alert]')
// Counts openings, so a slow load from an earlier opening can't replace the project.
let dialogSession = 0

// While this dialog is open, the browser keeps everything behind it from reacting.
function openProjectDialog() {
  closeMenus()
  dialogSession++
  projectError.textContent = ''
  projectList.disabled = false
  projectDialog.classList.remove('loading')
  projectDialog.showModal()
}

for (const button of document.querySelectorAll('[data-open-project]')) {
  button.onclick = openProjectDialog
}

for (const button of projectList.querySelectorAll('[data-project]')) {
  button.onclick = () => openProject(button.dataset.project)
}

// Closing the dialog during a load gives up on it. After a failure, the list can be used again.
async function openProject(address) {
  const session = dialogSession
  const current = () => projectDialog.open && session === dialogSession
  projectList.disabled = true
  projectError.textContent = ''
  try {
    const project = await loadProject(webFolder(address))
    if (!current()) return
    showProject(project)
    projectDialog.close()
  } catch (error) {
    if (!current()) return
    projectError.textContent = error.message
    projectList.disabled = false
    projectDialog.classList.remove('loading')
    projectList.querySelector(`[data-project="${address}"]`)?.focus()
  }
}

// An example opens straight away. The dialog blocks the page at once, but is only seen if loading is slow or fails.
function openExample(address) {
  openProjectDialog()
  projectDialog.classList.add('loading')
  openProject(address)
}

document.addEventListener('click', event => {
  closeMenus(event.target.closest('details'))
})
document.addEventListener('focusin', event => closeMenus(event.target.closest('details')))
document.addEventListener('keydown', event => {
  if (event.key === "Escape") closeMenus()
  if (event.target.matches?.('input, textarea, select') || event.ctrlKey || event.altKey || event.metaKey || event.repeat || find('dialog[open]')) return
  if (event.key.toLowerCase() === 'f') return showWholeScene()
  if (!find('#editor').hidden && event.key !== '?') return
  const action = { '1': 'examples', '2': 'recent', v: 'layout', '?': 'shortcuts' }[event.key.toLowerCase()]
  if (action || event.key === 'Escape') closeMenus()
  if (action) actions[action]()
})

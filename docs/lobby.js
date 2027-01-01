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
    <img alt="" src="${example.image}?v=0.0.36">
    <span><strong>${example.title}</strong>${example.question}</span>
    <svg aria-hidden="true"><use href="#arrow"/></svg>`
  card.onclick = () => openProject(example.project)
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

for (const button of document.querySelectorAll('[data-open-project]')) {
  button.onclick = () => {
    closeMenus()
    projectDialog.showModal()
  }
}

for (const button of projectDialog.querySelectorAll('[data-project]')) {
  button.onclick = () => {
    projectDialog.close()
    openProject(button.dataset.project)
  }
}

// The log in Stage tells what happens. If anything fails, what was open before stays as it was.
async function openProject(address) {
  const log = startLoading()
  try {
    const prepare = 'prepare for drawing'
    log.expect(['project.json', prepare])
    const project = await loadProject(webFolder(address), log)
    await log.run(prepare, arrived => prepareShapes(project.shapes, arrived))
    if (log.stopped) return
    showProject(project)
    log.say('project loaded')
  } catch (error) {
    if (log.stopped) return
    // A failed step already shows its reason. Anything else is a mistake in Granular itself.
    if (!log.lines.some(line => line.reason)) log.say(error.message, true)
    log.say('project not loaded', true)
  }
  endLoading()
}

document.addEventListener('click', event => {
  closeMenus(event.target.closest('details'))
})
document.addEventListener('focusin', event => closeMenus(event.target.closest('details')))
document.addEventListener('keydown', event => {
  if (loading) {
    if (event.key === 'Escape') giveUp()
    return
  }
  if (event.key === "Escape") closeMenus()
  if (event.target.matches?.('input, textarea, select') || event.ctrlKey || event.altKey || event.metaKey || event.repeat || find('dialog[open]')) return
  if (event.key.toLowerCase() === 'f') return showWholeScene()
  if (!find('#editor').hidden && event.key !== '?') return
  const action = { '1': 'examples', '2': 'recent', v: 'layout', '?': 'shortcuts' }[event.key.toLowerCase()]
  if (action || event.key === 'Escape') closeMenus()
  if (action) actions[action]()
})

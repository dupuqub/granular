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
const projectDialog = find('#open-project')

const exampleCards = examples.map(example => {
  const card = document.createElement('button')
  card.className = 'card'
  card.innerHTML = `
    <img alt="" src="${example.image}?v=0.0.48">
    <span><strong>${example.title}</strong>${example.question}</span>
    <svg aria-hidden="true"><use href="#arrow"/></svg>`
  card.onclick = () => openProject(webFolder(example.project))
  return card
})

// Projects saved in this browser, in Recent projects and in the Open project dialog.
let savedList = []
let showingRecent = false

function savedButton({ id, name, saved }, className) {
  const button = document.createElement('button')
  button.className = className
  button.innerHTML = '<span><strong></strong><time></time></span>'
  button.querySelector('strong').textContent = name
  const time = button.querySelector('time')
  time.dateTime = saved.toISOString()
  time.textContent = saved.toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' })
  button.onclick = () => {
    projectDialog.close()
    openProject(savedFolder(id), id)
  }
  return button
}

async function listSaved() {
  try {
    savedList = await savedProjects()
  } catch {
    savedList = [] // Some browsers block storage. Saving then says so.
  }
  if (showingRecent) selectSection(true)
  projectDialog.querySelector('#saved-projects').replaceChildren(...savedList.map(item => savedButton(item, '')))
}

function selectSection(recent) {
  find('#recent').setAttribute('aria-pressed', recent)
  find('#examples').setAttribute('aria-pressed', !recent)
  showingRecent = recent
  const shown = recent ? savedList.map(item => {
    const card = savedButton(item, 'card')
    card.insertAdjacentHTML('beforeend', '<svg aria-hidden="true"><use href="#arrow"/></svg>')
    return card
  }) : exampleCards
  cards.replaceChildren(...shown)
  cards.hidden = views.hidden = !shown.length
  find('#empty').hidden = shown.length > 0
}

const [grid, list] = views.querySelectorAll('button')
function selectView(isList) {
  cards.classList.toggle('list', isList)
  grid.setAttribute('aria-pressed', !isList)
  list.setAttribute('aria-pressed', isList)
}

grid.onclick = () => selectView(false)
list.onclick = () => selectView(true)

const actions = {
  examples: () => selectSection(false),
  // Another tab may have saved since.
  recent: () => {
    selectSection(true)
    listSaved()
  },
  layout: () => {
    if (views.hidden) selectSection(false)
    selectView(!cards.classList.contains('list'))
  },
  shortcuts: () => find('#shortcuts').showModal(),
}

find('#examples').onclick = () => selectSection(false)
find('#recent').onclick = actions.recent
find('#browse').onclick = () => {
  selectSection(false)
  find('#examples').focus()
}

function closeMenus(except) {
  for (const menu of document.querySelectorAll('.menus details[open]')) {
    if (menu === except) continue
    if (menu.contains(document.activeElement)) menu.querySelector('summary').focus()
    menu.open = false
  }
}

for (const button of document.querySelectorAll('[data-open-project]')) {
  button.onclick = () => {
    closeMenus()
    projectDialog.showModal()
    listSaved()
  }
}

for (const button of projectDialog.querySelectorAll('[data-project]')) {
  button.onclick = () => {
    projectDialog.close()
    openProject(webFolder(button.dataset.project))
  }
}

selectSection(false)
listSaved()

// Closing the question without an answer cancels.
function askToSave() {
  const dialog = find('#unsaved')
  let answer = 'cancel'
  for (const button of dialog.querySelectorAll('button')) {
    button.onclick = () => {
      answer = button.value
      dialog.close()
    }
  }
  return new Promise(resolve => {
    dialog.onclose = () => resolve(answer)
    dialog.showModal()
  })
}

async function canLeaveProject() {
  if (!hasUnsaved()) return true
  const answer = await askToSave()
  return answer === 'discard' || answer === 'save' && await saveProject()
}

// The log in Stage tells what happens. If anything fails, what was open before stays as it was.
// A saved project keeps its id, so saving it again replaces its copy.
async function openProject(read, savedId = null) {
  if (!await canLeaveProject()) return
  const log = startLoading()
  try {
    const prepare = 'prepare for drawing'
    log.expect(['project.json', prepare])
    const project = await loadProject(read, log)
    await log.run(prepare, arrived => prepareShapes(project.shapes, arrived))
    if (log.stopped) return
    project.savedId = savedId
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

// The field with text that isn't finished yet. Ctrl Z belongs to the text until Enter, Escape or leaving the field.
let typingIn = null
document.addEventListener('input', event => { typingIn = event.target })
for (const type of ['change', 'focusout']) document.addEventListener(type, () => { typingIn = null })

document.addEventListener('keydown', event => {
  const reload = event.key === 'F5' || (event.ctrlKey || event.metaKey) && !event.altKey && event.key.toLowerCase() === 'r'
  if (reload && (project || loading)) return event.preventDefault()
  if (event.key === 'Enter' || event.key === 'Escape') typingIn = null
  if ((event.ctrlKey || event.metaKey) && !event.altKey && !event.shiftKey && event.key.toLowerCase() === 's') {
    event.preventDefault() // The browser would save the page.
    if (!event.repeat && !find('dialog[open]')) saveProject()
    return
  }
  if (loading) {
    if (event.key === 'Escape') giveUp()
    return
  }
  if ((event.ctrlKey || event.metaKey) && !event.altKey && event.key.toLowerCase() === 'z') {
    if (event.target === typingIn || find('dialog[open]')) return
    event.preventDefault()
    undoOrRedo(event.shiftKey ? 1 : -1)
    return
  }
  if ((event.ctrlKey || event.metaKey) && !event.altKey && !event.shiftKey && event.key.toLowerCase() === 'd' && project && !find('dialog[open]')) {
    event.preventDefault() // The browser would bookmark the page.
    if (!event.repeat && selected?.main) duplicateActor(selected)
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

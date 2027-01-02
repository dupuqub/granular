// Each example is a project folder: { title, image, question, project }. There are none yet.
const examples = []

const find = selector => document.querySelector(selector)
const cards = find('#cards')
const views = find('.views')
const projectDialog = find('#open-project')

const exampleCards = examples.map(example => {
  const card = document.createElement('button')
  card.className = 'card'
  card.innerHTML = `
    <img alt="" src="${example.image}?v=0.0.105">
    <span><strong>${example.title}</strong>${example.question}</span>
    <svg aria-hidden="true"><use href="#arrow"/></svg>`
  card.onclick = () => openProject(webFolder(example.project))
  return card
})

// Projects saved in this browser, in Recent projects and in the Open project dialog.
let recentList = null // Null until the browser has answered, so an empty list never shows too early.
let recentFailed = false
const noneSaved = 'No projects yet'
const cantRead = 'This browser can\'t read saved projects'
let showingRecent = false

const savedTime = saved => saved.toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' })

function recentButton({ id, name, saved }, className) {
  const button = document.createElement('button')
  button.className = className
  button.innerHTML = '<span><strong></strong><time></time></span>'
  button.querySelector('strong').textContent = name
  const time = button.querySelector('time')
  time.dateTime = saved.toISOString()
  time.textContent = savedTime(saved)
  button.onclick = () => {
    projectDialog.close()
    openProject(savedFolder(id), id)
  }
  return button
}

function recentCard(item) {
  const card = document.createElement('div')
  card.className = 'saved'
  const open = recentButton(item, 'card')
  open.insertAdjacentHTML('beforeend', '<svg aria-hidden="true"><use href="#arrow"/></svg>')
  const remove = document.createElement('button')
  remove.innerHTML = '<svg aria-hidden="true"><use href="#close"/></svg>'
  remove.title = `Delete ${item.name}`
  remove.setAttribute('aria-label', remove.title)
  remove.onclick = () => deleteProject(item)
  card.append(open, remove)
  return card
}

// The time tells apart two projects with the same name.
async function deleteProject({ id, name, saved }) {
  const dialog = find('#deleting')
  dialog.querySelector('h2').textContent = `Delete ${name}?`
  dialog.querySelector('p').textContent = `Saved ${savedTime(saved)}. This can't be undone.`
  dialog.querySelector('ul').replaceChildren()
  const sure = () => {
    const answer = ask(dialog)
    dialog.querySelector('[value=cancel]').focus() // So a stray Enter deletes nothing.
    return answer
  }
  while (await sure() === 'delete') {
    try {
      const newer = await deleteFiles(id, saved)
      if (newer) {
        saved = newer
        dialog.querySelector('p').textContent = `Another tab saved it again: ${savedTime(saved)}. This can't be undone.`
        continue
      }
      keptViews.forget(id)
      keptFolds.forget(id)
      keptScroll.forget(id)
    } catch (error) {
      dialog.querySelector('p').textContent = `This browser did not delete the project. ${error?.message || ''}`.trim()
      continue
    }
    await listRecent()
    ;(cards.querySelector('.card') || find('.actions [data-new-project]')).focus()
    return
  }
}

async function listRecent() {
  try {
    recentList = await savedProjects()
    recentFailed = false
  } catch {
    recentList = []
    recentFailed = true // Some browsers block storage.
  }
  if (showingRecent) selectSection(true)
  projectDialog.querySelector('fieldset').replaceChildren(...recentList.map(item => recentButton(item, '')))
  projectDialog.querySelector('p').textContent = recentFailed ? cantRead : noneSaved
  projectDialog.querySelector('p').hidden = recentList.length > 0
}

function selectSection(recent) {
  find('#recent').setAttribute('aria-pressed', recent)
  find('#examples').setAttribute('aria-pressed', !recent)
  showingRecent = recent
  const shown = recent ? (recentList || []).map(recentCard) : exampleCards
  cards.replaceChildren(...shown)
  cards.hidden = views.hidden = !shown.length
  find('#empty').hidden = shown.length > 0 || recent && !recentList
  find('#empty h2').textContent = !recent ? 'No examples yet' : recentFailed ? cantRead : noneSaved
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
    listRecent()
  },
  layout: () => {
    if (views.hidden) selectSection(false)
    selectView(!cards.classList.contains('list'))
  },
  shortcuts: () => find('#shortcuts').showModal(),
}

find('#examples').onclick = () => selectSection(false)
find('#recent').onclick = actions.recent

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
    listRecent()
  }
}

selectSection(true)
listRecent()

// Closing the question without an answer cancels.
function ask(dialog) {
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
  const answer = await ask(find('#unsaved'))
  // Something may have changed while it was saving, and then it asks again.
  return answer === 'discard' || answer === 'save' && await saveProject() && await canLeaveProject()
}

// It has nothing in it, and is unsaved until its first save.
async function newProject() {
  closeMenus()
  if (!await canLeaveProject()) return
  const dialog = find('#new-project')
  const field = dialog.querySelector('input')
  const create = dialog.querySelector('[value=create]')
  field.value = ''
  create.disabled = true
  field.oninput = () => { create.disabled = !field.value.trim() }
  field.onkeydown = event => {
    if (event.key !== 'Enter') return
    event.preventDefault() // Otherwise the same key presses the button that gets the focus back, and asks again.
    create.click()
  }
  if (await ask(dialog) !== 'create') return
  leaveProject()
  startLog().say('project created')
  showProject({ name: field.value.trim(), nextId: 1, stepsPerSecond: usualRate, logic: [], items: [] })
  project.keptText = null
  showSaved()
  activate(null)
}
for (const button of document.querySelectorAll('[data-new-project]')) button.onclick = newProject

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
    delete project.shapes // Its items have them.
    if (log.stopped) return
    project.savedId = savedId
    project.savedAt = read.savedAt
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
  const covered = !!find('details[open], [popover]:popover-open') // Escape closes that first.
  if (event.key === "Escape") closeMenus()
  if (event.target.matches?.('input, textarea, select') || event.ctrlKey || event.altKey || event.metaKey || event.repeat || find('dialog[open]')) return
  if (event.key.toLowerCase() === 'f') return showWholeScene()
  if (event.key === 'Home') return resetView()
  if (event.key === 'Escape' && project && !covered && !event.defaultPrevented) return clearSelection()
  if (find('#lobby').hidden && event.key !== '?') return
  const action = { '1': 'examples', '2': 'recent', v: 'layout', '?': 'shortcuts' }[event.key.toLowerCase()]
  if (action || event.key === 'Escape') closeMenus()
  if (action) actions[action]()
})

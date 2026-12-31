// Examples with a project open it. The others are questions for discussion, and no simulation runs in them.
const examples = [
  {
    title: 'Moving wall',
    image: 'wall.svg',
    question: 'When does a wall jump count?',
    setup: 'You press jump while touching a wall. During the same step, the wall moves away. When should the game check for contact?',
    cases: [
      ['Check before the wall moves', 'The player is touching the wall. That observation could authorize a jump even if a gap opens later.'],
      ['Check after the wall moves', 'If the player stayed in place, the query now finds a gap. Should the earlier contact still count?']
    ]
  },
  {
    title: 'One-way platforms',
    image: 'platforms.svg',
    question: 'How long does a drop command last?',
    setup: 'You hold Down and Jump above two one-way platforms. You pass through the first and reach the second without releasing either button.',
    cases: [
      ['Read the initial press', 'The first platform consumes the command. You land on the second.'],
      ['Read the held input', 'Each platform checks both buttons. You fall through both, unless you release one before reaching the second.']
    ]
  },
  {
    title: 'Jump buffer',
    image: 'buffer.svg',
    question: 'Can a jump start before you land?',
    setup: 'You press jump just before your feet reach the ground. The input arrives before the game knows that you have landed.',
    cases: [
      ['Decide immediately', 'The player is still airborne. A rule requiring ground contact can reject the request.'],
      ['Keep the request briefly', 'Landing can consume the pending request. Should upward motion begin in that same step or the next?']
    ]
  },
  {
    title: 'Planes',
    image: 'planes.svg',
    question: 'Do planes that overlap touch?',
    project: 'projects/planes/'
  }
]

const find = selector => document.querySelector(selector)
const cards = find('#cards')
const modal = find('#study')
const views = find('.views')

function showExample(example) {
  modal.querySelector('img').src = example.image + '?v=0.0.24'
  find('#topic').textContent = example.title
  modal.querySelector('article p').textContent = example.setup
  const cases = modal.querySelector('article dl')
  cases.replaceChildren()
  for (const [name, explanation] of example.cases) {
    const term = document.createElement('dt')
    const description = document.createElement('dd')
    term.textContent = name
    description.textContent = explanation
    cases.append(term, description)
  }
  modal.showModal()
  modal.scrollTop = 0
}

for (const example of examples) {
  const card = document.createElement('button')
  card.className = 'card'
  if (!example.project) card.setAttribute('aria-haspopup', 'dialog')
  card.innerHTML = `
    <img alt="" src="${example.image}?v=0.0.24">
    <span><strong>${example.title}</strong>${example.question}</span>
    <svg aria-hidden="true"><use href="#arrow"/></svg>`
  card.onclick = () => example.project ? openExample(example.project) : showExample(example)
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

function openProjectDialog() {
  closeMenus()
  dialogSession++
  projectError.textContent = ''
  projectList.disabled = false
  projectDialog.showModal()
}

for (const button of document.querySelectorAll('[data-open-project]')) {
  button.onclick = openProjectDialog
}

for (const button of projectList.querySelectorAll('[data-project]')) {
  button.onclick = async () => {
    const session = dialogSession
    projectList.disabled = true
    projectError.textContent = ''
    try {
      const project = await loadProject(webFolder(button.dataset.project))
      if (!projectDialog.open || session !== dialogSession) return
      showProject(project)
      projectDialog.close()
    } catch (error) {
      if (!projectDialog.open || session !== dialogSession) return
      projectError.textContent = error.message
      projectList.disabled = false
      button.focus()
    }
  }
}

// An example opens straight away. If it can't, the dialog says why.
async function openExample(address) {
  const session = ++dialogSession
  try {
    const project = await loadProject(webFolder(address))
    if (session === dialogSession) showProject(project)
  } catch (error) {
    if (session !== dialogSession) return
    openProjectDialog()
    projectError.textContent = error.message
  }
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

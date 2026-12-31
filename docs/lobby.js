// These examples are questions for discussion. No simulation runs here.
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
  }
]

const find = selector => document.querySelector(selector)
const cards = find('#cards')
const modal = find('#study')
const views = find('.views')

function showExample(example) {
  modal.querySelector('img').src = example.image + '?v=2'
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
  card.setAttribute('aria-haspopup', 'dialog')
  card.innerHTML = `
    <img alt="" src="${example.image}?v=2">
    <span><strong>${example.title}</strong>${example.question}</span>
    <svg aria-hidden="true"><use href="#arrow"/></svg>`
  card.onclick = () => showExample(example)
  cards.append(card)
}

function selectSection(recent) {
  find('#recent').setAttribute('aria-pressed', recent)
  find('#examples').setAttribute('aria-pressed', !recent)
  find('#empty').hidden = !recent
  cards.hidden = views.hidden = recent
  find("#count").textContent = recent ? "0 recent projects" : examples.length + " examples"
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

// Logo choices affect the shell only. The lobby has no project storage.
const logo = find('#logo')
const choices = [...document.querySelectorAll('[data-logo]')]
function setLogo(name) {
  const option = choices.find(button => button.dataset.logo === name) || find('[data-logo="prompt"]')
  logo.className = option.className
  logo.querySelector('span').textContent = option.querySelector('span').textContent
  logo.querySelector('img').src = option.querySelector('img').src
  find('link[rel=icon]').href = option.querySelector('img').src
  for (const button of choices) button.setAttribute('aria-pressed', button === option)
}
for (const button of choices) {
  button.onclick = () => {
    setLogo(button.dataset.logo)
    try { localStorage.setItem('granular.logo.v2', button.dataset.logo) } catch {}
  }
}
let savedLogo
try { savedLogo = localStorage.getItem('granular.logo.v2') } catch {}
setLogo(savedLogo)

const actions = {
  examples: () => selectSection(false),
  recent: () => selectSection(true),
  layout: () => {
    selectSection(false)
    selectView(!cards.classList.contains('list'))
  },
  appearance: () => find('#appearance').showModal(),
  shortcuts: () => find('#shortcuts').showModal(),
  done: () => find('#appearance').close()
}
logo.onclick = actions.appearance

function closeMenus(except) {
  for (const menu of document.querySelectorAll('details[open]')) {
    if (menu === except) continue
    if (menu.contains(document.activeElement)) menu.querySelector('summary').focus()
    menu.open = false
  }
}
document.addEventListener('click', event => {
  const button = event.target.closest('[data-action]')
  closeMenus(button ? null : event.target.closest('details'))
  if (button) actions[button.dataset.action]()
})
document.addEventListener('focusin', event => closeMenus(event.target.closest('details')))
document.addEventListener('keydown', event => {
  if (event.ctrlKey || event.altKey || event.metaKey || event.repeat || find('dialog[open]')) return
  const action = { '1': 'examples', '2': 'recent', v: 'layout', '?': 'shortcuts' }[event.key.toLowerCase()]
  if (action || event.key === 'Escape') closeMenus()
  if (action) actions[action]()
})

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
const modal = find('dialog')
const views = find('.views')

function showExample(example) {
  modal.querySelector('img').src = example.image
  find('#topic').textContent = example.title
  find('article p').textContent = example.setup
  const cases = find('article dl')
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
    <img alt="" src="${example.image}">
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

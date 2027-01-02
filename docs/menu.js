// Short lists that float over the page: what a button offers, and what the right button does. One at a time.
// A list has pairs of a name and its work, and words alone, which are headings.

// A short list under what was clicked. Without focus, the field it belongs to keeps the keyboard. Chosen is the name of what
// is there now, where the list opens. Typed gets each key first, and answers whether it was for it. Returns the buttons.
function showChoices(anchor, list, { focus = true, closed, chosen, typed } = {}) {
  const choices = find('#choices')
  choices.replaceChildren(...list.map(choice => {
    if (typeof choice === 'string') return element('div', choice)
    const [name, work] = choice
    const button = element('button', name)
    button.onclick = () => {
      choices.hidePopover()
      work()
    }
    return button
  }))
  choices.onmousedown = event => { if (!focus) event.preventDefault() }
  choices.ontoggle = event => { if (event.newState === 'closed') closed?.() }
  if (!choices.matches(':popover-open')) choices.showPopover()
  // Above when there is more room there, and never taller than the room.
  const { left, bottom, top = bottom } = anchor.getBoundingClientRect()
  choices.style.maxHeight = ''
  const [above, below] = [top - 8, innerHeight - bottom - 8]
  const up = choices.offsetHeight > below && above > below
  choices.style.maxHeight = Math.min(up ? above : below, innerHeight * .75) + 'px'
  choices.style.left = Math.max(4, Math.min(left, innerWidth - choices.offsetWidth - 4)) + 'px'
  choices.style.top = (up ? top - 4 - choices.offsetHeight : bottom + 4) + 'px'
  choices.scrollTop = 0
  const buttons = [...choices.querySelectorAll('button')]
  choices.onkeydown = event => {
    if (typed?.(event)) return
    const turn = { ArrowUp: -1, ArrowDown: 1 }[event.key]
    if (!turn) return
    event.preventDefault()
    buttons[(buttons.indexOf(document.activeElement) + turn + buttons.length) % buttons.length].focus()
  }
  if (focus) (buttons.find(button => button.textContent === chosen) || buttons[0]).focus()
  return buttons
}

// The right button opens a list at the pointer. Work gets the event and returns the list, or nothing when there is none there.
// Text fields keep the browser's own menu, and so does a finger that stays still, which carries things.
function giveMenu(root, listFor) {
  root.addEventListener('contextmenu', event => {
    // A text field keeps the browser's menu, for pasting. A name in Vision has its row's.
    if (event.pointerType === 'touch' || event.target.closest('input:not(.row-name input), textarea')) return
    event.preventDefault()
    event.stopPropagation()
    const list = listFor(event)
    if (!list?.length) return
    const { clientX: left, clientY: top } = event
    const open = () => showChoices({ getBoundingClientRect: () => ({ left, top: top + 4, bottom: top - 4 }) }, list)
    // Letting go of the button would close what opened while it was down.
    if (event.buttons) window.addEventListener('pointerup', () => setTimeout(open), { capture: true, once: true })
    else open()
  })
}

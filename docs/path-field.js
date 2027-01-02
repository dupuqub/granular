// The field of a path such as Hero.position.x, with its lists. Knows nothing about blocks.
const measuring = document.createElement('canvas').getContext('2d')

// One part at a time. The part under the pointer, or the next one to choose, has its own short list. Typing narrows that list.
// Nothing is kept until the path is whole.
//
// current()   what is kept now: a path, or nothing
// keep(path)  keeps another
// grew()      after the text, and so the field's width, may have changed
// done(whole) after Enter or the last choice. Whole says that a path was chosen, and not something typed or what was there
// pointed(actor)  an option means this Actor, or none
// alive()     whether this is still the field on screen
// limits()    what pathSteps needs to know
// literals    for a field that also takes what is typed as it is: { read(text), say(value), options() }
function createPathField(scene, { current, keep: keepValue, grew, done, pointed, zoom, alive, limits = () => ({}), literals = null }) {
  const input = document.createElement('input')
  input.spellcheck = false
  input.autocomplete = 'off'
  input.placeholder = literals ? '' : 'Actor.position.x'
  const before = { name: '', id: ' ', group: '.', part: '.' }
  const plain = text => text.trim().toLowerCase()
  let wanted // What each part should be: { name, id, group, part }. It may not be possible yet, or any more.
  let steps
  let at // The part being changed. Its text is between head and tail.
  let head
  let tail
  let opened // What the field said then.
  let options = [] // What the list shows, and which one Enter takes.
  let buttons = []
  let marked = -1
  let usedBefore = false // Whether it had the keyboard already when it was pressed.

  const stepsOf = parts => pathSteps(scene, parts, limits())
  const typed = () => input.value.slice(head.length, input.value.length - tail.length)
  const close = () => find('#choices').hidePopover()

  // All is never written: a path without an ID means every one. One that has a name of its own goes by that.
  function written({ kind, chosen }) {
    const { actor } = stepsOf(wanted)
    return kind === 'id' && !/^\d+$/.test(chosen) ? '' : kind === 'name' && chosen && actor ? nameOf(actor) : chosen || ''
  }
  function labelOf(option) {
    const own = steps[at].kind === 'id' && scene.actors.find(actor => String(actor.placedId) === option)?.name
    return own ? `${option} ${own}` : option
  }

  // Shows the path with one of its parts ready to change. Parts after one that is still missing stay in sight.
  function goTo(index) {
    steps = stepsOf(wanted).steps
    at = Math.min(index, steps.length - 1)
    const { kind } = steps[at]
    const text = written(steps[at])
    const join = list => list.map(([kind, text]) => before[kind] + text).join('')
    const known = list => list.filter(written).map(step => [step.kind, written(step)])
    const kept = ['group', 'part'].filter(name => wanted[name]).map(name => [name, wanted[name]])
    head = join(known(steps.slice(0, at))) + before[kind]
    tail = steps[at].chosen ? join(known(steps.slice(at + 1))) : kind === 'name' || kind === 'id' ? join(kept) : ''
    input.value = head + (text || (kind === 'name' && wanted.name) || '') + tail
    opened = input.value
    fitText()
  }

  function fitText() {
    input.style.minWidth = `calc(${Math.min(40, Math.max(opened.length, input.placeholder.length)) + 1}ch + 16px)`
    if (input.isConnected) grew()
  }

  // Says in red that what is typed is nothing it can keep. The old value stays until something else is.
  function showWrong(wrong) {
    input.setCustomValidity(wrong ? 'wrong' : '')
    input.title = wrong ? `Not kept. It still has ${literals && !isPath(current()) ? literals.say(current()) : current() ? pathOf(current()) : 'nothing'}.` : ''
  }
  const isWrong = () => !input.validity.valid

  function startOver() {
    const now = current()
    showWrong(false)
    wanted = isPath(now) ? partsOf(now, limits().reader) : {}
    goTo(Infinity)
    if (!literals || isPath(now)) return
    input.value = opened = literals.say(now)
    fitText()
  }

  function mark(index) {
    marked = index
    buttons.forEach((button, i) => button.classList.toggle('on', i === index))
    buttons[index]?.scrollIntoView({ block: 'nearest' })
  }

  // Shows in the picture which Actor an option means.
  function point(option) {
    const { kind } = steps[at]
    const { actor } = kind === 'name' || kind === 'id' ? stepsOf({ ...wanted, id: null, [kind]: option }) : {}
    pointed(actor || null)
  }

  function list(text) {
    const { kind, chosen } = steps[at]
    const all = [...kind === 'name' && literals?.options() || [], ...steps[at].options]
    const starts = option => plain(labelOf(option)).startsWith(plain(text))
    options = all.filter(option => plain(labelOf(option)).includes(plain(text))).sort((a, b) => starts(b) - starts(a))
    pointed(null)
    if (!options.length) return close()
    const style = getComputedStyle(input)
    measuring.font = style.font
    const anchor = { getBoundingClientRect() {
      const { left, top, bottom } = input.getBoundingClientRect()
      const start = parseFloat(style.paddingLeft) + measuring.measureText(head).width - input.scrollLeft
      return { left: left + start * zoom() - 13, top, bottom } // 13 puts the list's words under the part.
    } }
    buttons = showChoices(anchor, options.map(option => [labelOf(option), () => take(option)]), { focus: false, closed: () => pointed(null) })
    buttons.forEach((button, i) => { button.onpointerenter = () => { mark(i); point(options[i]) } })
    const now = chosen || (kind === 'name' && literals && !isPath(current()) ? literals.say(current()) : null)
    mark(text ? 0 : Math.max(0, options.indexOf(now)))
  }

  function open(index) {
    goTo(index)
    input.focus()
    input.setSelectionRange(head.length, input.value.length - tail.length)
    list('')
  }

  // Back to what the scene says, with the caret at the end.
  function settle() {
    startOver()
    input.setSelectionRange(input.value.length, input.value.length)
    close()
  }

  function keep(target) {
    if (JSON.stringify(target) !== JSON.stringify(current())) keepValue(target)
    settle()
  }

  // Whatever comes after stays if it can. Otherwise its list is next.
  function take(option, onward = false) {
    if (steps[at].kind === 'name' && literals?.options().includes(option)) {
      keep(literals.read(option))
      return done(false)
    }
    wanted[steps[at].kind] = option
    const { steps: now, target } = stepsOf(wanted)
    // Choosing among several things of one kind always asks which.
    if (steps[at].kind === 'name' && now[1]?.kind === 'id') return open(1)
    if (onward && at + 1 < now.length) open(at + 1)
    else if (target) {
      const old = JSON.stringify(current())
      keep(target)
      done(old !== JSON.stringify(current()))
    } else open(now.length - 1)
  }

  input.onpointerdown = () => {
    input.pressed = true
    usedBefore = document.activeElement === input
  }
  input.onfocus = () => { if (!input.pressed && !literals && !stepsOf(wanted).target) open(at) }
  input.onclick = () => {
    input.pressed = false
    // A value is selected whole, to type over. After that the clicks are the text's own.
    if (literals && !isPath(current())) {
      if (literals.options().length) openList()
      else if (!usedBefore) input.select()
      return
    }
    if (isWrong()) return
    const caret = input.selectionStart
    startOver()
    let end = 0
    const index = steps.findIndex(step => written(step) && caret <= (end += before[step.kind].length + written(step).length))
    open(index < 0 ? Infinity : index)
  }
  // A dot, or a space before an ID, takes the marked option and goes on, unless a name has it too.
  input.addEventListener('beforeinput', event => {
    if (!find('#choices').matches(':popover-open')) return
    const text = plain(typed())
    const { kind, options: all } = steps[at]
    if (event.data !== '.' && !(event.data === ' ' && kind === 'name')) return
    if (input.selectionEnd - input.selectionStart === input.value.length && head + tail) return
    if (all.some(option => plain(option).startsWith(text + event.data))) return
    const option = all.find(option => plain(option) === text) || (event.data === '.' && text && options[marked])
    if (!option) return
    event.preventDefault()
    take(option, true)
  })
  input.oninput = () => {
    const { value } = input
    if (value.length < head.length + tail.length || !value.startsWith(head) || !value.endsWith(tail)) {
      wanted = {}
      goTo(0)
      input.value = value // The whole path is being typed again.
    }
    showWrong(false)
    if (literal() !== undefined) return close()
    list(typed())
    if (!value) mark(-1)
    // A number can begin with a sign or a dot.
    if (!options.length && !/^[-+]?\.?$/.test(value)) showWrong(true)
  }
  input.onkeydown = event => {
    const showing = find('#choices').matches(':popover-open')
    const { selectionStart, selectionEnd, value } = input
    const whole = selectionStart === head.length && selectionEnd === value.length - tail.length // The part as it was opened.
    const side = { ArrowLeft: -1, ArrowRight: 1 }[event.key]
    const turn = { ArrowUp: -1, ArrowDown: 1 }[event.key]
    if (turn) {
      if (!showing) open(at)
      else {
        mark(marked < 0 ? 0 : (marked + turn + options.length) % options.length)
        point(options[marked])
      }
    } else if (side && showing && whole && !event.shiftKey && steps[at + side]) open(at + side)
    else if (event.key === 'Backspace' && whole && selectionStart === selectionEnd && at) {
      wanted[steps[at].kind] = null
      open(at - 1)
    } else if (event.key === 'Enter') {
      event.stopPropagation()
      const old = JSON.stringify(current())
      if (finish()) done(isPath(current()) && old !== JSON.stringify(current()))
      else if (showing && options[marked]) take(options[marked])
      else showWrong(true)
    } else if (event.key === 'Escape') settle()
    else return
    event.preventDefault()
  }

  // What is written, when it isn't a path or a part of one.
  function literal() {
    return literals && !head && !tail && input.value !== opened ? literals.read(input.value) : undefined
  }

  // Keeps what is written when it is a whole path, or nothing at all.
  function finish() {
    if (literals && input.value === opened && !isPath(current())) return !find('#choices').matches(':popover-open')
    if (literal() !== undefined) {
      keep(literal())
      return true
    }
    const text = plain(input.value)
    const path = logicPaths(scene).find(({ path, target }) => plain(path) === text && stepsOf(partsOf(target, limits().reader)).target)
    const option = input.value === opened ? steps[at].chosen : steps[at].options.find(option => plain(option) === plain(typed()))
    const target = option && stepsOf({ ...wanted, [steps[at].kind]: option }).target
    const moved = find('#choices').matches(':popover-open') && options[marked] !== option && marked >= 0
    if (moved && option) return false // The arrows went to another one.
    if (!text && !literals) keep(null)
    else if (target || path) keep(target || path.target)
    else return false
    return true
  }
  input.onblur = () => {
    input.pressed = false
    if (!alive()) return // It was drawn again, such as by undo.
    mark(-1)
    if (!finish() && !isWrong()) startOver()
    close()
  }

  // From the first part, or from where the path still goes on.
  function openList() {
    startOver()
    open(0)
  }

  // Ready to type over, with the list when there is nothing to type.
  input.enter = () => {
    input.focus({ preventScroll: true })
    input.select()
    if (literals?.options().length && !isPath(current())) openList()
  }

  startOver()
  return { input, openList, sync: startOver }
}

// The field of a path such as Hero.position.x, with its lists, and of a calculation with paths. Knows nothing about blocks.

// Why a path such as Goblin.hasKey, without an ID, can't be written when only some of them have it. While an ID is asked for, the
// dot after the thing shows as a space.
function whyOnlyOne(scene, text) {
  const path = text.trim().toLowerCase()
  for (const actor of scene.actors) {
    const name = ownVariables(actor).find(name => [nameOf(actor), thingName(mainOf(actor))].some(thing => ['.', ' '].some(between => path === `${thing}${between}${name}`.toLowerCase())))
    if (name) return `${name} belongs to ${fullName(actor)} only. Choose ${fullName(actor)}.${name}.`
  }
}

// The path written at a place in a text, as { path, end }, or an error that says why there is none. Reader and type are what
// pathSteps takes. Kept are paths that were there already, which stay even when what they mean is gone.
function readPath(scene, text, start, { type, reader }, kept = []) {
  const rest = text.slice(start).toLowerCase()
  const isHere = ({ path }) => rest.startsWith(path.toLowerCase()) && !/^[\p{L}\p{N}_.]/u.test(rest.slice(path.length))
  const longest = list => list.filter(isHere).sort((a, b) => b.path.length - a.path.length)[0]
  const old = longest(kept.map(target => ({ path: pathOf(target), target })))
  if (old) return { path: old.target, end: start + old.path.length }
  const found = longest(logicPaths(scene))
  if (found) {
    const { path, target } = found
    const its = typeOfPath(target)
    if (type && its !== type) throw new Error(`${path} is a ${its}, not a ${type}.`)
    const meant = meantBy(target, scene.actors)
    if (target.main && target.main !== reader && meant.length > 1) throw new Error(`${path} means ${meant.length} Actors. Choose one, such as ${pathOf({ actor: meant[0].placedId, value: target.value })}.`)
    return { path: target, end: start + path.length }
  }
  const word = /^[^-+*/()]*/.exec(text.slice(start))[0].trim() || text[start]
  const names = [...scene.actors.map(fullName), ...scene.actors.map(mainOf).map(thingName)].sort((a, b) => b.length - a.length)
  const name = names.find(name => `${rest}.`.startsWith(name.toLowerCase() + '.'))
  if (!name) throw new Error(`There is no ${word.split('.')[0]} here.`)
  const only = whyOnlyOne(scene, word)
  if (only) throw new Error(only)
  const value = word.slice(name.length + 1)
  throw new Error(value ? `${name} has no ${value}.` : `${name} needs one of its values, such as ${name}.position.x.`)
}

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
// literals    for a field that also takes what is typed as it is: { read(text), say(value), options(), math() }
//
// While math() says so, the field holds a calculation, and the paths in it are changed in the same way, each where it stands.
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
  let outer = ['', ''] // In a calculation, what is before and after the path being changed.
  let editing = false // Whether one of its paths is being changed.
  let usedBefore = false // Whether it had the keyboard already when it was pressed.

  const stepsOf = parts => pathSteps(scene, parts, limits())
  const math = () => !!literals?.math()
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
    head = outer[0] + join(known(steps.slice(0, at))) + before[kind]
    tail = (steps[at].chosen ? join(known(steps.slice(at + 1))) : kind === 'name' || kind === 'id' ? join(kept) : '') + outer[1]
    input.value = head + (text || (kind === 'name' && wanted.name) || '') + tail
    opened = input.value
    fitText()
  }

  function fitText() {
    input.style.minWidth = `calc(${Math.min(60, Math.max(opened.length, input.placeholder.length)) + 1}ch + 16px)`
    if (input.isConnected) grew()
  }

  // Says in red that what is typed is nothing it can keep. The old value stays until something else is.
  function showWrong(wrong) {
    input.setCustomValidity(wrong ? 'wrong' : '')
    input.title = wrong ? `${typeof wrong === 'string' ? wrong : 'Not kept.'} It still has ${literals && !isPath(current()) ? literals.say(current()) : current() ? pathOf(current()) : 'nothing'}.` : ''
  }
  const isWrong = () => !input.validity.valid

  function startOver() {
    const now = current()
    showWrong(false)
    outer = ['', '']
    editing = false
    if (math()) {
      wanted = {}
      goTo(0)
      input.value = opened = literals.say(now)
      return fitText()
    }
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

  // The paths written in a calculation, as { part, start, end }. Part is nothing for a word that is no path.
  function pathSpans() {
    const spans = readParts(input.value, start => {
      try {
        return pathAt(start)
      } catch {
        return { path: null, end: start + /^[^-+*/()]+/.exec(input.value.slice(start))[0].length }
      }
    })
    return spans.filter(({ part }) => isPath(part))
  }
  const spanAt = caret => pathSpans().find(({ start, end }) => start <= caret && caret <= end)
  const pathAt = start => readPath(scene, input.value, start, limits(), pathsIn(current()))

  function editSpan({ part, start, end }, caret) {
    outer = [input.value.slice(0, start), input.value.slice(end)]
    wanted = partsOf(part, limits().reader)
    editing = true
    steps = stepsOf(wanted).steps
    let reached = start
    const index = steps.findIndex(step => written(step) && caret <= (reached += before[step.kind].length + written(step).length))
    open(index < 0 ? Infinity : index)
  }

  // A new path in place of everything, or where the caret is after a sign. Otherwise the path there, or the first one.
  function editHere() {
    const { value, selectionStart: caret, selectionEnd } = input
    const spans = pathSpans()
    const span = spanAt(caret)
    const whole = !isMath(current()) && !isPath(current()) && value === opened || selectionEnd - caret === value.length
    if (!whole && span) return editSpan(span, caret)
    const free = !value.slice(0, caret).trim() || /[-+*/(]\s*$/.test(value.slice(0, caret))
    if (!whole && !free) return spans[0] && editSpan(spans[0], spans[0].end)
    outer = whole ? ['', ''] : [value.slice(0, caret), value.slice(selectionEnd)]
    wanted = {}
    editing = true
    open(0)
  }

  // The path is whole, and the caret goes after it. Chosen from its list, the calculation is kept if all of it makes sense.
  function putPath(target, goingOn = false) {
    const text = outer[0] + pathOf(target) + outer[1]
    const caret = text.length - outer[1].length
    input.value = text
    showWrong(false)
    close()
    try {
      const value = readMath(text, pathAt)
      if (!goingOn && JSON.stringify(value) !== JSON.stringify(current())) keepValue(value)
    } catch {} // There is more to type.
    outer = ['', '']
    wanted = {}
    goTo(0)
    editing = false
    input.value = opened = text
    fitText()
    input.setSelectionRange(caret, caret)
  }

  // Finds the word at the caret, which can be a path on its way.
  function typeMath() {
    const { value, selectionStart: caret } = input
    showWrong(false)
    if (!editing || value.length < head.length + tail.length || !value.startsWith(head) || !value.endsWith(tail)) {
      editing = false
      const word = /(?:^|[-+*/()\s])([\p{L}_?][^-+*/()]*)$/u.exec(value.slice(0, caret))?.[1]
      const start = caret - (word?.length || 0)
      if (!word || pathSpans().some(span => span.start <= start && !value.slice(span.end, caret).trim())) {
        // A number that can't be one is red at once. One that starts with a dot isn't finished yet.
        try {
          if (!/(^|[^\d])\.$/.test(value)) readParts(value, pathAt)
        } catch (error) {
          showWrong(error.message)
        }
        return close()
      }
      const more = /^[^-+*/()\s]*/.exec(value.slice(caret))[0]
      const names = (word + more).split('.')
      const last = names.pop()
      outer = [value.slice(0, start), value.slice(caret + more.length)]
      wanted = {}
      if (names.length) {
        const first = plain(names[0])
        const name = stepsOf({}).steps[0].options.filter(option => first === plain(option) || first.startsWith(plain(option) + ' ')).sort((a, b) => b.length - a.length)[0]
        wanted = { name: name || '?', id: name && names[0].slice(name.length).trim() || null, group: names[1] }
      }
      ;({ steps } = stepsOf(wanted))
      at = steps.length - 1
      head = value.slice(0, caret + more.length - last.length)
      tail = outer[1]
      editing = true
    }
    list(typed())
    if (!options.length) showWrong(whyWrong())
  }
  function whyWrong() {
    try {
      readMath(input.value, pathAt)
      return false
    } catch (error) {
      return error.message
    }
  }
  function finishMath() {
    try {
      keep(readMath(input.value, pathAt))
      return true
    } catch (error) {
      showWrong(error.message)
      return false
    }
  }
  // Enter takes the option that is marked. When that is what is written already, the whole value is finished.
  function enterMath() {
    const option = editing && find('#choices').matches(':popover-open') && options[marked]
    if (option) {
      const { target } = stepsOf({ ...wanted, [steps[at].kind]: option })
      if (!target || plain(labelOf(option)) !== plain(typed())) return take(option)
      putPath(target)
    }
    if (finishMath()) done(false)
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
    else if (target && math()) putPath(target)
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
    if (math()) {
      const caret = input.selectionStart
      const span = input.selectionEnd === caret && spanAt(caret)
      if (span) return editSpan(span, caret)
      close()
      editing = false
      if (!usedBefore && !isMath(current()) && !isPath(current())) input.select()
      return
    }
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
    // A sign, or a space, ends a path that is whole.
    if (math() && editing && event.data?.length === 1 && ' +-*/)×÷−'.includes(event.data) && input.selectionStart === input.selectionEnd) {
      const option = all.find(option => plain(option) === text)
      const target = option && !all.some(option => plain(option).startsWith(text + event.data)) && stepsOf({ ...wanted, [kind]: option }).target
      if (target) {
        event.preventDefault()
        putPath(target, true)
        input.setRangeText(event.data, input.selectionStart, input.selectionStart, 'end')
        return fitText()
      }
    }
    if (event.data !== '.' && !(event.data === ' ' && kind === 'name')) return
    if (input.selectionEnd - input.selectionStart === input.value.length && head + tail) return
    if (all.some(option => plain(option).startsWith(text + event.data))) return
    const option = all.find(option => plain(option) === text) || (event.data === '.' && text && options[marked])
    if (!option) return
    event.preventDefault()
    take(option, true)
  })
  input.oninput = () => {
    if (math()) return typeMath()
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
    if (!options.length && !/^[-+]?\.?$/.test(value)) showWrong(whyOnlyOne(scene, value) || true)
  }
  input.onkeydown = event => {
    const showing = find('#choices').matches(':popover-open')
    const { selectionStart, selectionEnd, value } = input
    const whole = selectionStart === head.length && selectionEnd === value.length - tail.length // The part as it was opened.
    const side = { ArrowLeft: -1, ArrowRight: 1 }[event.key]
    const turn = { ArrowUp: -1, ArrowDown: 1 }[event.key]
    if (turn) {
      if (!showing) math() ? editHere() : open(at)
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
      event.preventDefault()
      if (math()) return enterMath()
      const old = JSON.stringify(current())
      if (finish()) done(isPath(current()) && old !== JSON.stringify(current()))
      else if (showing && options[marked]) take(options[marked])
      else showWrong(whyOnlyOne(scene, value) || true)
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
    if (math()) {
      finishMath()
      return close()
    }
    if (!finish() && !isWrong()) startOver()
    close()
  }

  // From the first part, or from where the path still goes on.
  function openList() {
    if (math()) {
      input.focus()
      return editHere()
    }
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

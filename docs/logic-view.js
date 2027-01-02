// Logic in Stage: a flat, free space with the scene's Step and the project's boxes, blocks and lines. Changes those and nothing else.
// It can be under the scene's picture or in a tab of its own, and move asks for the other place.
// Whether a closed line, as points, crosses a rectangle or goes around it.
function lassoes(points, { left, top, right, bottom }) {
  let around = 0 // How many times the line goes around the top left corner, one way less the other.
  return points.some(([x1, y1], i) => {
    const [x2, y2] = points[(i + 1) % points.length]
    if (y1 > top !== y2 > top && left < x1 + (top - y1) / (y2 - y1) * (x2 - x1)) around += y2 > y1 ? 1 : -1
    // The part of this side that is between the rectangle's edges, from 0 at its start to 1 at its end.
    let [enter, leave] = [0, 1]
    for (const [by, room] of [[x1 - x2, x1 - left], [x2 - x1, right - x1], [y1 - y2, y1 - top], [y2 - y1, bottom - y1]]) {
      if (!by && room < 0) return false
      if (by < 0) enter = Math.max(enter, room / by)
      if (by > 0) leave = Math.min(leave, room / by)
    }
    return enter <= leave
  }) || around !== 0
}

function createLogicView(scene, { picked: tellPicked, changed, pointed, move }) {
  const root = element('div', '')
  root.className = 'logic'
  root.tabIndex = -1
  root.innerHTML = `
    <div class="logic-space"></div>
    <button class="logic-move"><svg aria-hidden="true" viewBox="0 0 24 24"><path/></svg></button>
    <button class="logic-new" aria-label="New box" title="New box">+</button>`
  const space = root.querySelector('.logic-space')
  const view = { x: 16, y: 16, zoom: 1 }
  const edge = logicCell // How close to a box's side a block may be.
  const row = 2 * logicCell // The height of a box's heading, and of a folded block for each exit it has.
  const heightOf = block => manyInputs(block)
    ? nodes.get(block.id).inputs.length * row : exitsOf(block).length * row
  function selectedWire(target) {
    const line = target.closest('[data-to]')?.dataset
    return line ? { to: Number(line.to), from: Number(line.from), exit: line.exit } : null
  }
  const widthStep = 6 * logicCell // Blocks are this wide or a multiple of it, so similar ones are equal.
  const reach = 3.5 // From a circle's center to where a line meets its edge.
  const toStep = (size, step) => Math.ceil(size / step) * step
  let shown = null // The boxes on screen. During a drag they are a copy, and so is the Step.
  let step = null
  let stepParts = null // { node, list, rows by box ID }
  let known = '' // What the screen was made from, besides the logic.
  let nodes = new Map() // By ID: { item, box, node, body, lines, grips } or { item, box, node, number, label, ports }
  let picked = null
  let pickedLine = null // Both ends and the exit identify one line.
  let marked = new Set() // Several selected together, all boxes or all blocks of one box. None of them is open.
  let spaceHeld = false // Then dragging moves the view.
  let waiting = null // Ends the wait for a key.
  let pulled = null // A line on its way: { from, exit, x, y, caught }
  let dragging = false
  let room = null // What an open block takes beyond its folded size, and where that starts.
  let moving = false // A box, a block or the Step. Then nothing makes room.
  let spots = new Map() // Where each box, each block and 'step' is without covering another. It is often where the author put it.
  let widths = new Map() // How wide each folded block is drawn: as the widest in its column.
  let held = null // What is being moved, by ID, where the pointer has it: { x, y, width }. Their spots are where they would land.
  let fieldUsed = -1 // The open block's field that had the keyboard last.
  let dropped = { until: 0 }
  let wrong // The blocks that couldn't work something out in it, and why.
  let lit // What ran in the game's last step: the exits taken, by block ID.
  let fitted = false
  let pressedOn = null

  const names = () => JSON.stringify([project.stepsPerSecond].concat(scene.actors.map(actor => [actor.placedId, actor.main, nameOf(actor), (mainOf(actor) || actor).file, ...ownVariables(actor).map(name => [name, typeof actor.values[name]])]).concat(projectItems.filter(item => item.id).map(main => [main.id, main.name, ...variablesOf(main).map(({ name }) => [name, typeof main.values[name]])]))))

  // An edit works on a copy of the boxes and one of the Step, which then take their places.
  function edit(work, redraw = true) {
    const next = structuredClone(project.logic)
    const nextStep = structuredClone(scene.step)
    work(next, nextStep)
    const same = (one, other) => JSON.stringify(one) === JSON.stringify(other)
    const [sameLogic, sameStep] = [same(next, project.logic), same(nextStep, scene.step)]
    if (sameLogic && sameStep) return
    if (!sameLogic) project.logic = next
    if (!sameStep) scene.step = nextStep
    if (!redraw) {
      shown = project.logic
      step = scene.step
      for (const box of shown) {
        for (const item of [box, ...box.blocks]) Object.assign(nodes.get(item.id), { item, box })
        for (const block of box.blocks) nodes.get(block.id).label()
      }
      measure()
      place()
    }
    changed(scene)
  }
  const findIn = (logic, id) => logic.flatMap(box => [box, ...box.blocks]).find(item => item.id === id)
  const boxIn = (logic, id) => logic.find(box => box.id === id || box.blocks.some(block => block.id === id))

  // A box or a block, or the line that leads to a block.
  function pick(id, line = null) {
    if (picked === id && pickedLine === line && !marked.size) return
    marked.clear()
    picked = id
    pickedLine = line
    fieldUsed = -1
    if (id || line) tellPicked(project.logic.some(box => box.id === id) ? id : null, scene)
    build()
  }

  // Building

  function build() {
    stopWaiting()
    // What was typed and couldn't be kept goes now. Its block shows that in red for a moment.
    const wrong = space.querySelector('.logic-field input:invalid')?.closest('.logic-block')
    if (wrong) dropped = { id: Number(wrong.dataset.id), until: performance.now() + 500 }
    shown = project.logic
    step = scene.step
    known = names()
    if (picked && !findIn(shown, picked)) picked = null
    if (pickedLine && !shown.some(box => box.blocks.some(block => block.id === pickedLine.from && block[pickedLine.exit]?.includes(pickedLine.to)))) pickedLine = null
    marked = new Set(picked || pickedLine ? [] : [...marked].filter(id => findIn(shown, id)))
    nodes = new Map()
    space.replaceChildren(stepNode(), ...shown.map(boxNode))
    if (performance.now() < dropped.until) nodes.get(dropped.id)?.node.classList.add('dropped')
    measure()
    place()
  }

  // What runs in each step, in order. Every line stands for a box, wherever that is.
  function stepNode() {
    const node = element('section', '')
    node.className = 'logic-box logic-step'
    const head = element('header', '')
    const rate = document.createElement('input')
    Object.assign(rate, { type: 'number', min: 1, max: mostRate, value: project.stepsPerSecond, title: 'Steps per second' })
    rate.setAttribute('aria-label', rate.title)
    numberField(rate, () => project.stepsPerSecond, value => {
      project.stepsPerSecond = value
      known = names()
      changed(scene)
    })
    const add = element('button', '+')
    add.title = 'Add a box'
    add.setAttribute('aria-label', add.title)
    add.onclick = () => {
      const choices = stepChoices()
      if (choices.length > 1) showChoices(add, choices)
      else addBox()
    }
    head.append(element('strong', 'Step'), rate, element('span', 'per second'), add)
    const list = element('div', '')
    const rows = new Map(step.boxes.map(id => {
      const row = element('div', '')
      row.className = 'logic-row'
      row.dataset.box = id
      row.append(element('i', ''), shown.find(box => box.id === id).name)
      const point = on => nodes.get(id).node.classList.toggle('pointed', on)
      row.onpointerenter = () => point(true)
      row.onpointerleave = () => point(false)
      return [id, row]
    }))
    const last = element('div', 'draw')
    last.className = 'logic-row last'
    node.append(head, list, last)
    stepParts = { node, list, rows }
    return node
  }

  function boxNode(box) {
    const node = element('section', '')
    node.className = 'logic-box'
    node.classList.toggle('picked', picked === box.id)
    node.classList.toggle('marked', marked.has(box.id))
    node.classList.toggle('idle', !step.boxes.includes(box.id))
    const head = element('header', '')
    if (picked === box.id) {
      const input = document.createElement('input')
      input.value = box.name
      input.setAttribute('aria-label', 'Name')
      input.onchange = () => {
        const name = input.value.trim()
        if (name) edit(logic => { findIn(logic, box.id).name = name }, false)
        input.value = nodes.get(box.id).item.name
        const row = stepParts.rows.get(box.id)
        if (row) row.lastChild.data = input.value
      }
      head.append(input)
    } else head.append(element('strong', box.name))
    const add = element('button', '+')
    add.title = 'New block'
    add.setAttribute('aria-label', 'New block')
    add.onclick = () => chooseBlock(add, kind => addBlock(box.id, kind))
    head.append(add)
    const body = element('div', '')
    body.className = 'logic-body'
    body.innerHTML = '<svg aria-hidden="true"><path/><g></g></svg>'
    node.append(head, body)
    node.dataset.id = box.id
    nodes.set(box.id, { item: box, box, node, body, lines: body.querySelector('path'), grips: body.querySelector('g') })
    body.append(...box.blocks.map(block => blockNode(block, box)))
    return node
  }

  function blockNode(block, box) {
    const node = element('div', '')
    node.className = 'logic-block'
    node.dataset.id = block.id
    const open = picked === block.id
    node.classList.toggle('picked', open)
    node.classList.toggle('marked', marked.has(block.id))
    const number = element('i', '')
    const line = element('div', '')
    line.className = 'logic-line'
    const chip = (text, name = '') => {
      const part = element('b', text)
      part.className = name
      return part
    }
    const exits = exitsOf(block)
    const ports = ['in', ...exits].map(side => {
      const port = element('span', '')
      port.className = `logic-port ${side === 'in' ? side : `out ${side}`}`
      if (side !== 'in') port.dataset.exit = side
      return port
    })
    const { name } = blockKinds[block.kind]
    // An open block keeps these, unseen, so opening one never changes its width.
    const said = element('span', '')
    // A path that reaches nothing here is red. Own is the main Actor whose values a block changes, when it reads the path.
    function sayPath(path, own) {
      const from = own === undefined ? meantBy(path, scene.actors) : [readFrom(path, { main: own }, scene.actors)]
      const found = from.some(actor => actor && (actor.values ? Object.hasOwn(valuesOf(actor), path.value) : typeOfPath(path)))
      return chip(pathOf(path), found ? '' : 'gone')
    }
    function sayValue(value, target) {
      if (!isMath(value)) return [isPath(value) ? sayPath(value, mainIdOf(target) || null) : chip(sayLiteral(value))]
      const whole = element('i', '')
      whole.className = 'logic-math'
      whole.append(...sayParts(value, pathOf).map(({ part, text }) => isPath(part) ? sayPath(part, mainIdOf(target) || null) : typeof part === 'number' ? chip(text) : text))
      return [whole]
    }
    const now = () => nodes.get(block.id).item
    const fields = [] // Each one shows what the block says now.
    function options(key) {
      if (key === 'center') return scene.actors.map(actor => [actor.placedId, fullName(actor)])
      return [...new Map(scene.actors.map(actor => [actor.main, thingName(mainOf(actor))]))]
    }
    function chosen(key) {
      return options(key).find(([id]) => id === now()[key])?.[1] ?? (now()[key] ? 'Missing' : '…')
    }
    function actorField(name, key) {
      const button = element('button', chosen(key))
      fields.push(() => { button.textContent = chosen(key) })
      button.onclick = () => showChoices(button, options(key).map(([id, title]) => [title, () => {
        change(item => { item[key] = id })
        root.focus({ preventScroll: true })
      }]))
      return field(name, button)
    }
    function label() {
      const { key, amount, target, test, value } = now()
      const aim = target ? sayPath(target) : chip('…')
      if (block.kind === 'pick') said.replaceChildren(chip(chosen('subject')), 'within', ...sayValue(amount, { actor: now().center }), 'of', chip(chosen('center')))
      if (block.kind === 'destroy') said.replaceChildren('picked', chip(chosen('subject')))
      if ('key' in block) said.replaceChildren(chip(keyLabel(key)))
      if (block.kind === 'add') said.replaceChildren(...sayValue(amount, target), 'to', aim)
      if (block.kind === 'set') said.replaceChildren(aim, 'to', ...sayValue(value, target))
      if (block.kind === 'if') said.replaceChildren(aim, ...onlyTrue() ? [] : [tests[test].name, ...sayValue(value, target)])
      for (const show of fields) show()
    }
    // A boolean is the whole question.
    function onlyTrue() {
      const { target, test, value } = now()
      return !!target && typeOfPath(target) === 'boolean' && test === 'is' && value === true
    }
    const inputs = [ports[0]]
    if (manyInputs(block)) {
      const count = inputsOf(box, block).length
      while (inputs.length <= count) {
        const port = ports[0].cloneNode()
        port.style.top = (inputs.length * row + 4) + 'px'
        inputs.push(port)
        node.append(port)
      }
      node.style.height = inputs.length * row + 'px'
    }
    inputs.forEach((port, index) => { port.dataset.slot = index })
    nodes.set(block.id, { item: block, box, node, number, label, ports, inputs })
    label()
    line.append(number, name, said)
    node.append(...ports, line)
    if (exits.length > 1) {
      node.classList.add('two')
      const second = element('div', '')
      second.className = 'logic-line'
      line.append(element('em', 'true'))
      second.append(element('em', 'false'))
      line.lastChild.dataset.exit = 'next'
      second.lastChild.dataset.exit = 'nextFalse'
      node.append(second)
    }
    if (open && block.kind === 'pick') node.append(actorField('Actor', 'subject'), actorField('Center', 'center'), valueField('Radius', 'amount'))
    if (open && block.kind === 'destroy') node.append(actorField('Picked', 'subject'))
    if (open && 'key' in block) node.append(keyField(block))
    if (open && block.kind === 'add') node.append(valueField('Amount', 'amount'), targetField('To'))
    if (open && block.kind === 'set') node.append(targetField('Set'), valueField('To', 'value'))
    if (open && block.kind === 'if') {
      const value = valueField('With', 'value')
      const compare = testField('Compare')
      const show = () => { compare.hidden = value.hidden = onlyTrue() }
      fields.push(show)
      show()
      node.append(targetField('If'), compare, value)
    }
    return node

    function change(work) {
      edit(logic => work(findIn(logic, block.id)), false)
    }
    function pathField(name, more) {
      const typeNow = () => isPath(more.current()) ? typeOfPath(more.current()) : null
      let type = typeNow() // The next field only has to follow when there was no path, or it was of another type.
      return createPathField(scene, {
        pointed,
        grew() {
          measure() // The block grows with the path.
          place()
        },
        done(whole) {
          const old = type
          type = typeNow()
          leaveField(whole && type !== old)
        },
        zoom: () => view.zoom,
        alive: () => !!nodes.get(block.id)?.node.contains(node.querySelector(`[aria-label="${name}"]`)),
        ...more
      })
    }
    function targetField(name) {
      const { input, sync } = pathField(name, {
        current: () => now().target,
        limits: () => block.kind === 'add' ? { type: 'number' } : {},
        keep: target => change(block => {
          block.target = target
          // Another kind of value can't take what was there.
          const type = target && typeOfPath(target)
          if (block.kind === 'add' || !type || type === typeRead(block.value)) return
          block.value = freshValues[type]
          if (block.kind !== 'if') return
          if (type === 'boolean') Object.assign(block, { test: 'is', value: true })
          else if (!testsFor(type).includes(block.test)) block.test = 'is'
        })
      })
      fields.push(sync)
      return field(name, input)
    }

    // A short list, and then on to the next field.
    function testField(name) {
      const button = element('button', '')
      const show = () => { button.textContent = tests[now().test].name }
      const type = () => now().target && typeOfPath(now().target) || typeRead(now().value)
      const set = test => change(block => { block.test = test })
      let typed = ''
      // Typing one chooses it at once, such as > and then = for ≥. A number after it goes to the next field.
      function typeTest(event) {
        if (event.key.length > 1 || event.ctrlKey || event.metaKey || event.altKey) return false
        const key = event.key.toLowerCase()
        const names = Object.entries(typedTests).filter(([, test]) => testsFor(type()).includes(test))
        const text = [typed + key, key].find(text => names.some(([name]) => name.startsWith(text)) && text !== ' ')
        if (text) {
          typed = text
          const test = names.find(([name]) => name === text)?.[1]
          if (test) {
            set(test)
            if (choices.matches(':popover-open')) [...choices.children].find(choice => choice.textContent === tests[test].name).focus()
          }
          event.preventDefault()
          return true
        }
        if (type() !== 'number' || !/[-.\d]/.test(key)) return false
        if (choices.matches(':popover-open')) choices.hidePopover()
        leaveField(true) // The key itself is typed there.
        return true
      }
      const choices = find('#choices')
      button.onkeydown = typeTest
      button.onclick = () => {
        typed = ''
        showChoices(button, testsFor(type()).map(test => [tests[test].name, () => {
          set(test)
          leaveField(true)
        }]), { chosen: tests[now().test].name, typed: typeTest })
      }
      button.choose = true
      fields.push(show)
      show()
      return field(name, button)
    }

    // Typed as it is, or a path whose value is read in every step, or a calculation with several.
    function valueField(name, key) {
      const type = () => block.kind !== 'add' && now().target && typeOfPath(now().target) || typeRead(now()[key])
      const { input, sync, openList } = pathField(name, {
        current: () => now()[key],
        keep: value => change(block => { block[key] = value }),
        limits: () => ({ type: type(), reader: mainIdOf(block.kind === 'pick' ? { actor: now().center } : now().target) || null }),
        literals: {
          math: () => type() === 'number',
          say: value => isMath(value) || isPath(value) ? sayMath(value, pathOf) : sayLiteral(value),
          read(text) {
            if (type() === 'string') return text
            return { true: true, false: false }[text.trim().toLowerCase()]
          },
          options: () => type() === 'boolean' ? ['true', 'false'] : []
        }
      })
      const more = element('button', '')
      more.className = 'logic-read'
      more.innerHTML = '<svg aria-hidden="true" viewBox="0 0 24 24"><path d="m6 9 6 6 6-6"/></svg>'
      more.title = 'Read a value'
      more.tabIndex = -1 // The arrow down does the same, and Tab goes from the amount to the path.
      more.setAttribute('aria-label', more.title)
      more.onpointerdown = event => event.preventDefault()
      more.onclick = event => {
        event.preventDefault()
        openList()
      }
      fields.push(sync)
      return field(name, input, more)
    }
  }

  // The fields of the open block, in order.
  function openFields() {
    const all = nodes.get(picked)?.node.querySelectorAll('.logic-field input, .logic-field button:not(.logic-read)') || []
    return [...all].filter(control => !control.closest('[hidden]'))
  }
  function enterField(control) {
    if (control.enter) return control.enter()
    control.focus({ preventScroll: true })
    control.select?.()
  }
  // To the next field, or to the space, where the keys are the block's: Delete, and Tab for its fields.
  function leaveField(onward) {
    const next = onward && openFields()[fieldUsed + 1]
    if (next?.choose) {
      next.focus({ preventScroll: true })
      next.click()
    } else if (next) enterField(next)
    else root.focus({ preventScroll: true })
  }
  root.addEventListener('focusin', event => {
    const index = openFields().indexOf(event.target)
    if (index >= 0) fieldUsed = index
  })
  // Finishing a field can show or hide the one after it, so the next is only known then.
  function tabFields(event) {
    const inside = openFields().indexOf(event.target)
    if (inside < 0 && event.target !== root || !openFields().length) return
    const step = event.shiftKey ? -1 : 1
    if (inside >= 0) root.focus({ preventScroll: true })
    const fields = openFields()
    const next = fields[fieldUsed + step] || (inside < 0 && fields.at(event.shiftKey ? -1 : 0))
    if (!next) return
    event.preventDefault()
    enterField(next)
  }

  // A number typed as it is. A wrong one stays in red, and Escape brings the old one back.
  function numberField(input, current, keep) {
    input.required = true
    input.onchange = () => {
      if (!input.validity.valid) return
      if (Number(input.value) !== current()) keep(Number(input.value))
      input.value = current()
    }
    input.onkeydown = event => { if (event.key === 'Escape') input.value = current() }
    let used = false
    input.onpointerdown = () => { used = document.activeElement === input }
    input.onclick = () => { if (!used) input.select() }
  }

  // What can be typed for a comparison.
  const typedTests = { is: 'is', '=': 'is', '==': 'is', 'is not': 'not', '!=': 'not', '≠': 'not', '<': 'less', '>': 'more', '<=': 'most', '≤': 'most', '>=': 'least', '≥': 'least' }

  const sayLiteral = String
  const typeRead = value => isPath(value) ? typeOfPath(value) || 'number' : isMath(value) ? 'number' : typeof value

  function field(name, control, ...more) {
    const row = element('label', '')
    row.className = 'logic-field'
    control.setAttribute('aria-label', name)
    row.append(element('span', name), control, ...more)
    return row
  }

  function stopWaiting() {
    waiting?.()
    waiting = null
  }

  // Click it, then press the key. Escape leaves it as it was.
  function keyField(block) {
    const button = element('button', keyLabel(block.key))
    function assign(code) {
      stopWaiting()
      edit(logic => { findIn(logic, block.id).key = code }, false)
      button.textContent = keyLabel(code)
      root.focus({ preventScroll: true })
    }
    button.onclick = () => {
      if (waiting) return stopWaiting()
      button.textContent = 'press…'
      button.classList.add('waiting')
      const stop = new AbortController()
      waiting = () => {
        stop.abort()
        button.classList.remove('waiting')
        button.textContent = keyLabel(nodes.get(block.id).item.key)
      }
      window.addEventListener('keydown', event => {
        if (event.code === 'F11') return stopWaiting()
        event.preventDefault()
        event.stopImmediatePropagation()
        if (event.code && event.key !== 'Escape') assign(event.code)
        else stopWaiting()
      }, { capture: true, signal: stop.signal })
      button.addEventListener('blur', stopWaiting, { signal: stop.signal })
    }
    const list = element('button', '⌄')
    list.className = 'logic-read'
    list.setAttribute('aria-label', 'Choose key')
    list.onclick = () => {
      stopWaiting()
      const groups = {
        Special: 'Escape Space Tab Enter Backspace Delete Insert CapsLock PrintScreen ScrollLock Pause ContextMenu',
        Navigation: 'ArrowLeft ArrowRight ArrowUp ArrowDown Home End PageUp PageDown',
        Modifiers: 'ShiftLeft ShiftRight ControlLeft ControlRight AltLeft AltRight MetaLeft MetaRight',
        Letters: [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'].map(c => 'Key' + c).join(' '),
        Numbers: [...'0123456789'].map(c => 'Digit' + c).join(' '),
        Function: Array.from({ length: 24 }, (_, i) => 'F' + (i + 1)).filter(key => key !== 'F11').join(' '),
        Numpad: 'NumLock Numpad0 Numpad1 Numpad2 Numpad3 Numpad4 Numpad5 Numpad6 Numpad7 Numpad8 Numpad9 NumpadAdd NumpadSubtract NumpadMultiply NumpadDivide NumpadDecimal NumpadEnter NumpadEqual',
        Punctuation: 'Minus Equal BracketLeft BracketRight Backslash Semicolon Quote Backquote Comma Period Slash IntlBackslash IntlRo IntlYen'
      }
      const choices = find('#choices')
      const search = element('input', '')
      search.placeholder = 'Search keys'
      search.setAttribute('aria-label', 'Search keys')
      search.style.cssText = 'width:100%;padding:6px 10px;position:sticky;top:0;background:var(--panel);color:var(--ink)'
      const rows = []
      for (const [name, keys] of Object.entries(groups)) {
        const group = { name, open: false }
        rows.push(group)
        for (const code of keys.split(' ')) rows.push({ group, code, name: keyLabel(code) })
      }
      const buttons = showChoices(list, rows.map(row => [row.name, () => assign(row.code)]), { focus: false })
      choices.prepend(search)
      choices.onmousedown = event => { if (event.target !== search) event.preventDefault() }
      let visible, index
      function highlight(i) {
        buttons.forEach(b => b.classList.remove('on'))
        index = i
        visible[i]?.classList.add('on')
      }
      function filter() {
        const query = search.value.trim().toLowerCase().replace('ctrl', 'control')
        visible = buttons.filter((item, i) => {
          const row = rows[i]
          if (row.group) {
            item.hidden = query ? ![row.name, row.code].some(word => word.toLowerCase().includes(query)) : !row.group.open
          } else {
            item.hidden = !!query
            item.setAttribute('aria-expanded', String(row.open))
          }
          return !item.hidden
        })
        const exact = visible.findIndex(b => b.textContent.toLowerCase() === query)
        highlight(query ? Math.max(0, exact) : -1)
      }
      buttons.forEach((item, i) => {
        const row = rows[i]
        item.tabIndex = -1
        if (row.group) {
          item.className = 'key-option'
          return
        }
        item.className = 'fold-arrow'
        item.insertAdjacentHTML('afterbegin', '<svg aria-hidden="true" viewBox="0 0 24 24"><path d="m6 9 6 6 6-6"/></svg>')
        item.onclick = () => {
          row.open = !row.open
          filter()
          highlight(visible.indexOf(item))
          search.focus({ preventScroll: true })
        }
      })
      search.oninput = () => {
        filter()
        choices.scrollTop = 0
      }
      search.onkeydown = event => {
        if (event.key === 'Escape') return
        event.stopPropagation()
        const current = visible[index]
        if (event.key === 'Enter') {
          event.preventDefault()
          current?.click()
        }
        if (!search.value && current?.classList.contains('fold-arrow') &&
            (event.key === 'ArrowRight' || event.key === 'ArrowLeft')) {
          event.preventDefault()
          if (current.getAttribute('aria-expanded') !== String(event.key === 'ArrowRight')) current.click()
        }
        if (['ArrowDown','ArrowUp'].includes(event.key) && visible.length) {
          event.preventDefault()
          const start = index < 0 && event.key === 'ArrowUp' ? 0 : index
          highlight((start + (event.key === 'ArrowDown' ? 1 : -1) + visible.length) % visible.length)
          visible[index].scrollIntoView({ block: 'center' })
        }
      }
      filter()
      search.focus({ preventScroll: true })
    }
    return field('Key', button, list)
  }

  function measure() {
    stepParts.node.style.width = ''
    stepParts.node.style.width = `${Math.max(3 * widthStep, toStep(stepParts.node.offsetWidth, widthStep))}px`
    for (const { item, box, node } of nodes.values()) {
      if (item === box) continue
      node.style.width = ''
      node.classList.add('folding')
      const folded = toStep(node.offsetWidth, widthStep)
      node.classList.remove('folding')
      const entry = nodes.get(item.id)
      entry.folded = folded
      // Its column keeps the width it had when it was opened, so nothing there jumps while it is typed in.
      if (picked !== item.id || !entry.settled) entry.settled = folded
      entry.open = toStep(node.offsetWidth, widthStep)
    }
  }

  // Nothing covers anything else. Only the screen moves things over: the places the author chose stay as they are, until something
  // is moved there. Then what is on screen becomes what is kept.
  const idOf = item => item.id || 'step'
  const gap = 2 * logicCell // Enough to see a line between two blocks.
  const toGrid = value => toStep(value, logicCell)
  const blockRect = block => ({ id: block.id, ...spots.get(block.id) || block, width: held?.get(block.id)?.width ?? widths.get(block.id), height: heightOf(block) })
  function boxRect(box) {
    const { x, y } = spots.get(idOf(box)) || box
    if (box === step) return { id: 'step', x, y, width: stepParts.node.offsetWidth, height: stepParts.node.offsetHeight }
    const [width, height] = bodySize(box, true)
    return { id: box.id, x, y, width, height: height + row }
  }
  function findSpots() {
    spots = new Map()
    const drawn = new Map()
    for (const box of shown) {
      // While something is moved, every width stays as it was. Columns settle when it is put down.
      const rects = box.blocks.map(block => moving ? blockRect(block) : { ...blockRect(block), width: nodes.get(block.id).folded, settled: nodes.get(block.id).settled })
      for (const [id, { x, y, width }] of pushAside(rects, gap, toGrid)) {
        spots.set(id, { x, y })
        drawn.set(id, width)
      }
    }
    widths = drawn
    for (const [id, width] of widths) nodes.get(id).node.style.width = `${Math.max(width, nodes.get(id).open)}px`
    for (const [id, spot] of pushApart([step, ...shown].map(boxRect), logicCell, gap, toGrid)) spots.set(id, spot)
  }
  // Keeps what is on screen, in a copy: the blocks of one box, or the boxes and the Step.
  function keepSpots(logic, step, boxId) {
    for (const item of boxId ? findIn(logic, boxId).blocks : [step, ...logic]) Object.assign(item, spots.get(idOf(item)))
  }

  // An open block takes more room than a folded one. What is beside or under it moves over too, and back when it folds.
  const over = (value, [start, more]) => value >= start ? value + more : value
  const back = (value, [start, more]) => value >= start ? Math.max(start, value - more) : value
  function blockAt({ id }, box) {
    if (held?.has(id)) return held.get(id)
    const { x, y } = spots.get(id)
    return room?.box === box.id ? { x: over(x, room.x), y: over(y, room.y) } : { x, y }
  }
  function boxAt(item) {
    if (held?.has(idOf(item))) return held.get(idOf(item))
    const { x, y } = spots.get(idOf(item))
    return room ? { x: over(x, room.boxX), y: over(y, room.boxY) } : { x, y }
  }
  function bodySize(box, folded) {
    let [width, height] = [3 * widthStep, 2 * row]
    for (const block of box.blocks) {
      const { x, y } = folded ? spots.get(block.id) : blockAt(block, box)
      const entry = nodes.get(block.id)
      width = Math.max(width, x + (folded ? widths.get(block.id) : entry.node.offsetWidth) + edge)
      height = Math.max(height, y + (folded ? heightOf(block) : entry.node.offsetHeight) + edge)
      if (folded || !held?.has(block.id)) continue
      // Where it would land is inside too.
      width = Math.max(width, spots.get(block.id).x + widths.get(block.id) + edge)
      height = Math.max(height, spots.get(block.id).y + heightOf(block) + edge)
    }
    return [toStep(width, logicCell), toStep(height, logicCell)]
  }
  function makeRoom() {
    room = null
    const { item, box, node } = nodes.get(picked) || {}
    if (!item || item === box || moving) return
    const folded = widths.get(item.id)
    const [width, height] = bodySize(box, true)
    const [at, corner] = [spots.get(item.id), spots.get(box.id)]
    const none = [Infinity, 0]
    room = { box: box.id, x: [at.x + folded, node.offsetWidth - folded], y: [at.y + heightOf(item), node.offsetHeight - heightOf(item)], boxX: none, boxY: none }
    const [openWidth, openHeight] = bodySize(box)
    room.boxX = [corner.x + width, openWidth - width]
    room.boxY = [corner.y + row + height, openHeight - height]
  }
  // The place to keep for something put there on screen.
  const keptInBox = ([x, y], box) => room?.box === box.id ? [back(x, room.x), back(y, room.y)] : [x, y]
  const keptInSpace = ({ x, y }) => room ? { x: back(x, room.boxX), y: back(y, room.boxY) } : { x, y }

  // Placing: everything that changes while something is dragged.

  function place() {
    space.style.transform = `translate(${view.x}px, ${view.y}px) scale(${view.zoom})`
    const dots = logicCell * (view.zoom < .6 ? 4 : 1) * view.zoom
    root.style.backgroundSize = `${dots}px ${dots}px`
    root.style.backgroundPosition = `${view.x - dots / 2}px ${view.y - dots / 2}px`
    findSpots()
    makeRoom()
    const stepAt = boxAt(step)
    stepParts.node.style.transform = `translate(${stepAt.x}px, ${stepAt.y}px)`
    const rows = step.boxes.map(id => stepParts.rows.get(id))
    if (rows.some((row, i) => row !== stepParts.list.children[i])) stepParts.list.replaceChildren(...rows)
    rows.forEach((row, i) => { row.firstChild.textContent = i + 1 })
    const curve = ([x1, y1], [x2, y2]) => {
      const bend = Math.max(16, Math.abs(x2 - x1) / 2)
      return `M${x1} ${y1}C${x1 + bend} ${y1} ${x2 - bend} ${y2} ${x2} ${y2}`
    }
    for (const box of shown) {
      const { node, body, lines, grips } = nodes.get(box.id)
      const { x, y } = boxAt(box)
      node.style.transform = `translate(${x}px, ${y}px)`
      const order = logicOrder(box)
      for (const block of box.blocks) {
        const { node, number } = nodes.get(block.id)
        const { x, y } = blockAt(block, box)
        node.style.transform = `translate(${x}px, ${y}px)`
        number.textContent = order.indexOf(block.id) + 1
        // Where two touch, only the upper one draws the line between them.
        node.classList.toggle('under', box.blocks.some(other => {
          const above = blockAt(other, box)
          return above.x === x && above.y + heightOf(other) === y
        }))
      }
      const [width, height] = bodySize(box)
      body.style.width = `${width}px`
      body.style.height = `${height}px`
      let path = ''
      let wide = '' // Over each line, a wider one that nobody sees, to click.
      const incoming = new Map(box.blocks.map(b => [b.id, inputsOf(box, b)]))
      for (const block of box.blocks) {
        const { node, ports } = nodes.get(block.id)
        const sources = incoming.get(block.id)
        nodes.get(block.id).inputs.forEach((port, index) => {
          port.classList.toggle('linked', !!sources[index])
          port.classList.toggle('caught', pulled?.caught === block.id && index === (manyInputs(block) ? sources.length : 0))
        })
        const at = blockAt(block, box)
        exitsOf(block).forEach((exit, i) => {
          const pulling = pulled?.from === block.id && pulled.exit === exit
          ports[i + 1].classList.toggle('linked', block[exit].length > 0 || pulling)
          const from = [at.x + node.offsetWidth + reach, at.y + (i + .5) * row]
          for (const next of followersOf(block, box, [exit])) {
            const to = blockAt(next, box)
            const slot = incoming.get(next.id).findIndex(source => source.from === block.id && source.exit === exit)
            const line = curve(from, [to.x - reach, to.y + row * (slot + .5)])
            path += line
            wide += `<path data-to="${next.id}" data-from="${block.id}" data-exit="${exit}" d="${line}"${pickedLine?.to === next.id && pickedLine.from === block.id && pickedLine.exit === exit ? ' class="picked"' : ''}/>`
          }
          if (!pulling) return
          const to = pulled.caught && blockAt(nodes.get(pulled.caught).item, box)
          const slot = to && manyInputs(nodes.get(pulled.caught).item) ? incoming.get(pulled.caught).length : 0
          path += curve(from, to ? [to.x - reach, to.y + row * (slot + .5)] : inBody(pulled, box))
        })
      }
      lines.setAttribute('d', path)
      grips.innerHTML = wide
    }
    showRan()
  }

  // Lights the blocks that ran, the exits and lines they went on through, and the Step's boxes where any of them did.
  function showRan() {
    for (const box of shown) {
      const { grips } = nodes.get(box.id)
      for (const { id } of box.blocks) {
        const { node, inputs, item } = nodes.get(id)
        const sources = inputsOf(box, item)
        inputs.forEach((port, i) => {
          const source = sources[i]
          port.classList.toggle('ran', !!source && !!lit?.get(source.from)?.includes(source.exit))
        })
        const exits = lit?.get(id)
        node.classList.toggle('ran', !!exits)
        node.classList.toggle('wrong', !!wrong?.has(id))
        node.title = wrong?.get(id) || ''
        for (const part of node.querySelectorAll('[data-exit]')) part.classList.toggle('ran', !!exits?.includes(part.dataset.exit))
      }
      for (const line of grips.children) line.classList.toggle('ran', !!lit?.get(Number(line.dataset.from))?.includes(line.dataset.exit))
      stepParts.rows.get(box.id)?.classList.toggle('ran', box.blocks.some(({ id }) => lit?.has(id)))
    }
  }

  // A point of the space, from the corner of what a box holds.
  function inBody({ x, y }, box) {
    const corner = boxAt(box)
    return [x - corner.x, y - corner.y - row]
  }

  // Where the pointer puts something. Ctrl lets go of the grid while it is held, as in a scene.
  const snapped = (value, { ctrlKey }) => ctrlKey ? Math.round(value) : onLogicGrid(value)

  // The same point as the pointer's, in the space.
  function pointIn(event) {
    const bounds = root.getBoundingClientRect()
    return { x: (event.clientX - bounds.left - view.x) / view.zoom, y: (event.clientY - bounds.top - view.y) / view.zoom }
  }

  function fit() {
    const sizes = shown.map(box => {
      const { node } = nodes.get(box.id)
      const { x, y } = boxAt(box)
      return [x, y, x + node.offsetWidth, y + node.offsetHeight]
    })
    const { x, y } = boxAt(step)
    sizes.push([x, y, x + stepParts.node.offsetWidth, y + stepParts.node.offsetHeight])
    if (!root.clientWidth) return
    const [left, top] = [0, 1].map(i => Math.min(...sizes.map(size => size[i])))
    const [right, bottom] = [2, 3].map(i => Math.max(...sizes.map(size => size[i])))
    view.zoom = Math.max(.25, Math.min(1, (root.clientWidth - 56) / (right - left), (root.clientHeight - 32) / (bottom - top)))
    view.x = 16 - left * view.zoom
    view.y = 16 - top * view.zoom
    place()
  }

  // The first time it shows, everything is in sight. Nothing can be measured before that.
  function firstLook() {
    if (fitted || !root.clientWidth) return
    fitted = true
    build()
    fit()
  }

  // Moves the space only when the box, or the Step, isn't all in sight.
  const bringBox = id => bring(nodes.get(id))
  function bring({ item, node }) {
    const at = boxAt(item)
    const sides = [['x', node.offsetWidth, root.clientWidth], ['y', node.offsetHeight, root.clientHeight]]
    for (const [axis, size, room] of sides) {
      const start = view[axis] + at[axis] * view.zoom
      if (start >= 0 && start + size * view.zoom <= room) continue
      view[axis] = Math.max(16, (room - size * view.zoom) / 2) - at[axis] * view.zoom
    }
    place()
  }

  const bottomOf = box => spots.get(box.id).y + row + bodySize(box, true)[1]

  // Making and deleting

  function chooseBlock(anchor, done) {
    showChoices(anchor, blockChoices(done))
  }

  // Under the others, or where a line was let go.
  function addBlock(boxId, kind, at, from, exit) {
    const box = nodes.get(boxId).item
    const bottom = Math.max(0, ...box.blocks.map(block => block.y + heightOf(block))) // The one that is open folds now.
    const id = nextLogicId(project.logic)
    const { x, y } = at || { x: edge, y: bottom + edge }
    picked = id
    pickedLine = null
    tellPicked(null, scene)
    edit(logic => {
      keepSpots(logic, null, boxId)
      const box = findIn(logic, boxId)
      const block = { id, kind, x: Math.max(edge, x), y: Math.max(edge, y), next: [], ...structuredClone(blockKinds[kind].start) }
      box.blocks.push(block)
      if (from) connectBlocks(box, findIn(logic, from), block, exit)
    })
    const control = nodes.get(id).node.querySelector('input, button')
    if (!control) return root.focus({ preventScroll: true })
    control.focus({ preventScroll: true })
    if (control.tagName === 'BUTTON') control.click()
    else control.select()
  }

  const moveButton = root.querySelector('.logic-move')
  moveButton.onclick = move
  function showPlace(inTab) {
    moveButton.title = inTab ? 'Move under the scene' : 'Move to a tab'
    moveButton.setAttribute('aria-label', moveButton.title)
    moveButton.querySelector('path').setAttribute('d', inTab ? 'M3 4h18v16H3zM3 13h18' : 'M14 4h6v6M20 4l-9 9M10 5H4v15h15v-6')
  }

  root.querySelector('.logic-new').onclick = () => addBox()
  // A new box, or one that this Step doesn't have yet.
  function stepChoices() {
    const others = project.logic.filter(box => !scene.step.boxes.includes(box.id))
    return [['New box', () => addBox()], ...others.length ? ['Boxes'] : [], ...others.map(({ id, name }) => [name, () => addToStep(id)])]
  }
  function addToStep(id) {
    edit((logic, step) => step.boxes.push(id))
  }
  function removeFromStep(id) {
    edit((logic, step) => { step.boxes = step.boxes.filter(other => other !== id) })
  }
  const blockChoices = done => Object.entries(blockKinds).map(([kind, { name }]) => [name, () => done(kind)])

  // Under the others, or where the pointer was.
  function addBox(at) {
    firstLook()
    const id = nextLogicId(project.logic)
    const bottoms = shown.map(bottomOf)
    const name = unusedBoxName('Box')
    const x = onLogicGrid(step.x + stepParts.node.offsetWidth + row)
    picked = id
    pickedLine = null
    edit((logic, step) => {
      keepSpots(logic, step)
      logic.push({ id, name, ...at || { x, y: onLogicGrid(bottoms.length ? Math.max(...bottoms) + row : step.y) }, blocks: [] })
      step.boxes.push(id)
    })
    tellPicked(id, scene)
    bringBox(id)
    renameBox(id)
  }
  function renameBox(id) {
    const input = nodes.get(id).node.querySelector('header input')
    input.focus({ preventScroll: true })
    input.select()
  }

  function removePicked() {
    const id = picked
    const line = pickedLine
    picked = pickedLine = null
    if (line) edit(logic => unlink(boxIn(logic, line.to), line.to, line))
    if (!id) return
    if (project.logic.some(box => box.id === id)) {
      deleteBox(id)
      changed(scene)
    } else edit(logic => {
      const box = boxIn(logic, id)
      connectBlocks(box, null, findIn(logic, id))
      box.blocks = box.blocks.filter(block => block.id !== id)
    })
    root.focus({ preventScroll: true })
  }

  // Several at once: all boxes, or all blocks of one box.
  function removeMarked() {
    const ids = [...marked]
    marked.clear()
    if (project.logic.some(box => box.id === ids[0])) {
      ids.forEach(deleteBox)
      changed(scene)
    } else edit(logic => {
      const box = boxIn(logic, ids[0])
      for (const id of ids) connectBlocks(box, null, findIn(logic, id))
      box.blocks = box.blocks.filter(block => !ids.includes(block.id))
    })
    root.focus({ preventScroll: true })
  }

  function mark(ids) {
    picked = pickedLine = null
    marked = ids
    fieldUsed = -1
    tellPicked(null, scene)
    build()
  }
  function unmark() {
    if (marked.size) mark(new Set())
  }
  // Shift and a click adds one or takes it away. A box and a block, or blocks of two boxes, are never selected together.
  function toggle(id) {
    const among = id => boxIn(project.logic, id).id === id ? 'boxes' : boxIn(project.logic, id).id
    const ids = new Set(marked.size ? marked : picked ? [picked] : [])
    if ([...ids].some(other => among(other) !== among(id))) ids.clear()
    if (!ids.delete(id)) ids.add(id)
    mark(ids)
  }

  // A box comes with its blocks, and a block with everything after it. The copies go under the others.
  function duplicatePicked() {
    const box = picked && boxIn(project.logic, picked)
    if (!box) return
    if (box.id === picked) return duplicateBox(box)
    const first = findIn(box.blocks.length ? [box] : [], picked)
    const chain = [first]
    for (const block of chain) {
      for (const next of followersOf(block, box)) if (!chain.includes(next)) chain.push(next)
    }
    const top = Math.min(...chain.map(block => block.y))
    const bottom = Math.max(...box.blocks.map(block => block.y + heightOf(block)))
    const start = nextLogicId(project.logic)
    const copyOf = id => start + chain.findIndex(block => block.id === id)
    picked = start
    edit(logic => {
      const copies = chain.map(block => ({ ...copyBlock(block, copyOf), y: block.y - top + bottom + edge }))
      boxIn(logic, first.id).blocks.push(...copies)
    })
  }

  function copyBlock(block, copyOf) {
    const copy = { ...structuredClone(block), id: copyOf(block.id) }
    for (const exit of exitsOf(block)) copy[exit] = block[exit].map(copyOf)
    return copy
  }

  function duplicateBox(box) {
    const start = nextLogicId(project.logic)
    const copyOf = id => start + 1 + box.blocks.findIndex(block => block.id === id)
    const bottom = Math.max(...shown.map(bottomOf))
    picked = start
    edit((logic, step) => {
      const blocks = box.blocks.map(block => copyBlock(block, copyOf))
      logic.push({ ...box, id: start, name: unusedBoxName(box.name.replace(/ \d+$/, '')), y: onLogicGrid(bottom + row), blocks })
      if (step.boxes.includes(box.id)) step.boxes.splice(step.boxes.indexOf(box.id) + 1, 0, start)
    })
  }

  giveMenu(root, event => {
    if (dragging || event.target.closest('.logic-new, .logic-move')) return null
    if (root.contains(document.activeElement)) document.activeElement.blur() // Finishes what was being typed.
    root.focus({ preventScroll: true })
    const point = pointIn(event)
    const listed = Number(event.target.closest('.logic-row')?.dataset.box)
    if (listed) return [['Go to', () => goTo(listed)], ['Remove from Step', () => removeFromStep(listed)]]
    if (event.target.closest('.logic-step')) return stepChoices()
    const line = selectedWire(event.target)
    const id = !line && Number(event.target.closest('[data-id]')?.dataset.id) || null
    // Worked out before picking, which can fold a block.
    const inside = id && boxIn(shown, id)
    const [x, y] = inside ? keptInBox(inBody(point, inside), inside) : []
    const place = keptInSpace(point)
    if (marked.has(id)) return [['Delete', removeMarked]]
    pick(id, line)
    const edits = [['Duplicate', duplicatePicked], ['Delete', removePicked]]
    if (line) return [['Delete', removePicked]]
    if (!id) return [['New box', () => addBox({ x: onLogicGrid(place.x), y: onLogicGrid(place.y) })]]
    const { item, box } = nodes.get(id)
    if (item !== box) return edits
    const at = y < 0 ? null : { x: onLogicGrid(x), y: onLogicGrid(y - row / 2) }
    const use = step.boxes.includes(id) ? ['Remove from Step', () => removeFromStep(id)] : ['Add to Step', () => addToStep(id)]
    return [['Rename', () => renameBox(id)], ...edits, use, 'New block', ...blockChoices(kind => addBlock(id, kind, at))]
  })

  // The pointer

  root.onpointerdown = event => {
    if (dragging || event.button > 1) return
    const { target } = event
    if (target.closest('input, button')) return
    event.preventDefault()
    if (root.contains(document.activeElement)) document.activeElement.blur()
    root.focus({ preventScroll: true })
    pressedOn = null
    if (event.button || spaceHeld) return pan(event)
    if (target.closest('.logic-step')) {
      pressedOn = true
      const id = Number(target.closest('.logic-row')?.dataset.box)
      unmark()
      return id ? moveRow(event, id) : moveItem(event, 'step')
    }
    const port = target.closest('.logic-port')
    const block = target.closest('.logic-block')
    const head = target.closest('.logic-box > header')
    const id = Number((port || block || head)?.closest('[data-id]').dataset.id) || null
    pressedOn = id
    if (port) {
      unmark()
      return pullLine(event, id, port.dataset.exit, Number(port.dataset.slot))
    }
    if (id && event.shiftKey) return toggle(id)
    if (id && marked.has(id)) return moveItem(event, id, [...marked])
    if (id) {
      unmark()
      return moveItem(event, id)
    }
    const line = selectedWire(target)
    const click = () => {
      pick(null, line)
      tellPicked(null, scene)
    }
    // A finger has no other way to move the view, so it doesn't draw a selection.
    if (event.pointerType === 'touch') return pan(event, click)
    markArea(event, Number(target.closest('.logic-box')?.dataset.id) || null, click)
  }

  function pan(event, click) {
    const start = { x: view.x - event.clientX, y: view.y - event.clientY }
    drag(event, at => {
      view.x = start.x + at.clientX
      view.y = start.y + at.clientY
    }, moved => {
      if (!moved) click?.()
    })
  }

  // Selects what a line drawn by hand crosses or goes around: the blocks of the box it started in, or else boxes.
  function markArea(event, boxId, click) {
    const lasso = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
    lasso.classList.add('logic-lasso')
    lasso.innerHTML = '<path/><path/>'
    const [area, stroke] = lasso.children
    const points = [[event.clientX, event.clientY]]
    drag(event, at => {
      if (!lasso.isConnected) {
        pick(null)
        tellPicked(null, scene)
        root.append(lasso)
      }
      points.push([at.clientX, at.clientY])
      const corner = root.getBoundingClientRect()
      const line = `M${points.map(([x, y]) => `${x - corner.left} ${y - corner.top}`).join('L')}`
      stroke.setAttribute('d', line)
      area.setAttribute('d', `${line}Z`) // Closed straight back to where it started.
      marked = new Set((boxId ? nodes.get(boxId).item.blocks : shown).map(item => item.id).filter(id => lassoes(points, nodes.get(id).node.getBoundingClientRect())))
      for (const [id, { node }] of nodes) node.classList.toggle('marked', marked.has(id))
    }, (moved, done) => {
      lasso.remove()
      if (!moved) click()
      else if (!done) pick(null)
    })
  }

  // Calls move while the pointer moves, and end once. Escape and a lost pointer end it as not done.
  function drag(event, move, end) {
    dragging = true
    root.setPointerCapture(event.pointerId)
    const stop = new AbortController()
    let moved = false
    const on = (target, type, work, options) => target.addEventListener(type, at => {
      if (at.pointerId === undefined || at.pointerId === event.pointerId) work(at)
    }, { signal: stop.signal, ...options })
    function finish(done) {
      stop.abort()
      dragging = false
      if (root.hasPointerCapture(event.pointerId)) root.releasePointerCapture(event.pointerId)
      end(moved, done)
    }
    on(root, 'pointermove', at => {
      if (!moved && Math.hypot(at.clientX - event.clientX, at.clientY - event.clientY) < 4) return
      moved = true
      move(at)
      place()
    })
    on(root, 'pointerup', at => finish(at))
    on(root, 'pointercancel', () => finish(null))
    on(window, 'keydown', key => {
      key.preventDefault()
      key.stopImmediatePropagation()
      if (key.key === 'Escape') finish(null)
    }, { capture: true })
  }

  // The screen shows a copy while something is dragged. Without an edit, build goes back to the scene's own.
  function showCopy() {
    shown = structuredClone(shown)
    step = structuredClone(step)
    keepSpots(shown, step)
    for (const box of shown) keepSpots(shown, null, box.id)
    for (const box of shown) for (const item of [box, ...box.blocks]) Object.assign(nodes.get(item.id), { item, box })
  }

  // Follows the pointer, with an outline where it would land. That is somewhere else only when it is over another one.
  // Several selected ones go together, and stay as far apart as they were.
  function moveItem(event, id, ids = [id]) {
    const isStep = id === 'step'
    const { box } = nodes.get(id) || {}
    const inBox = !!box && box.id !== id
    const from = new Map(ids.map(each => [each, isStep ? boxAt(step) : inBox ? blockAt(nodes.get(each).item, box) : boxAt(nodes.get(each).box)]))
    // Blocks are as wide as the widest of the moved ones in their column, whatever stays behind.
    const sizes = new Map()
    if (inBox) {
      const moved = ids.map(each => ({ id: each, ...from.get(each), height: heightOf(nodes.get(each).item), settled: nodes.get(each).folded }))
      for (const column of Map.groupBy(moved, item => item.x).values()) {
        for (const stack of stacks(column)) for (const item of stack) sizes.set(item.id, widest(stack))
      }
    }
    showCopy()
    const itemOf = each => isStep ? step : nodes.get(each).item
    const least = inBox ? edge : -Infinity
    const landings = new Map(ids.map(each => [each, element('div', '')]))
    for (const landing of landings.values()) landing.className = 'logic-landing'
    drag(event, at => {
      moving = true
      const start = from.get(id)
      const [dx, dy] = [['x', at.clientX - event.clientX], ['y', at.clientY - event.clientY]].map(([axis, moved]) =>
        Math.max(least - Math.min(...ids.map(each => from.get(each)[axis])), snapped(start[axis] + moved / view.zoom, at) - start[axis]))
      held = new Map(ids.map(each => [each, { x: from.get(each).x + dx, y: from.get(each).y + dy, width: sizes.get(each) }]))
      const rects = inBox ? nodes.get(id).box.blocks.map(blockRect) : [step, ...shown].map(boxRect)
      const own = rects.filter(rect => held.has(rect.id)).map(rect => ({ ...rect, x: held.get(rect.id).x, y: held.get(rect.id).y }))
      const others = rects.filter(rect => !held.has(rect.id))
      const shift = freeShift(own, others, inBox ? { gapX: gap, room: logicCell, least } : { gapX: logicCell, gapY: logicCell, room: gap, least })
      for (const rect of own) {
        const spot = { x: rect.x + shift.x, y: rect.y + shift.y }
        Object.assign(itemOf(rect.id), spot)
        const landing = landings.get(rect.id)
        if (!landing.isConnected) (inBox ? nodes.get(box.id).body : space).append(landing)
        landing.hidden = !shift.x && !shift.y
        Object.assign(landing.style, { transform: `translate(${spot.x}px, ${spot.y}px)`, width: `${rect.width}px`, height: `${rect.height}px` })
      }
    }, (moved, done) => {
      moving = false
      held = null
      for (const landing of landings.values()) landing.remove()
      if (moved && picked !== id) picked = null // Folds what was open, so nothing moves over where this was put.
      const places = ids.map(each => [each, { x: itemOf(each).x, y: itemOf(each).y }])
      if (moved && done) {
        edit((logic, step) => {
          keepSpots(logic, step, inBox ? box.id : null)
          for (const [each, spot] of places) Object.assign(isStep ? step : findIn(logic, each), spot)
        })
      }
      build()
      if (!moved && (done || isStep)) pick(isStep ? null : id)
    })
  }

  // The same list with a box at the line under the pointer.
  function boxesWith(boxes, id, event) {
    const others = boxes.filter(other => other !== id)
    const index = Math.floor((pointIn(event).y - boxAt(step).y - row) / row)
    return others.toSpliced(Math.max(0, Math.min(others.length, index)), 0, id)
  }

  // A line of the Step goes where it is dragged, and a click goes to its box.
  function moveRow(event, id) {
    showCopy()
    const line = stepParts.rows.get(id)
    drag(event, at => {
      line.classList.add('dragged')
      step.boxes = boxesWith(step.boxes, id, at)
    }, (moved, done) => {
      const { boxes } = step
      if (moved && done && String(boxes) !== String(scene.step.boxes)) edit((logic, step) => { step.boxes = boxes })
      build()
      if (!moved && done) goTo(id)
    })
  }
  function goTo(id) {
    pick(id)
    bringBox(id)
  }

  // The block whose circle a pulled line jumps to: the nearest that can take it, in pixels of the screen at any zoom.
  // The one that has it already counts as closer, so the line doesn't flicker between two places.
  function caughtBy(event, from, held) {
    const { item, box } = nodes.get(from)
    let nearest = null
    let least = 16
    for (const block of box.blocks) {
      if (!canConnect(box, item, block)) continue
      const { left, right, top, bottom } = nodes.get(block.id).inputs.at(-1).getBoundingClientRect()
      const distance = Math.hypot(event.clientX - (left + right) / 2, event.clientY - (top + bottom) / 2) - (block.id === held ? 8 : 0)
      if (distance > least) continue
      least = distance
      nearest = block.id
    }
    return nearest
  }

  // From the right side a new line starts. From the left side the line that is there comes off.
  function pullLine(event, id, exit, slot) {
    const { box } = nodes.get(id)
    const incoming = !exit
    const source = incoming && inputsOf(box, nodes.get(id).item)[slot]
    const from = incoming ? source?.from : id
    if (!from) return moveItem(event, id)
    if (incoming) exit = source.exit
    drag(event, at => {
      if (!pulled) {
        showCopy()
        if (incoming) unlink(nodes.get(id).box, id, source)
      }
      pulled = { from, exit, ...pointIn(at), caught: caughtBy(at, from, pulled?.caught) }
    }, (moved, done) => {
      const caught = pulled?.caught
      pulled = null
      build()
      if (!moved || !done) return
      const over = document.elementFromPoint(done.clientX, done.clientY)
      const other = caught || Number(over?.closest('.logic-block')?.dataset.id) || null
      const land = () => {
        const entry = nodes.get(other)
        if (!entry) return
        const index = inputsOf(entry.box, entry.item).findIndex(s => s.from === from && s.exit === exit)
        entry.inputs[index]?.classList.add('landed')
      } // Its dot grows until the circle is full.
      if (incoming && other === id) return land() // Back where it was.
      const { item, box } = nodes.get(from)
      const target = box.blocks.find(block => block.id === other)
      if (target) {
        if (!canConnect(box, item, target)) return
        edit(logic => {
          const box = boxIn(logic, from)
          if (incoming) unlink(box, id, source)
          connectBlocks(box, findIn(logic, from), findIn(logic, other), exit)
        })
        return land()
      }
      if (incoming) return edit(logic => unlink(boxIn(logic, from), id, source))
      if (!root.contains(over)) return
      const [x, y] = keptInBox(inBody(pointIn(done), box), box)
      const at = { x: snapped(x, done), y: snapped(y - row / 2, done) }
      const spot = { getBoundingClientRect: () => ({ left: done.clientX, bottom: done.clientY }) }
      chooseBlock(spot, kind => addBlock(box.id, kind, at, from, exit))
    })
  }

  root.addEventListener('wheel', event => {
    event.preventDefault()
    if (dragging) return
    const pixels = event.deltaY * [1, 33, 400][event.deltaMode]
    const before = pointIn(event)
    view.zoom = Math.max(.25, Math.min(2, view.zoom * Math.exp(-Math.max(-240, Math.min(240, pixels)) * (event.ctrlKey ? .01 : .0016))))
    const after = pointIn(event)
    view.x += (after.x - before.x) * view.zoom
    view.y += (after.y - before.y) * view.zoom
    place()
  }, { passive: false })
  root.onmousedown = event => { if (event.button === 1) event.preventDefault() }
  // The pointer is captured, so every double-click arrives here.
  root.ondblclick = event => { if (!pressedOn && event.target === root) fit() }

  root.onkeydown = event => {
    if (event.key === 'Tab') return tabFields(event)
    if (event.target.matches('input')) {
      // Enter finishes the field, so the keys are the block's again.
      if (event.key === 'Enter' && event.target.validity.valid && !find('#choices').matches(':popover-open')) root.focus({ preventScroll: true })
      return
    }
    const combined = event.ctrlKey || event.metaKey
    const key = event.key.toLowerCase()
    if (isDelete(event)) marked.size ? removeMarked() : removePicked()
    else if (combined && !event.shiftKey && !event.altKey && key === 'd') duplicatePicked()
    else if (key === 'escape' && (picked || pickedLine || marked.size)) pick(null)
    else if (!combined && !event.altKey && key === 'f') fit()
    else return
    event.preventDefault()
    event.stopPropagation()
  }
  // Leaving the space for another part of the workspace folds the open block.
  root.addEventListener('focusout', () => setTimeout(() => {
    const now = document.activeElement
    if ((picked || pickedLine || marked.size) && !dragging && now !== document.body && !root.contains(now) && !find('#choices').contains(now)) pick(null)
  }))

  // Space held down turns a drag into moving the view, for a mouse or a touchpad without a middle button.
  function holdSpace(on) {
    spaceHeld = on
    root.classList.toggle('panning', on)
  }
  window.addEventListener('keydown', event => {
    if (event.code !== 'Space' || event.target.matches('input, textarea, button') || !root.matches(':hover')) return
    event.preventDefault()
    holdSpace(true)
  })
  window.addEventListener('keyup', event => { if (event.code === 'Space') holdSpace(false) })
  window.addEventListener('blur', () => holdSpace(false))

  new ResizeObserver(firstLook).observe(root)
  document.fonts.ready.then(() => { if (fitted && !dragging) { measure(); place() } })

  // Called often, so it only builds again when something it shows is different.
  function refresh(ran, failed) {
    if (!dragging && (shown !== project.logic || step !== scene.step || known !== names())) build()
    const same = String(lit && [...lit]) === String(ran && [...ran]) && String(wrong && [...wrong]) === String(failed && [...failed])
    lit = ran
    wrong = failed
    if (!same && !dragging) showRan()
  }

  // For the project's tree: going to a box, and carrying one here. It shows in the Step where it would land.
  function visit(id) {
    firstLook()
    root.focus({ preventScroll: true })
    goTo(id)
  }
  let carrying = false
  function showBox(id, at) {
    firstLook()
    if (!carrying) bring({ item: step, node: stepParts.node })
    carrying = true
    const { left, right, top, bottom } = stepParts.node.getBoundingClientRect()
    const landing = at.clientX >= left && at.clientX < right && at.clientY >= top && at.clientY < bottom
    const boxes = landing ? boxesWith(scene.step.boxes, id, at) : scene.step.boxes
    if (String(boxes) !== String(step.boxes)) showStep({ ...scene.step, boxes }, id)
    dragging = true
    return landing
  }
  function dropBox(done) {
    const { boxes } = step
    carrying = dragging = false
    if (done) edit((logic, step) => { step.boxes = boxes })
    build()
  }
  function showStep(next, id) {
    const before = stepParts.node
    step = next
    before.replaceWith(stepNode())
    stepParts.rows.get(id)?.classList.add('dragged')
    measure()
    place()
  }

  return { root, refresh, showPlace, goTo: visit, addBox: () => addBox(), showBox, dropBox }
}

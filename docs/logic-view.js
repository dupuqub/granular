// Logic in Stage: a flat, free space with the scene's Step and the project's boxes, blocks and lines. Changes those and nothing else.
function createLogicView(scene, { picked: tellPicked, changed, pointed }) {
  const root = element('div', '')
  root.className = 'logic'
  root.tabIndex = -1
  root.innerHTML = `
    <div class="logic-space"></div>
    <button class="logic-new" aria-label="New box" title="New box">+</button>`
  const space = root.querySelector('.logic-space')
  const view = { x: 16, y: 16, zoom: 1 }
  const edge = logicCell // How close to a box's side a block may be.
  const row = 2 * logicCell // The height of a folded block, and of a box's heading.
  const widthStep = 6 * logicCell // Blocks are this wide or a multiple of it, so similar ones are equal.
  const reach = 3.5 // From a circle's center to where a line meets its edge.
  const toStep = (size, step) => Math.ceil(size / step) * step
  const measuring = document.createElement('canvas').getContext('2d')
  let shown = null // The boxes on screen. During a drag they are a copy, and so is the Step.
  let step = null
  let stepParts = null // { node, list, rows by box ID }
  let known = '' // What the screen was made from, besides the logic.
  let nodes = new Map() // By ID: { item, box, node, body, lines, grips } or { item, box, node, number, label, ports }
  let picked = null
  let pickedLine = null // The ID of the block it leads to.
  let waiting = null // Ends the wait for a key.
  let pulled = null // A line on its way: { from, x, y }
  let dragging = false
  let fitted = false
  let pressedOn = null

  const names = () => JSON.stringify([project.stepsPerSecond].concat(scene.actors.map(actor => [actor.placedId, actor.main, nameOf(actor), (mainOf(actor) || actor).file]).concat(projectItems.filter(item => item.id).map(main => [main.id, main.name]))))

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
    if (picked === id && pickedLine === line) return
    picked = id
    pickedLine = line
    if (id || line) tellPicked()
    build()
  }

  // Building

  function build() {
    stopWaiting()
    shown = project.logic
    step = scene.step
    known = names()
    if (picked && !findIn(shown, picked)) picked = null
    if (pickedLine && !shown.some(box => box.blocks.some(block => block.next.includes(pickedLine)))) pickedLine = null
    nodes = new Map()
    space.replaceChildren(stepNode(), ...shown.map(boxNode))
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
    rate.onchange = () => {
      if (rate.value && rate.validity.valid && Number(rate.value) !== project.stepsPerSecond) {
        project.stepsPerSecond = Number(rate.value)
        known = names()
        changed(scene)
      }
      rate.value = project.stepsPerSecond
    }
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
    const number = element('i', '')
    const line = element('div', '')
    line.className = 'logic-line'
    const chip = (text, name = '') => {
      const part = element('b', text)
      part.className = name
      return part
    }
    const [before, after] = ['in', 'out'].map(side => {
      const port = element('span', '')
      port.className = `logic-port ${side}`
      return port
    })
    const { name } = blockKinds[block.kind]
    // An open block keeps these, unseen, so opening one never changes its width.
    const said = element('span', '')
    function label() {
      const { key, amount, target } = nodes.get(block.id).item
      const gone = target && !scene.actors.some(actor => target.main ? actor.main === target.main : actor.placedId === target.actor)
      if (block.kind === 'held') said.replaceChildren(chip(keyLabel(key)))
      if (block.kind === 'add') said.replaceChildren(chip(amount), 'to', chip(target ? pathOf(target) : '…', gone ? 'gone' : ''))
    }
    nodes.set(block.id, { item: block, box, node, number, label, ports: [before, after] })
    label()
    line.append(number, name, said)
    node.append(before, line, after)
    if (open && block.kind === 'held') node.append(field('Key', keyField(block)))
    if (open && block.kind === 'add') node.append(field('Amount', amountField(block)), field('To', pathField(block)))
    return node
  }

  function field(name, control) {
    const row = element('label', '')
    row.className = 'logic-field'
    control.setAttribute('aria-label', name)
    row.append(element('span', name), control)
    return row
  }

  function stopWaiting() {
    waiting?.()
    waiting = null
  }

  // Click it, then press the key. Escape leaves it as it was.
  function keyField(block) {
    const button = element('button', keyLabel(block.key))
    button.onclick = () => {
      if (waiting) return stopWaiting()
      button.textContent = 'press a key'
      button.classList.add('waiting')
      const stop = new AbortController()
      waiting = () => {
        stop.abort()
        button.classList.remove('waiting')
        button.textContent = keyLabel(nodes.get(block.id).item.key)
      }
      window.addEventListener('keydown', event => {
        event.preventDefault()
        event.stopImmediatePropagation()
        if (event.code && event.key !== 'Escape') edit(logic => { findIn(logic, block.id).key = event.code }, false)
        stopWaiting()
      }, { capture: true, signal: stop.signal })
      button.addEventListener('blur', stopWaiting, { signal: stop.signal })
    }
    return button
  }

  function amountField(block) {
    const input = document.createElement('input')
    input.type = 'number'
    input.step = 'any'
    input.value = block.amount
    input.onchange = () => {
      if (input.value && input.validity.valid) edit(logic => { findIn(logic, block.id).amount = Number(input.value) }, false)
      input.value = nodes.get(block.id).item.amount
    }
    return input
  }

  // One part at a time. The part under the pointer, or the next one to choose, has its own short list. Typing narrows that list.
  // The scene's logic only changes when the path is whole.
  function pathField(block) {
    const input = document.createElement('input')
    input.spellcheck = false
    input.autocomplete = 'off'
    input.placeholder = 'Actor.position.x'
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

    const current = () => nodes.get(block.id).item.target
    const typed = () => input.value.slice(head.length, input.value.length - tail.length)
    const close = () => find('#choices').hidePopover()

    // All is never written: a path without an ID means every one. One that has a name of its own goes by that.
    function written({ kind, chosen }) {
      const { actor } = pathSteps(scene, wanted)
      return kind === 'id' && chosen === everyOne ? '' : kind === 'name' && chosen && actor ? nameOf(actor) : chosen || ''
    }
    function labelOf(option) {
      const own = steps[at].kind === 'id' && scene.actors.find(actor => String(actor.placedId) === option)?.name
      return own ? `${option} ${own}` : option
    }

    // Shows the path with one of its parts ready to change. Parts after one that is still missing stay in sight.
    function goTo(index) {
      steps = pathSteps(scene, wanted).steps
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
      input.style.minWidth = `calc(${Math.max(opened.length, input.placeholder.length) + 1}ch + 16px)`
      if (!input.isConnected) return
      measure() // The block grows with the path.
      place()
    }

    function startOver() {
      const target = current()
      wanted = target ? partsOf(target) : {}
      goTo(Infinity)
    }

    function mark(index) {
      marked = index
      buttons.forEach((button, i) => button.classList.toggle('on', i === index))
      buttons[index]?.scrollIntoView({ block: 'nearest' })
    }

    // Shows in the picture which Actor an option means.
    function point(option) {
      const { kind } = steps[at]
      const { actor } = kind === 'name' || kind === 'id' ? pathSteps(scene, { ...wanted, id: null, [kind]: option }) : {}
      pointed(actor || null)
    }

    function list(text) {
      const { chosen, options: all } = steps[at]
      const starts = option => plain(labelOf(option)).startsWith(plain(text))
      options = all.filter(option => plain(labelOf(option)).includes(plain(text))).sort((a, b) => starts(b) - starts(a))
      pointed(null)
      if (!options.length) return close()
      const style = getComputedStyle(input)
      measuring.font = style.font
      const anchor = { getBoundingClientRect() {
        const { left, top, bottom } = input.getBoundingClientRect()
        const start = parseFloat(style.paddingLeft) + measuring.measureText(head).width - input.scrollLeft
        return { left: left + start * view.zoom - 13, top, bottom } // 13 puts the list's words under the part.
      } }
      buttons = showChoices(anchor, options.map(option => [labelOf(option), () => take(option)]), { focus: false, closed: () => pointed(null) })
      buttons.forEach((button, i) => { button.onpointerenter = () => { mark(i); point(options[i]) } })
      mark(text || !input.value ? 0 : Math.max(0, options.indexOf(chosen)))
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
      if (JSON.stringify(target) !== JSON.stringify(current())) edit(logic => { findIn(logic, block.id).target = target }, false)
      settle()
    }

    // Whatever comes after stays if it can. Otherwise its list is next.
    function take(option, onward = false) {
      wanted[steps[at].kind] = option
      const { steps: now, target } = pathSteps(scene, wanted)
      // Choosing among several things of one kind always asks which.
      if (steps[at].kind === 'name' && now[1]?.kind === 'id') return open(1)
      if (onward && at + 1 < now.length) open(at + 1)
      else if (target) {
        keep(target)
        root.focus({ preventScroll: true }) // Done, so Delete is the block's again.
      } else open(now.length - 1)
    }

    input.onpointerdown = () => { input.pressed = true }
    input.onfocus = () => { if (!input.pressed && !pathSteps(scene, wanted).target) open(at) }
    input.onclick = () => {
      input.pressed = false
      const caret = input.selectionStart
      startOver()
      let end = 0
      const index = steps.findIndex(step => written(step) && caret <= (end += before[step.kind].length + written(step).length))
      open(index < 0 ? Infinity : index)
    }
    // A dot, or a space before an ID, takes the marked option and goes on, unless a name has it too.
    input.addEventListener('beforeinput', event => {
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
      list(typed())
      if (!value) mark(-1)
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
        if (!finish() && showing && options[marked]) take(options[marked])
      } else if (event.key === 'Escape') settle()
      else return
      event.preventDefault()
    }

    // Keeps what is written when it is a whole path, or nothing at all.
    function finish() {
      const text = plain(input.value)
      const path = logicPaths(scene).find(({ path }) => plain(path) === text)
      const option = input.value === opened ? steps[at].chosen : steps[at].options.find(option => plain(option) === plain(typed()))
      const target = option && pathSteps(scene, { ...wanted, [steps[at].kind]: option }).target
      const moved = find('#choices').matches(':popover-open') && options[marked] !== option && marked >= 0
      if (moved && option) return false // The arrows went to another one.
      if (!text) keep(null)
      else if (target || path) keep(target || path.target)
      else return false
      return true
    }
    input.onblur = () => {
      input.pressed = false
      if (!nodes.get(block.id)?.node.contains(input)) return // It was drawn again, such as by undo.
      mark(-1)
      if (!finish()) startOver()
      close()
    }

    startOver()
    return input
  }

  function measure() {
    stepParts.node.style.width = ''
    stepParts.node.style.width = `${Math.max(3 * widthStep, toStep(stepParts.node.offsetWidth, widthStep))}px`
    for (const { item, box, node } of nodes.values()) {
      if (item === box) continue
      node.style.width = ''
      node.style.width = `${toStep(node.offsetWidth, widthStep)}px`
    }
  }

  // Placing: everything that changes while something is dragged.

  function place() {
    space.style.transform = `translate(${view.x}px, ${view.y}px) scale(${view.zoom})`
    const dots = logicCell * (view.zoom < .6 ? 4 : 1) * view.zoom
    root.style.backgroundSize = `${dots}px ${dots}px`
    root.style.backgroundPosition = `${view.x - dots / 2}px ${view.y - dots / 2}px`
    stepParts.node.style.transform = `translate(${step.x}px, ${step.y}px)`
    const rows = step.boxes.map(id => stepParts.rows.get(id))
    if (rows.some((row, i) => row !== stepParts.list.children[i])) stepParts.list.replaceChildren(...rows)
    rows.forEach((row, i) => { row.firstChild.textContent = i + 1 })
    const curve = ([x1, y1], [x2, y2]) => {
      const bend = Math.max(16, Math.abs(x2 - x1) / 2)
      return `M${x1} ${y1}C${x1 + bend} ${y1} ${x2 - bend} ${y2} ${x2} ${y2}`
    }
    for (const box of shown) {
      const { node, body, lines, grips } = nodes.get(box.id)
      node.style.transform = `translate(${box.x}px, ${box.y}px)`
      const order = logicOrder(box)
      let [width, height] = [3 * widthStep, 2 * row]
      for (const block of box.blocks) {
        const { node, number } = nodes.get(block.id)
        node.style.transform = `translate(${block.x}px, ${block.y}px)`
        number.textContent = order.indexOf(block.id) + 1
        width = Math.max(width, block.x + node.offsetWidth + edge)
        height = Math.max(height, block.y + node.offsetHeight + edge)
      }
      body.style.width = `${toStep(width, logicCell)}px`
      body.style.height = `${toStep(height, logicCell)}px`
      let path = ''
      let wide = '' // Over each line, a wider one that nobody sees, to click.
      const led = new Set(box.blocks.flatMap(block => block.next))
      for (const block of box.blocks) {
        const { node, ports } = nodes.get(block.id)
        ports[0].classList.toggle('linked', led.has(block.id))
        ports[1].classList.toggle('linked', block.next.length > 0 || pulled?.from === block.id)
        const from = [block.x + node.offsetWidth + reach, block.y + row / 2]
        for (const next of followersOf(block, box)) {
          const line = curve(from, [next.x - reach, next.y + row / 2])
          path += line
          wide += `<path data-to="${next.id}" d="${line}"${pickedLine === next.id ? ' class="picked"' : ''}/>`
        }
        if (pulled?.from === block.id) path += curve(from, inBody(pulled, box))
      }
      lines.setAttribute('d', path)
      grips.innerHTML = wide
    }
  }

  // A point of the space, from the corner of what a box holds.
  const inBody = ({ x, y }, box) => [x - box.x, y - box.y - row]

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
      return [box.x, box.y, box.x + node.offsetWidth, box.y + node.offsetHeight]
    })
    sizes.push([step.x, step.y, step.x + stepParts.node.offsetWidth, step.y + stepParts.node.offsetHeight])
    if (!root.clientWidth) return
    const [left, top] = [0, 1].map(i => Math.min(...sizes.map(size => size[i])))
    const [right, bottom] = [2, 3].map(i => Math.max(...sizes.map(size => size[i])))
    view.zoom = Math.max(.25, Math.min(1, (root.clientWidth - 56) / (right - left), (root.clientHeight - 32) / (bottom - top)))
    view.x = 16 - left * view.zoom
    view.y = 16 - top * view.zoom
    place()
  }

  // Moves the space only when the box isn't all in sight.
  function bringBox(id) {
    const { item, node } = nodes.get(id)
    const sides = [['x', node.offsetWidth, root.clientWidth], ['y', node.offsetHeight, root.clientHeight]]
    for (const [axis, size, room] of sides) {
      const start = view[axis] + item[axis] * view.zoom
      if (start >= 0 && start + size * view.zoom <= room) continue
      view[axis] = Math.max(16, (room - size * view.zoom) / 2) - item[axis] * view.zoom
    }
    place()
  }

  // Making and deleting

  function chooseBlock(anchor, done) {
    showChoices(anchor, blockChoices(done))
  }

  // Under the others, or where a line was let go.
  function addBlock(boxId, kind, at, from) {
    const box = nodes.get(boxId).item
    const bottom = Math.max(0, ...box.blocks.map(block => block.y + row)) // The one that is open folds now.
    const id = nextLogicId(project.logic)
    const { x, y } = at || { x: edge, y: bottom + edge }
    picked = id
    pickedLine = null
    tellPicked()
    edit(logic => {
      const box = findIn(logic, boxId)
      const block = { id, kind, x: Math.max(edge, x), y: Math.max(edge, y), next: [], ...structuredClone(blockKinds[kind].start) }
      box.blocks.push(block)
      if (from) connectBlocks(box, findIn(logic, from), block)
    })
    const control = nodes.get(id).node.querySelector('input, button')
    control.focus({ preventScroll: true })
    if (kind === 'held') control.click()
    else control.select()
  }

  root.querySelector('.logic-new').onclick = event => {
    addBox()
  }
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
    const id = nextLogicId(project.logic)
    const bottoms = shown.map(box => box.y + nodes.get(box.id).node.offsetHeight)
    const name = newBoxName('Box')
    const x = onLogicGrid(step.x + stepParts.node.offsetWidth + row)
    picked = id
    pickedLine = null
    tellPicked()
    edit((logic, step) => {
      logic.push({ id, name, ...at || { x, y: onLogicGrid(bottoms.length ? Math.max(...bottoms) + row : step.y) }, blocks: [] })
      step.boxes.push(id)
    })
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
    if (line) edit(logic => connectBlocks(boxIn(logic, line), null, findIn(logic, line)))
    if (!id) return
    edit((logic, step) => {
      const box = boxIn(logic, id)
      if (box.id === id) {
        const without = boxes => boxes.filter(other => other !== id)
        for (const other of projectItems) if (other.step?.boxes.includes(id)) other.step = { ...other.step, boxes: without(other.step.boxes) }
        step.boxes = without(step.boxes)
        return logic.splice(logic.indexOf(box), 1)
      }
      connectBlocks(box, null, findIn(logic, id))
      box.blocks = box.blocks.filter(block => block.id !== id)
    })
    root.focus({ preventScroll: true })
  }

  // A box comes with its blocks, and a block with everything after it. The copies go under the others.
  function duplicatePicked() {
    const box = picked && boxIn(project.logic, picked)
    if (!box) return
    if (box.id === picked) return duplicateBox(box)
    const first = findIn(box.blocks.length ? [box] : [], picked)
    const chain = [first]
    for (const block of chain) chain.push(...followersOf(block, box))
    const top = Math.min(...chain.map(block => block.y))
    const bottom = Math.max(...box.blocks.map(block => block.y + row))
    const start = nextLogicId(project.logic)
    const copyOf = id => start + chain.findIndex(block => block.id === id)
    picked = start
    edit(logic => {
      const copies = chain.map(block => ({ ...structuredClone(block), id: copyOf(block.id), y: block.y - top + bottom + edge, next: block.next.map(copyOf) }))
      boxIn(logic, first.id).blocks.push(...copies)
    })
  }

  function duplicateBox(box) {
    const start = nextLogicId(project.logic)
    const copyOf = id => start + 1 + box.blocks.findIndex(block => block.id === id)
    const bottom = Math.max(...shown.map(other => other.y + nodes.get(other.id).node.offsetHeight))
    picked = start
    edit((logic, step) => {
      const blocks = structuredClone(box.blocks).map(block => ({ ...block, id: copyOf(block.id), next: block.next.map(copyOf) }))
      logic.push({ ...box, id: start, name: newBoxName(box.name.replace(/ \d+$/, '')), y: onLogicGrid(bottom + row), blocks })
      if (step.boxes.includes(box.id)) step.boxes.splice(step.boxes.indexOf(box.id) + 1, 0, start)
    })
  }
  function newBoxName(start) {
    const names = project.logic.map(box => box.name)
    let name = start
    for (let number = 2; names.includes(name); number++) name = `${start} ${number}`
    return name
  }

  giveMenu(root, event => {
    if (dragging || event.target.closest('.logic-new')) return null
    if (root.contains(document.activeElement)) document.activeElement.blur() // Finishes what was being typed.
    root.focus({ preventScroll: true })
    const point = pointIn(event)
    const listed = Number(event.target.closest('.logic-row')?.dataset.box)
    if (listed) return [['Go to', () => goTo(listed)], ['Remove from Step', () => removeFromStep(listed)]]
    if (event.target.closest('.logic-step')) return stepChoices()
    const line = Number(event.target.closest('[data-to]')?.dataset.to) || null
    const id = !line && Number(event.target.closest('[data-id]')?.dataset.id) || null
    pick(id, line)
    const edits = [['Duplicate', duplicatePicked], ['Delete', removePicked]]
    if (line) return [['Delete', removePicked]]
    if (!id) return [['New box', () => addBox({ x: onLogicGrid(point.x), y: onLogicGrid(point.y) })]]
    const { item, box } = nodes.get(id)
    if (item !== box) return edits
    const [x, y] = inBody(point, box)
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
    if (!event.button && target.closest('.logic-step')) {
      pressedOn = true
      const id = Number(target.closest('.logic-row')?.dataset.box)
      return id ? moveRow(event, id) : moveStep(event)
    }
    const port = event.button ? null : target.closest('.logic-port')
    const block = event.button ? null : target.closest('.logic-block')
    const head = event.button ? null : target.closest('.logic-box > header')
    const id = Number((port || block || head)?.closest('[data-id]').dataset.id) || null
    pressedOn = id
    if (port) return pullLine(event, id, port.classList.contains('in'))
    if (id) return moveItem(event, id)
    const line = event.button ? null : Number(target.closest('[data-to]')?.dataset.to) || null
    const start = { x: view.x - event.clientX, y: view.y - event.clientY }
    drag(event, at => {
      view.x = start.x + at.clientX
      view.y = start.y + at.clientY
    }, moved => { if (!moved) pick(null, line) })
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
    for (const box of shown) for (const item of [box, ...box.blocks]) Object.assign(nodes.get(item.id), { item, box })
  }

  function moveStep(event) {
    showCopy()
    const start = { x: step.x, y: step.y }
    drag(event, at => {
      step.x = snapped(start.x + (at.clientX - event.clientX) / view.zoom, at)
      step.y = snapped(start.y + (at.clientY - event.clientY) / view.zoom, at)
    }, (moved, done) => {
      const { x, y } = step
      if (moved && done) edit((logic, step) => Object.assign(step, { x, y }))
      build()
      if (!moved) pick(null)
    })
  }

  // A line of the Step goes where it is dragged, and a click goes to its box.
  function moveRow(event, id) {
    showCopy()
    const line = stepParts.rows.get(id)
    drag(event, at => {
      line.classList.add('dragged')
      const index = Math.floor((pointIn(at).y - step.y - row) / row)
      step.boxes.splice(step.boxes.indexOf(id), 1)
      step.boxes.splice(Math.max(0, Math.min(step.boxes.length, index)), 0, id)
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

  function moveItem(event, id) {
    showCopy()
    const { item, box } = nodes.get(id)
    const least = item === box ? -Infinity : edge
    const start = { x: item.x, y: item.y }
    drag(event, at => {
      item.x = Math.max(least, snapped(start.x + (at.clientX - event.clientX) / view.zoom, at))
      item.y = Math.max(least, snapped(start.y + (at.clientY - event.clientY) / view.zoom, at))
    }, (moved, done) => {
      const { x, y } = item
      if (moved && done) edit(logic => Object.assign(findIn(logic, id), { x, y }))
      build()
      if (!moved && done) pick(id)
    })
  }

  // From the right side a new line starts. From the left side the line that is there comes off.
  function pullLine(event, id, incoming) {
    const { box } = nodes.get(id)
    const from = incoming ? box.blocks.find(block => block.next.includes(id))?.id : id
    if (!from) return moveItem(event, id)
    drag(event, at => {
      if (!pulled) {
        showCopy()
        if (incoming) connectBlocks(nodes.get(id).box, null, nodes.get(id).item)
      }
      pulled = { from, ...pointIn(at) }
    }, (moved, done) => {
      pulled = null
      build()
      if (!moved || !done) return
      const over = document.elementFromPoint(done.clientX, done.clientY)
      const other = Number(over?.closest('.logic-block')?.dataset.id) || null
      const { item, box } = nodes.get(from)
      const target = box.blocks.find(block => block.id === other)
      if (target) {
        if (!canConnect(box, item, target)) return
        return edit(logic => {
          const box = boxIn(logic, from)
          if (incoming) connectBlocks(box, null, findIn(logic, id))
          connectBlocks(box, findIn(logic, from), findIn(logic, other))
        })
      }
      if (incoming) return edit(logic => connectBlocks(boxIn(logic, from), null, findIn(logic, id)))
      if (!root.contains(over)) return
      const [x, y] = inBody(pointIn(done), box)
      const at = { x: snapped(x, done), y: snapped(y - row / 2, done) }
      const spot = { getBoundingClientRect: () => ({ left: done.clientX, bottom: done.clientY }) }
      chooseBlock(spot, kind => addBlock(box.id, kind, at, from))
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
    if (event.target.matches('input')) {
      // Enter finishes the field, so the keys are the block's again.
      if (event.key === 'Enter' && !find('#choices').matches(':popover-open')) root.focus({ preventScroll: true })
      return
    }
    const combined = event.ctrlKey || event.metaKey
    const key = event.key.toLowerCase()
    if (isDelete(event)) removePicked()
    else if (combined && !event.shiftKey && !event.altKey && key === 'd') duplicatePicked()
    else if (key === 'escape' && (picked || pickedLine)) pick(null)
    else if (!combined && !event.altKey && key === 'f') fit()
    else return
    event.preventDefault()
    event.stopPropagation()
  }
  // Leaving the space for another part of the workspace folds the open block.
  root.addEventListener('focusout', () => setTimeout(() => {
    const now = document.activeElement
    if ((picked || pickedLine) && !dragging && now !== document.body && !root.contains(now) && !find('#choices').contains(now)) pick(null)
  }))

  new ResizeObserver(() => {
    if (fitted || !root.clientWidth) return
    fitted = true
    build() // Nothing can be measured before it shows.
    fit()
  }).observe(root)
  document.fonts.ready.then(() => { if (fitted && !dragging) { measure(); place() } })

  // Called often, so it only builds again when something it shows is different.
  function refresh(ran) {
    if (!dragging && (shown !== project.logic || step !== scene.step || known !== names())) build()
    for (const [id, { node }] of nodes) node.classList.toggle('ran', !!ran?.has(id))
  }

  return { root, refresh }
}

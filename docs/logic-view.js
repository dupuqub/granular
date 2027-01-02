// A scene's logic in Stage: a flat, free space with boxes, blocks and lines. Changes the scene's logic and nothing else.
function createLogicView(scene, { picked: tellPicked, changed }) {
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
  let shown = null // The logic on screen. During a drag it is a copy.
  let known = '' // What the screen was made from, besides the logic.
  let nodes = new Map() // By ID: { item, box, node, body, lines } or { item, box, node, number, label, ports }
  let picked = null
  let waiting = null // Ends the wait for a key.
  let pulled = null // A line on its way: { from, x, y }
  let dragging = false
  let fitted = false
  let pressedOn = null

  const names = () => JSON.stringify(scene.actors.map(actor => [actor.placedId, nameOf(actor), (mainOf(actor) || actor).file]))

  // An edit works on a copy, which then takes the place of the scene's logic.
  function edit(work, redraw = true) {
    const next = structuredClone(scene.logic)
    work(next)
    if (JSON.stringify(next) === JSON.stringify(scene.logic)) return
    scene.logic = next
    if (!redraw) {
      shown = next
      for (const box of next) {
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

  function pick(id) {
    if (picked === id) return
    picked = id
    if (id) tellPicked()
    build()
  }

  // Building

  function build() {
    stopWaiting()
    shown = scene.logic
    known = names()
    if (picked && !findIn(shown, picked)) picked = null
    nodes = new Map()
    space.replaceChildren(...shown.map(boxNode))
    measure()
    place()
  }

  function boxNode(box) {
    const node = element('section', '')
    node.className = 'logic-box'
    node.classList.toggle('picked', picked === box.id)
    const head = element('header', '')
    if (picked === box.id) {
      const input = document.createElement('input')
      input.value = box.name
      input.setAttribute('aria-label', 'Name')
      input.onchange = () => {
        const name = input.value.trim()
        if (name) edit(logic => { findIn(logic, box.id).name = name }, false)
        input.value = nodes.get(box.id).item.name
      }
      head.append(input)
    } else head.append(element('strong', box.name))
    head.append(element('span', boxKinds[box.kind].name))
    const add = element('button', '+')
    add.title = 'New block'
    add.setAttribute('aria-label', 'New block')
    add.onclick = () => chooseBlock(add, kind => addBlock(box.id, kind))
    head.append(add)
    const body = element('div', '')
    body.className = 'logic-body'
    body.innerHTML = '<svg aria-hidden="true"><path/></svg>'
    node.append(head, body)
    node.dataset.id = box.id
    nodes.set(box.id, { item: box, box, node, body, lines: body.querySelector('path') })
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
      const gone = target && !scene.actors.some(actor => actor.placedId === target.actor)
      if (block.kind === 'held') said.replaceChildren(chip(keyLabel(key)))
      if (block.kind === 'add') said.replaceChildren(chip(amount), 'to', chip(target ? pathOf(target, scene) : '…', gone ? 'gone' : ''))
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

  // Typed, or chosen from the list under it, which only shows what matches.
  function pathField(block) {
    const input = document.createElement('input')
    input.spellcheck = false
    input.autocomplete = 'off'
    const current = () => {
      const { target } = nodes.get(block.id).item
      return target ? pathOf(target, scene) : ''
    }
    input.value = current()
    input.placeholder = 'Actor.position.x'
    const matching = text => logicPaths(scene).filter(({ path }) => path.toLowerCase().includes(text.trim().toLowerCase()))
    function choose(target) {
      edit(logic => { findIn(logic, block.id).target = target }, false)
      input.value = current()
    }
    function suggest(all) {
      const found = matching(all ? '' : input.value)
      if (found.length) showChoices(input, found.map(({ path, target }) => [path, () => choose(target)]), false)
      else find('#choices').hidePopover()
    }
    input.onclick = () => suggest(true)
    input.oninput = () => suggest(false)
    input.onchange = () => {
      const text = input.value.trim().toLowerCase()
      const exact = logicPaths(scene).find(({ path }) => path.toLowerCase() === text)
      if (exact) choose(exact.target)
      else if (!text) choose(null)
      input.value = current()
    }
    input.onkeydown = event => {
      if (event.key === 'ArrowDown') {
        event.preventDefault()
        if (!find('#choices:popover-open')) suggest(true)
        find('#choices:popover-open button')?.focus()
      }
      if (event.key === 'Enter') {
        const [first] = matching(input.value)
        if (input.value.trim() && first) input.value = first.path
        input.onchange()
        find('#choices').hidePopover()
      }
      if (event.key === 'Escape') {
        event.preventDefault()
        input.value = current()
        find('#choices').hidePopover()
      }
    }
    return input
  }

  function measure() {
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
    const order = logicOrder(shown)
    const curve = ([x1, y1], [x2, y2]) => {
      const bend = Math.max(16, Math.abs(x2 - x1) / 2)
      return `M${x1} ${y1}C${x1 + bend} ${y1} ${x2 - bend} ${y2} ${x2} ${y2}`
    }
    for (const box of shown) {
      const { node, body, lines } = nodes.get(box.id)
      node.style.transform = `translate(${box.x}px, ${box.y}px)`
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
      const led = new Set(box.blocks.flatMap(block => block.next))
      for (const block of box.blocks) {
        const { node, ports } = nodes.get(block.id)
        ports[0].classList.toggle('linked', led.has(block.id))
        ports[1].classList.toggle('linked', block.next.length > 0 || pulled?.from === block.id)
        const from = [block.x + node.offsetWidth + reach, block.y + row / 2]
        for (const next of followersOf(block, box)) path += curve(from, [next.x - reach, next.y + row / 2])
        if (pulled?.from === block.id) path += curve(from, inBody(pulled, box))
      }
      lines.setAttribute('d', path)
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
    if (!sizes.length || !root.clientWidth) return
    const [left, top] = [0, 1].map(i => Math.min(...sizes.map(size => size[i])))
    const [right, bottom] = [2, 3].map(i => Math.max(...sizes.map(size => size[i])))
    view.zoom = Math.max(.25, Math.min(1, (root.clientWidth - 32) / (right - left), (root.clientHeight - 32) / (bottom - top)))
    view.x = 16 - left * view.zoom
    view.y = 16 - top * view.zoom
    place()
  }

  // Making and deleting

  function chooseBlock(anchor, done) {
    showChoices(anchor, Object.entries(blockKinds).map(([kind, { name }]) => [name, () => done(kind)]))
  }

  // Under the others, or where a line was let go.
  function addBlock(boxId, kind, at, from) {
    const box = nodes.get(boxId).item
    const bottom = Math.max(0, ...box.blocks.map(block => block.y + row)) // The one that is open folds now.
    const id = nextLogicId(scene.logic)
    const { x, y } = at || { x: edge, y: bottom + edge }
    picked = id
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
    const choices = Object.entries(boxKinds).map(([kind, { name }]) => [name, () => addBox(kind)])
    showChoices(event.currentTarget, choices)
  }
  function addBox(kind) {
    const id = nextLogicId(scene.logic)
    const bottoms = shown.map(box => box.y + nodes.get(box.id).node.offsetHeight)
    const names = shown.map(box => box.name)
    const { start } = boxKinds[kind]
    let name = start
    for (let number = 2; names.includes(name); number++) name = `${start} ${number}`
    edit(logic => { logic.push({ id, kind, name, x: 0, y: onLogicGrid(Math.max(-row, ...bottoms) + row), blocks: [] }) })
    fit()
  }

  function removePicked() {
    const id = picked
    if (!id) return
    picked = null
    edit(logic => {
      const box = boxIn(logic, id)
      if (box.id === id) return logic.splice(logic.indexOf(box), 1)
      connectBlocks(box, null, findIn(logic, id))
      box.blocks = box.blocks.filter(block => block.id !== id)
    })
    root.focus({ preventScroll: true })
  }

  // A block comes with everything after it, and the copies go under the others.
  function duplicatePicked() {
    const box = picked && boxIn(scene.logic, picked)
    if (!box || box.id === picked) return
    const first = findIn(box.blocks.length ? [box] : [], picked)
    const chain = [first]
    for (const block of chain) chain.push(...followersOf(block, box))
    const top = Math.min(...chain.map(block => block.y))
    const bottom = Math.max(...box.blocks.map(block => block.y + row))
    const start = nextLogicId(scene.logic)
    const copyOf = id => start + chain.findIndex(block => block.id === id)
    picked = start
    edit(logic => {
      const copies = chain.map(block => ({ ...structuredClone(block), id: copyOf(block.id), y: block.y - top + bottom + edge, next: block.next.map(copyOf) }))
      boxIn(logic, first.id).blocks.push(...copies)
    })
  }

  // The pointer

  root.onpointerdown = event => {
    if (dragging || event.button > 1) return
    const { target } = event
    if (target.closest('input, button')) return
    event.preventDefault()
    if (root.contains(document.activeElement)) document.activeElement.blur()
    root.focus({ preventScroll: true })
    const port = event.button ? null : target.closest('.logic-port')
    const block = event.button ? null : target.closest('.logic-block')
    const head = event.button ? null : target.closest('.logic-box > header')
    const id = Number((port || block || head)?.closest('[data-id]').dataset.id) || null
    pressedOn = id
    if (port) return pullLine(event, id, port.classList.contains('in'))
    if (id) return moveItem(event, id)
    const start = { x: view.x - event.clientX, y: view.y - event.clientY }
    drag(event, at => {
      view.x = start.x + at.clientX
      view.y = start.y + at.clientY
    }, moved => { if (!moved) pick(null) })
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
    for (const box of shown) for (const item of [box, ...box.blocks]) Object.assign(nodes.get(item.id), { item, box })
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
    if (event.target.matches('input')) return
    const combined = event.ctrlKey || event.metaKey
    const key = event.key.toLowerCase()
    if (isDelete(event)) removePicked()
    else if (combined && !event.shiftKey && !event.altKey && key === 'd') duplicatePicked()
    else if (key === 'escape' && picked) pick(null)
    else if (!combined && !event.altKey && key === 'f') fit()
    else return
    event.preventDefault()
    event.stopPropagation()
  }
  // Leaving the space for another part of the workspace folds the open block.
  root.addEventListener('focusout', () => setTimeout(() => {
    const now = document.activeElement
    if (picked && !dragging && now !== document.body && !root.contains(now) && !find('#choices').contains(now)) pick(null)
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
    if (!dragging && (shown !== scene.logic || known !== names())) build()
    for (const [id, { node }] of nodes) node.classList.toggle('ran', !!ran?.has(id))
  }

  return { root, refresh }
}

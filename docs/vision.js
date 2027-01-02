// Vision: the fields of what is selected. A placed Actor's own values have a dot, which puts the main one's back.
const rowNames = { position: 'Position', rotation: 'Rotation', scale: 'Scale' }

function tidy(number) {
  return Number(number.toPrecision(3))
}

// Stays open from one Actor to the next, to color several.
let colorOpen = false

// One table of values. A placed Actor can change any of them, for itself alone.
function showFields(item) {
  const target = find('#inspector')
  target.replaceChildren()
  showLive = null
  if (!item) return
  const main = mainOf(item)
  const heading = element('div', main ? main.name : item.group)
  heading.className = 'caption'
  target.append(heading)

  function addRow(name, ...cells) {
    const row = element('div', '')
    row.className = 'row'
    const label = element('span', name)
    label.className = 'row-name'
    label.title = name
    const holder = element('div', '')
    holder.className = 'cells'
    holder.append(...cells)
    row.append(label, holder)
    target.append(row)
    return row
  }

  function addFact(name, text, color) {
    const fact = element('span', text)
    fact.className = 'fact'
    fact.title = text
    if (color) {
      const swatch = element('i', '')
      swatch.style.background = color
      fact.prepend(swatch)
    }
    addRow(name, fact)
  }

  function nameInput() {
    const input = document.createElement('input')
    input.type = 'text'
    input.setAttribute('aria-label', 'Name')
    input.value = nameOf(item)
    input.onchange = () => {
      const typed = input.value.trim()
      // Without a name of its own, a placed Actor goes back to its main object's.
      if (main) item.name = typed && typed !== main.name ? typed : undefined
      else {
        item.name = typed || item.name
        // One that has the same name now follows it.
        if (item.id) for (const placed of referencesTo(item)) if (placed.name === item.name) placed.name = undefined
      }
      input.value = nameOf(item)
      showChange(item)
      recordStep(item)
    }
    return input
  }

  // Finishing one number can change another, such as a capsule's height.
  const cellsShown = []

  // What a placed Actor's value would be without its own, for the dot and the value itself.
  function sourceValue(key) {
    const value = main.values[key]
    return value === '' ? 'empty' : value
  }
  function explainDot(dot, name, key) {
    dot.title = `${name} is different from ${main.name} (${sourceValue(key)}). Click to put it back.`
    dot.setAttribute('aria-label', dot.title)
  }

  function newCell() {
    const cell = element('div', '')
    cell.className = 'cell'
    const dot = element('button', '')
    dot.className = 'different'
    return { cell, dot }
  }

  // The dot takes the place of the letter, so it takes no room from the number.
  function numberCell(key, name, mark = '') {
    const { cell, dot } = newCell()
    const letter = element('span', mark)
    letter.setAttribute('aria-hidden', 'true')
    const input = document.createElement('input')
    input.type = 'number'
    input.step = 'any'
    if (!canBeNegative(key)) input.min = 0
    if (key === 'angle') input.max = 180
    if (key === 'fov') Object.assign(input, { min: 1, max: 170 })
    input.setAttribute('aria-label', name)

    function show() {
      input.value = shownValues(item)[key]
      showDifference()
    }
    function showDifference() {
      const differs = !!main && differsFromSource(item, key)
      input.title = `${name}: ${input.value}${differs ? ` (${main.name}: ${sourceValue(key)})` : ''}`
      dot.hidden = !differs
      letter.hidden = differs
      if (!differs) return
      explainDot(dot, name, key)
    }
    function changed() {
      show()
      showChange(item)
    }
    // Escape goes back to how the value was when the field was entered, or at the last Enter.
    let before = null
    function remember() {
      before = { own: Object.hasOwn(item.values, key), value: item.values[key] }
    }
    function finish() {
      // Only now, because typing 45 passes through 4, and an Actor whose own value is 4 must keep it.
      fitSizes(item)
      if (item.id) for (const name of Object.keys(item.values)) followWhereEqual(item, name)
      remember()
      changed()
      for (const showCell of cellsShown) showCell()
      recordStep(item)
    }
    input.onfocus = remember
    input.onblur = finish
    // The wheel, arrow keys, typing and pasting all arrive here. Rewriting the field would disturb typing.
    input.oninput = () => {
      if (input.validity.rangeOverflow) input.value = input.max
      if (!input.value || !input.validity.valid) return
      setValue(item, key, Number(input.value))
      showDifference()
      showChange(item)
    }
    input.onkeydown = event => {
      if (event.key === 'Enter') finish()
      if (event.key !== 'Escape' || !before) return
      if (before.own) item.values[key] = before.value
      else delete item.values[key]
      changed()
    }
    dot.onclick = () => {
      delete item.values[key]
      fitSizes(item)
      changed()
      for (const showCell of cellsShown) showCell()
      recordStep(item)
      input.focus()
    }
    cellsShown.push(show)
    show()
    cell.append(letter, dot, input)
    return cell
  }

  // A boolean or a string. Each click or finished text is a change.
  function plainCell(key) {
    const { cell, dot } = newCell()
    const isText = typeof valuesOf(item)[key] === 'string'
    const control = document.createElement(isText ? 'input' : 'button')
    control.setAttribute('aria-label', key)
    function show() {
      const value = shownValues(item)[key]
      if (isText) control.value = value
      else {
        control.textContent = value
        control.setAttribute('aria-pressed', value)
      }
      dot.hidden = !main || !differsFromSource(item, key)
      control.title = `${key}: ${isText ? value : control.textContent}${dot.hidden ? '' : ` (${main.name}: ${sourceValue(key)})`}`
      if (!dot.hidden) explainDot(dot, key, key)
    }
    function finish(work) {
      work()
      if (item.id) followWhereEqual(item, key)
      for (const showCell of cellsShown) showCell()
      showChange(item)
      recordStep(item)
      checkSaved()
    }
    if (isText) {
      control.type = 'text'
      control.onchange = () => finish(() => setValue(item, key, control.value))
      control.onkeydown = event => { if (event.key === 'Escape') show() }
    } else control.onclick = () => finish(() => setValue(item, key, !valuesOf(item)[key]))
    dot.onclick = () => finish(() => { delete item.values[key] })
    cellsShown.push(show)
    show()
    cell.append(dot, control)
    return cell
  }

  // What the author adds, in one list for each Actor it belongs to. A placed Actor has its main one's list and its own.
  // Adding, naming and deleting in the main one's is for everything made from it, also from here.
  function addVariables(owner) {
    const isOne = owner === main || !main
    const who = isOne ? `every ${owner.name}` : `${fullName(owner)} only`
    const caption = element('div', isOne ? 'Actor' : 'Instance')
    caption.className = 'caption'
    caption.append(element('span', 'variables'))
    target.append(caption)
    const change = (from, to) => {
      renameValue(owner, from, to)
      if (to) project.logic = renameInLogic(project.logic, owner, from, to)
      recordStep(item)
      showFields(item)
      showChange(owner)
    }
    function startNaming(name) {
      const input = target.querySelector(`[data-variable="${name}"]`)
      input.focus()
      input.select()
    }
    function whyNot(name, now) {
      if (!canBeVariable(name)) return /^\p{L}[\p{L}\p{N}_]*$/u.test(name) ? `Granular uses the name ${name}.` : 'A name has letters, digits and _, and starts with a letter.'
      const other = whoHas(owner, name, now)
      return other ? `${other.item.main ? fullName(other.item) : other.item.name} already has ${other.name}.` : ''
    }
    const add = element('button', '+')
    add.title = `Add to ${who}`
    add.setAttribute('aria-label', add.title)
    const kinds = { Number: 'number', Boolean: 'boolean', String: 'string' }
    add.onclick = () => showChoices(add, Object.entries(kinds).map(([title, type]) => [title, () => {
      let name = 'variable'
      for (let number = 2; whoHas(owner, name); number++) name = `variable${number}`
      owner.values[name] = freshValues[type]
      recordStep(item)
      showFields(item)
      showChange(owner)
      startNaming(name)
    }]))
    caption.prepend(add) // First, so a narrow Vision cuts the words and never this.
    for (const { name } of variablesOf(item).filter(({ from }) => from === owner)) {
      const row = addRow(name, typeof owner.values[name] === 'number' ? numberCell(name, name) : plainCell(name))
      const input = document.createElement('input')
      input.type = 'text'
      input.value = name
      input.dataset.variable = name
      input.setAttribute('aria-label', `Name of ${name}`)
      let now = name // A new name draws every row again, so this field only does it once.
      // A name it can't have stays in red and says why, and the old one is kept.
      function check() {
        const typed = input.value.trim()
        input.setCustomValidity(typed === name ? '' : whyNot(typed, name))
        input.title = input.validationMessage
        return input.validity.valid
      }
      function finish() {
        if (now !== name || !check()) return
        const typed = input.value.trim()
        if (typed === name) return void (input.value = name)
        now = typed
        change(name, typed)
      }
      input.oninput = check
      input.onchange = finish
      input.onkeydown = event => {
        if (event.key === 'Escape') {
          input.value = name
          check()
        }
        if (event.key !== 'Enter' && (event.key !== 'Tab' || event.shiftKey)) return
        event.preventDefault()
        finish()
        if (!input.validity.valid) return input.reportValidity()
        const value = target.querySelector(`.row:has([data-variable="${now}"]) .cell > :last-child`) // Next to type.
        value.focus()
        value.select?.()
      }
      const label = row.querySelector('.row-name')
      label.replaceChildren(input)
      label.classList.add('named')
      const remove = element('button', '×')
      remove.className = 'remove'
      remove.title = `Remove from ${who}`
      remove.setAttribute('aria-label', remove.title)
      remove.onclick = () => change(name, null)
      row.append(remove)
      giveMenu(row, () => [['Rename', () => startNaming(name)], ['Delete', () => change(name, null)]])
    }
  }

  // The picker opens under its row and moves the rows below, so it covers nothing.
  function addColor() {
    const { cell, dot } = newCell()
    const swatch = element('button', '')
    swatch.className = 'swatch'
    let picker = null
    let first = null
    let own = [] // Placed Actors with a color of their own when the picker opened, for Escape.

    function show() {
      const { color } = valuesOf(item)
      swatch.style.setProperty('--color', color)
      swatch.title = `Color: ${color}`
      swatch.setAttribute('aria-label', swatch.title)
      dot.hidden = !main || !differsFromSource(item, 'color')
      if (dot.hidden) return
      explainDot(dot, 'Color', 'color')
    }
    function change(color) {
      setValue(item, 'color', color)
      show()
      showChange(item)
    }
    function finish() {
      if (item.id) followWhereEqual(item, 'color')
      show()
      recordStep(item)
    }
    function close(back) {
      if (back) {
        for (const [placed, color] of own) placed.values.color = color
        change(first)
        finish()
      }
      open(false)
      swatch.focus()
    }
    function open(on) {
      colorOpen = on
      swatch.setAttribute('aria-expanded', on)
      const shown = picker
      picker = null
      shown?.root.remove()
      if (!on) return
      first = valuesOf(item).color
      own = item.id ? referencesTo(item).filter(placed => placed.values.color).map(placed => [placed, placed.values.color]) : []
      picker = createColorPicker(first, colorsInUse, { change, finish, close })
      cell.closest('.row').after(picker.root)
    }
    swatch.onclick = () => open(!picker)
    dot.onclick = () => {
      delete item.values.color
      show()
      picker?.show(valuesOf(item).color)
      showChange(item)
      recordStep(item)
      swatch.focus()
    }
    cell.append(dot, swatch)
    addRow('Color', cell)
    show()
    open(colorOpen)
  }

  // Only the number that counts is shown: how wide a camera with perspective sees, or how high a flat one.
  function addLens() {
    addRow('Flat', plainCell('flat'))
    const wide = addRow('FOV', numberCell('fov', 'Field of view'))
    wide.querySelector('.row-name').title = 'Field of view'
    const high = addRow('Height', numberCell('size.height', 'Height'))
    const show = () => {
      const { flat } = shownValues(item)
      wide.hidden = flat
      high.hidden = !flat
    }
    cellsShown.push(show)
    show()
  }

  if (!isAsset(item)) addRow('Name', nameInput())
  if (main) addFact('ID', String(item.placedId))
  const values = valuesOf(item)
  for (const vector of vectors) {
    if (Object.hasOwn(values, `${vector}.x`)) {
      addRow(rowNames[vector], ...axisNames.map(axis => numberCell(`${vector}.${axis}`, `${rowNames[vector]} ${axis}`, axis)))
    }
  }
  const source = main || item
  const primitive = primitives[source.file]
  for (const name of Object.keys(primitive?.sizes || {})) {
    const title = name[0].toUpperCase() + name.slice(1)
    addRow(title, numberCell(`size.${name}`, title))
  }
  if (values.color) addColor()
  if (isCamera(source)) addLens()
  if (item.actors) {
    const button = element('button', 'Open in Stage')
    button.className = 'open-scene'
    button.onclick = () => openItem(item)
    target.append(button)
  }
  for (const name of ['strength', 'angle']) {
    const title = name[0].toUpperCase() + name.slice(1)
    if (Object.hasOwn(values, name)) addRow(title, numberCell(name, title))
  }

  if (!source.shape) return
  const light = lights[source.file]
  const rowName = light ? 'Light' : primitive ? 'Shape' : 'File'
  const fileName = (light || primitive)?.name || source.file || 'None'
  const camera = isCamera(source) // There is only one kind.
  if (item.id && !camera) {
    const button = element('button', fileName)
    button.className = 'fact'
    button.title = light ? 'Choose a light' : 'Choose a model'
    const change = asset => setModel(item, asset)
    button.onclick = () => showChoices(button, light ? lightChoices(change) : [['None', () => change()], ...shapeChoices(change), ...modelChoices(change)], { chosen: fileName })
    addRow(rowName, button)
  } else if (!camera) addFact(rowName, fileName)
  let hiddenFields
  showLive = () => {
    if (main && playing && !playing.actors.some(actor => actor.placedId === item.placedId)) {
      if (!hiddenFields) {
        hiddenFields = [...target.childNodes]
        target.replaceChildren(heading, element('div', 'Destroyed'))
      }
      return
    }
    if (hiddenFields) target.replaceChildren(...hiddenFields)
    hiddenFields = null
    for (const showCell of cellsShown) showCell()
  }
  if (!isAsset(item)) return [...sourcesOf(item), item].forEach(addVariables)

  const { box, meshes, materials } = item.shape
  const count = key => meshes.reduce((sum, mesh) => sum + mesh[key], 0).toLocaleString('en')
  addFact('Size', box.max.map((value, axis) => tidy(value - box.min[axis])).join('×') + ' m')
  addFact('Meshes', String(meshes.length))
  addFact('Vertices', count('vertices'))
  addFact('Triangles', count('triangles'))
  const caption = element('div', 'Materials')
  caption.className = 'caption'
  target.append(caption)
  for (const { name, color, opacity } of materials) {
    addFact(name, opacity < 1 ? `${color} ${Math.round(opacity * 100)}%` : color, color)
  }
}

// While a game runs, Vision shows the values that its Actor has there.
let showLive = null // Writes the values on screen again.
function shownValues(item) {
  return playing?.actors.find(actor => actor.placedId === item.placedId)?.values || valuesOf(item)
}

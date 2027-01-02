// Three bars for hue, strength and light, the colors already in use, and a hex field. It knows nothing about Actors.
function colorToHsv(hex) {
  const [r, g, b] = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255)
  const light = Math.max(r, g, b)
  const spread = light - Math.min(r, g, b)
  const sixth = !spread ? 0 : light === r ? ((g - b) / spread + 6) % 6 : light === g ? (b - r) / spread + 2 : (r - g) / spread + 4
  return { hue: sixth * 60, strength: light ? spread / light : 0, light }
}

function hsvToColor({ hue, strength, light }) {
  return '#' + [5, 3, 1].map(n => {
    const k = (n + hue / 60) % 6
    const value = light - light * strength * Math.max(0, Math.min(k, 4 - k, 1))
    return Math.round(value * 255).toString(16).padStart(2, '0')
  }).join('')
}

// Takes three or six digits, with or without #. Anything else is null.
function readColor(text) {
  let digits = text.trim().replace(/^#/, '').toLowerCase()
  if (/^[0-9a-f]{3}$/.test(digits)) digits = [...digits].map(digit => digit + digit).join('')
  return /^[0-9a-f]{6}$/.test(digits) ? '#' + digits : null
}

// Change is called with every new color, and finish when a drag, a key or a click is over. Close gets true to put the first color back.
function createColorPicker(start, usedColors, { change, finish, close }) {
  const root = document.createElement('div')
  root.className = 'picker'
  const bars = new Map()
  for (const [part, label] of [['hue', 'Hue'], ['strength', 'Strength'], ['light', 'Light']]) {
    const bar = document.createElement('div')
    bar.className = 'picker-bar'
    bar.tabIndex = 0
    bar.append(document.createElement('i'))
    for (const [name, value] of Object.entries({ role: 'slider', 'aria-label': label, 'aria-valuemin': 0, 'aria-valuemax': part === 'hue' ? 360 : 100 })) {
      bar.setAttribute(name, value)
    }
    bars.set(part, bar)
    root.append(bar)
  }
  const used = document.createElement('div')
  used.className = 'picker-used'
  const line = document.createElement('div')
  line.className = 'picker-hex'
  const hex = document.createElement('input')
  hex.spellcheck = false
  hex.autocomplete = 'off'
  hex.maxLength = 7
  hex.setAttribute('aria-label', 'Hex color')
  line.append(hex)
  root.append(used, line)
  const state = colorToHsv(start)

  function draw(typing) {
    const { hue, strength, light } = state
    const now = hsvToColor(state)
    if (!typing) hex.value = now
    for (const [part, bar] of bars) {
      const share = part === 'hue' ? hue / 360 : state[part]
      bar.firstChild.style.left = share * 100 + '%'
      bar.setAttribute('aria-valuenow', Math.round(part === 'hue' ? hue : share * 100))
    }
    const fade = (from, to) => `linear-gradient(90deg, ${from}, ${to})`
    bars.get('hue').style.background = 'linear-gradient(90deg, red, #ff0, #0f0, #0ff, #00f, #f0f, red)'
    bars.get('strength').style.background = fade(hsvToColor({ hue, strength: 0, light }), hsvToColor({ hue, strength: 1, light }))
    bars.get('light').style.background = fade('#000', hsvToColor({ hue, strength, light: 1 }))
    for (const button of used.children) button.setAttribute('aria-pressed', button.title === now)
  }

  // Gray has no hue and black has no strength, so they keep the last ones instead of jumping to red.
  function show(color, typing) {
    if (color !== hsvToColor(state)) {
      const next = colorToHsv(color)
      if (!next.strength) next.hue = state.hue
      if (!next.light) next.strength = state.strength
      Object.assign(state, next)
    }
    draw(typing)
  }

  function pick(color, typing) {
    show(color, typing)
    change(color)
  }

  function setPart(part, value) {
    state[part] = Math.max(0, Math.min(part === 'hue' ? 360 : 1, value))
    draw()
    change(hsvToColor(state))
  }

  function finished() {
    finish()
    showUsed()
  }

  function showUsed() {
    used.replaceChildren(...usedColors().map(color => {
      const button = document.createElement('button')
      button.title = color
      button.setAttribute('aria-label', color)
      button.style.background = color
      button.onclick = () => {
        pick(color)
        finished()
        ;[...used.children].find(other => other.title === color)?.focus()
      }
      return button
    }))
    draw()
  }

  for (const [part, bar] of bars) {
    const full = part === 'hue' ? 360 : 1
    function move(event) {
      const { left, width } = bar.getBoundingClientRect()
      setPart(part, (event.clientX - left) / width * full)
    }
    bar.onpointerdown = event => {
      if (event.button) return
      event.preventDefault()
      bar.focus({ preventScroll: true })
      bar.setPointerCapture(event.pointerId)
      bar.onpointermove = move
      move(event)
    }
    bar.onlostpointercapture = () => {
      bar.onpointermove = null
      finished()
    }
    const steps = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1 }
    bar.onkeydown = event => {
      if (!steps[event.key]) return
      event.preventDefault()
      setPart(part, state[part] + steps[event.key] * (event.shiftKey ? 10 : 1) * (part === 'hue' ? 1 : .01))
    }
    bar.onkeyup = event => {
      if (steps[event.key]) finished()
    }
  }

  hex.oninput = () => {
    const color = readColor(hex.value)
    if (color) pick(color, true)
  }
  hex.onblur = finished
  // Not in every browser. It picks a color from anywhere on the screen.
  if (window.EyeDropper) {
    const dropper = document.createElement('button')
    dropper.title = 'Pick from the screen'
    dropper.setAttribute('aria-label', 'Pick a color from the screen')
    dropper.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m11 7 6 6M13 9 4 18v3h3l9-9M14 6l2-2a2.8 2.8 0 0 1 4 4l-2 2"/></svg>'
    dropper.onclick = async () => {
      let color
      try {
        color = readColor((await new EyeDropper().open()).sRGBHex)
      } catch {} // Escape leaves without a color.
      if (!color || !root.isConnected) return
      pick(color)
      finished()
    }
    line.append(dropper)
  }

  root.onkeydown = event => {
    const enter = event.key === 'Enter' && event.target.tagName !== 'BUTTON'
    if (!enter && event.key !== 'Escape') return
    event.preventDefault()
    close(event.key === 'Escape')
  }
  showUsed()
  return { root, show }
}

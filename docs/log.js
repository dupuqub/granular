// The loading log: one line per step, in the order the steps happen.
// Only this file knows how a line looks. Whoever loads only says what it is doing.
function createLog(changed) {
  const lines = []
  let last = -1 // The last line that started. New ones go right after it.

  function add(line) {
    last++
    lines.splice(last, 0, line)
    return line
  }

  function start(line) {
    line.state = 'loading'
    line.time = new Date()
  }

  return {
    lines,
    stopped: false,

    // Steps known in advance, shown as waiting.
    expect(names) {
      lines.splice(last + 1, 0, ...names.map(name => ({ name, state: 'waiting', share: null })))
      changed()
    },

    // Work gets a function that takes how much is done, from 0 to 1, or null when nobody can know.
    async run(name, work) {
      if (this.stopped) throw new Error('Loading was stopped.')
      let line = lines[last + 1]
      if (line?.name === name) last++
      else line = add({ name, share: null })
      start(line)
      changed()
      try {
        const result = await work(share => {
          line.share = share
          changed()
        })
        line.state = 'done'
        changed()
        return result
      } catch (error) {
        line.state = 'failed'
        line.reason = error.message
        lines.splice(last + 1) // Nothing after it will happen.
        changed()
        throw error
      }
    },

    say(text, failed = false) {
      add({ text, failed, time: new Date() })
      changed()
    }
  }
}

function createLogView() {
  const root = document.createElement('div')
  root.className = 'log'
  root.tabIndex = 0
  root.setAttribute('aria-label', 'Loading log')
  root.innerHTML = '<canvas role="img"></canvas><div></div>'
  let [canvas, rest] = root.children
  let draw = createRenderer(canvas)
  const ink = '#f0f2ed'
  const muted = '#abb4bf'
  const line = '#30363e'
  const mint = '#87e9bf'
  const wrong = '#ffb5a8'
  const margin = 16
  const rowHeight = 24
  let log = null
  let queued = false
  let following = true

  const clock = time => time ? [time.getHours(), time.getMinutes(), time.getSeconds()]
    .map(part => String(part).padStart(2, '0')).join(':') : ''

  function stateOf({ state, share }) {
    return state === 'loading' && share !== null ? Math.floor(share * 100) + '%' : state
  }

  function wrap(text, length) {
    const rows = ['']
    for (const word of text.split(' ')) {
      let piece = word
      const row = rows.at(-1)
      if (row && row.length + 1 + piece.length <= length) {
        rows[rows.length - 1] += ' ' + piece
        continue
      }
      if (row) rows.push('')
      while (piece.length > length) {
        rows[rows.length - 1] = piece.slice(0, length)
        rows.push('')
        piece = piece.slice(length)
      }
      rows[rows.length - 1] = piece
    }
    return rows
  }

  // Everything is measured in letters, as in a terminal.
  function layOut(width) {
    const size = width < 560 ? 12 : 13
    const letter = draw.textWidth('0', size)
    const across = Math.max(30, Math.floor((width - 2 * margin) / letter))
    const barLength = across < 70 ? 7 : 24
    const nameStart = 10
    const longest = Math.max(12, ...log.lines.map(item => item.name?.length || 0))
    const nameLength = Math.max(6, Math.min(longest, across - nameStart - barLength - 11))
    const barStart = nameStart + nameLength + 2
    const stateStart = barStart + barLength + 2
    const marks = []
    let y = margin
    let end = 0

    function write(text, column, color) {
      marks.push({ text, x: margin + column * letter, y: y + rowHeight / 2, size, color })
    }

    for (const item of log.lines) {
      const { name, text, state, share, reason, failed, time } = item
      write(clock(time), 0, muted)
      if (text !== undefined) {
        for (const row of wrap(text, across - nameStart)) {
          write(row, nameStart, failed ? wrong : mint)
          y += rowHeight
        }
        end = y
        continue
      }
      const started = state !== 'waiting'
      const color = state === 'failed' ? wrong : started ? ink : muted
      write(name.length > nameLength ? '…' + name.slice(1 - nameLength) : name, nameStart, color)
      const bar = { x: margin + barStart * letter, y: y + rowHeight / 2 - 3, width: barLength * letter, height: 6 }
      marks.push({ ...bar, color: line })
      const filled = state === 'done' ? 1 : share || 0
      if (filled) marks.push({ ...bar, width: bar.width * filled, color: state === 'failed' ? wrong : mint })
      write(stateOf(item), stateStart, state === 'done' ? mint : color)
      y += rowHeight
      if (reason) {
        for (const row of wrap(reason, Math.min(90, across - nameStart))) {
          write(row, nameStart, wrong)
          y += rowHeight
        }
      }
      if (started) end = y
    }
    return { marks, height: y + margin, end }
  }

  // What the lines say, for screen readers, and for everyone when there is no picture.
  function words() {
    return log.lines.map(item =>
      [clock(item.time), item.text ?? `${item.name} ${stateOf(item)}`, item.reason].filter(Boolean).join(' ')).join('\n')
  }

  function show() {
    queued = false
    if (!log || !root.clientWidth) return
    if (draw?.isLost()) {
      const fresh = canvas.cloneNode()
      canvas.replaceWith(fresh)
      canvas = fresh
      draw = createRenderer(canvas)
    }
    root.classList.toggle('plain', !draw)
    rest.textContent = draw ? '' : words()
    if (!draw) {
      rest.style.height = ''
      if (following) root.scrollTop = root.scrollHeight
      return
    }
    const height = root.clientHeight
    const page = layOut(root.clientWidth)
    rest.style.height = Math.max(0, page.height - height) + 'px'
    if (following) root.scrollTop = page.end + margin - height
    const top = root.scrollTop
    draw.page(page.marks
      .map(mark => ({ ...mark, y: mark.y - top }))
      .filter(mark => mark.y > -rowHeight && mark.y < height + rowHeight))
    canvas.setAttribute('aria-label', words())
  }

  function refresh() {
    if (queued) return
    queued = true
    requestAnimationFrame(show)
  }

  // Following the newest line stops once someone scrolls.
  for (const type of ['wheel', 'pointerdown', 'keydown']) {
    root.addEventListener(type, () => { following = false }, { passive: true })
  }
  root.addEventListener('scroll', refresh)
  root.addEventListener('webglcontextlost', refresh, true)
  new ResizeObserver(refresh).observe(root)
  document.fonts.load('13px "JetBrains Mono"').then(refresh)

  return {
    root, refresh,
    follow() {
      following = true
      refresh()
    },
    startOver() {
      log = createLog(refresh)
      following = true
      return log
    }
  }
}

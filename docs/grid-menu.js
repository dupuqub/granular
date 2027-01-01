// How the author wants Stage's grids, and the button and menu that change it. The same for every scene.
// Like where the camera is, it isn't part of the project. This browser remembers it.
const gridPlanes = { floor: 1, front: 2, side: 0 } // The axis each plane doesn't spread along.
const gridSettings = { on: true, floor: true, front: false, side: false, cell: 1, snap: false, strength: .6, draw: 'behind' }
try {
  const saved = JSON.parse(localStorage.getItem('granular-grid'))
  for (const [key, value] of Object.entries(gridSettings)) {
    if (typeof saved?.[key] === typeof value) gridSettings[key] = saved[key]
  }
  if (!(gridSettings.cell > 0)) gridSettings.cell = 1
} catch {} // Some browsers block storage.

// What to draw from a view that is flat at depth 0. 2D always shows the front, because the others are edge-on there.
// While 2D turns into 3D, one grid fades into the other.
function gridsFor(depth) {
  const { on, cell, strength, draw } = gridSettings
  if (!on) return { grids: [] }
  const grids = Object.entries(gridPlanes).map(([name, axis]) => {
    const share = Math.max(gridSettings[name] ? depth : 0, name === 'front' ? 1 - depth : 0)
    return { axis, cell, strength: share * strength / .6 }
  })
  return { grids: grids.filter(grid => grid.strength > .01), gridsOnTop: draw === 'top' }
}

// How far apart an Actor's places are while it is moved, or null to move freely. Works with the grid hidden too.
function snapStep(opposite) {
  return gridSettings.snap !== !!opposite ? gridSettings.cell : null
}

function createGridMenu(changed) {
  const root = find('#grids')
  const menu = find('#grid-menu')
  const size = menu.querySelector('[type=number]')
  const strength = menu.querySelector('[type=range]')
  const buttons = [...root.querySelectorAll('[data-grid]'), ...menu.querySelectorAll('[data-grid]')]

  function show() {
    for (const button of buttons) {
      const { grid: key, value } = button.dataset
      button.setAttribute('aria-pressed', value === undefined ? gridSettings[key] : String(gridSettings[key]) === value)
    }
  }

  function set(key, value) {
    gridSettings[key] = value
    show()
    changed()
    try { localStorage.setItem('granular-grid', JSON.stringify(gridSettings)) } catch {}
  }

  for (const button of buttons) {
    const { grid: key, value } = button.dataset
    button.onclick = () => {
      if (value === undefined) return set(key, !gridSettings[key])
      if (key === 'cell') size.value = value
      set(key, { number: Number(value), boolean: value === 'true' }[typeof gridSettings[key]] ?? value)
    }
  }
  size.value = gridSettings.cell
  size.oninput = () => {
    if (size.valueAsNumber > 0) set('cell', size.valueAsNumber)
  }
  size.onchange = () => { size.value = gridSettings.cell } // An empty field or zero goes back to the last size.
  strength.value = gridSettings.strength * 100
  strength.oninput = () => set('strength', strength.value / 100)

  // Its right side stays level with the button's.
  menu.addEventListener('beforetoggle', event => {
    if (event.newState !== 'open') return
    const { right, bottom } = root.getBoundingClientRect()
    menu.style.right = Math.max(4, Math.min(innerWidth - right, innerWidth - 276)) + 'px'
    menu.style.top = bottom + 5 + 'px'
  })
  window.addEventListener('resize', () => menu.hidePopover())
  show()

  return function showFor(depth) {
    root.hidden = depth === null
    if (root.hidden) menu.hidePopover()
    menu.querySelector('.grid-planes').hidden = depth === 0
  }
}

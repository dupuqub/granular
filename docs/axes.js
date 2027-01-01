// The axes in the corner of a scene show which way the camera looks. They follow Blender's:
// a line to a round end for each positive side, a dimmer end without a line for each negative one.
// An Actor's arrows and the grid's zero lines use the same colors. Change them only here.
const axisColors = ['#ff7b72', '#8be58b', '#b3ccff'] // x, y and z.
const sideNames = [['left', 'right'], ['down', 'up'], ['back', 'front']] // As seen from the front.

// The negative half of the grid's zero lines is darker.
function sideColor(axis, sign) {
  return toRgb(axisColors[axis]).map(value => sign > 0 ? value : value * .5)
}

// Turns a direction such as [0, 1, 0] into the name of that side.
function sideName(side) {
  const axis = side.findIndex(value => value)
  return sideNames[axis][side[axis] > 0 ? 1 : 0]
}

// Sizes in CSS pixels. The canvas is a little larger, because near ends reach past the radius.
const axesRadius = 50
const endRadius = axesRadius * .2
const endDistance = axesRadius - endRadius
const axesLine = axesRadius / 20
const endRing = axesRadius / 30

// Part of a color over the Stage's background, so what is behind a dim end never shows through it.
function fadedColor(color, share) {
  const background = [16, 19, 23]
  return `rgb(${color.map((value, i) => Math.round(background[i] + (value * 255 - background[i]) * share))})`
}

// The six ends, farthest first, with x and y in pixels from the center.
function axisEnds({ right, up, near }) {
  const ends = []
  for (const axis of [0, 1, 2]) {
    for (const sign of [-1, 1]) {
      const depth = near[axis] * sign
      ends.push({
        axis, sign, depth,
        x: right[axis] * sign * endDistance,
        y: -up[axis] * sign * endDistance,
        radius: endRadius * (1 + depth * .08),
        aligned: Math.hypot(right[axis], up[axis]) < .001 // It points straight at the viewer, or away.
      })
    }
  }
  return ends.sort((first, second) => first.depth - second.depth)
}

function drawAxes(context, ends, hot, over) {
  const dark = '#000000'
  const straight = ends.some(end => end.aligned)
  const isHot = end => hot[end.axis] === end.sign
  context.lineCap = 'butt'
  context.font = `700 ${axesRadius / 4}px "JetBrains Mono", Consolas, monospace`
  context.letterSpacing = '-.5px'
  context.textAlign = 'center'
  context.textBaseline = 'middle'

  if (over) {
    context.fillStyle = 'rgba(255, 255, 255, .14)'
    context.beginPath()
    context.arc(0, 0, axesRadius, 0, 2 * Math.PI)
    context.fill()
  }

  for (const end of ends) {
    const { axis, sign, depth, x, y, radius, aligned } = end
    const color = toRgb(axisColors[axis])
    const full = fadedColor(color, .75 + depth * .25)

    // Looking straight along one axis, the other two show both halves.
    if (!aligned && (sign > 0 || straight)) {
      const line = context.createLinearGradient(0, 0, x, y)
      line.addColorStop(0, fadedColor(color, .75))
      line.addColorStop(1, full)
      context.strokeStyle = line
      context.lineWidth = axesLine
      context.beginPath()
      context.moveTo(-x * .03, -y * .03)
      context.lineTo(x, y)
      context.stroke()
    }

    if (aligned && depth < 0) continue // The end in front covers it.
    const filled = sign > 0 || aligned
    context.beginPath()
    context.arc(x, y, radius - endRing / 2, 0, 2 * Math.PI)
    context.fillStyle = filled ? full : fadedColor(color, .25)
    context.fill()
    context.strokeStyle = full
    context.lineWidth = endRing
    context.stroke()

    // A negative end only says its name under the pointer, or when it faces the viewer.
    if (sign < 0 && !aligned && !isHot(end)) continue
    context.fillStyle = isHot(end) ? '#ffffff' : dark
    context.fillText((sign > 0 ? '' : '−') + 'XYZ'[axis], x, y + .5)
  }
}

function createAxes({ turn, lookFrom }) {
  const root = document.createElement('canvas')
  root.className = 'axes'
  root.setAttribute('aria-label', 'Viewing direction')
  const context = root.getContext('2d')
  const noSide = [0, 0, 0]
  let axes
  let hot = noSide
  let press

  function draw(viewAxes) {
    const width = root.clientWidth
    if (!width) return

    axes = viewAxes
    const size = Math.round(width * (window.devicePixelRatio || 1))
    if (root.width !== size || root.height !== size) {
      root.width = size
      root.height = size
    }
    const scale = size / width
    context.setTransform(1, 0, 0, 1, 0, 0)
    context.clearRect(0, 0, size, size)
    context.setTransform(scale, 0, 0, scale, size / 2, size / 2)
    drawAxes(context, axisEnds(axes), hot, press || hot !== noSide)
  }

  // The end under the pointer, nearest to the viewer first. Anywhere else, the closest one.
  function findSide(event) {
    const bounds = root.getBoundingClientRect()
    const x = event.clientX - bounds.left - bounds.width / 2
    const y = event.clientY - bounds.top - bounds.height / 2
    const away = end => Math.hypot(end.x - x, end.y - y)
    const ends = axisEnds(axes).reverse()
    const found = ends.find(end => away(end) <= end.radius) ||
      ends.reduce((best, end) => away(end) < away(best) - .001 ? end : best)
    const side = [0, 0, 0]
    side[found.axis] = found.sign
    return side
  }

  function highlight(side) {
    if (hot.every((value, index) => value === side[index])) return

    hot = side
    if (axes) draw(axes)
  }

  function pointerDown(event) {
    if (press || !axes || !root.clientWidth || event.button !== 0) return

    root.setPointerCapture(event.pointerId)

    press = {
      id: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      lastX: event.clientX,
      lastY: event.clientY,
      dragging: false
    }

    highlight(findSide(event))
  }

  function moved(event) {
    const x = event.clientX - press.startX
    const y = event.clientY - press.startY
    return Math.hypot(x, y) >= 4
  }

  function pointerMove(event) {
    if (!axes || !root.clientWidth) return

    if (!press) {
      highlight(findSide(event))
      return
    }

    if (event.pointerId !== press.id) return

    if (!press.dragging) {
      if (!moved(event)) return
      press.dragging = true
      highlight(noSide)
    }

    const deltaX = event.clientX - press.lastX
    const deltaY = event.clientY - press.lastY
    press.lastX = event.clientX
    press.lastY = event.clientY

    turn(deltaX * .014, deltaY * .014)
  }

  function pointerUp(event) {
    if (!press || event.pointerId !== press.id) return

    const click = !press.dragging && !moved(event)
    press = undefined
    root.releasePointerCapture(event.pointerId)

    if (!root.clientWidth) {
      highlight(noSide)
      return
    }

    const side = findSide(event)

    if (event.pointerType === 'touch' || !root.matches(':hover')) {
      highlight(noSide)
    } else {
      highlight(side)
    }

    if (click) lookFrom(sideName(side))
  }

  function pointerCancel(event) {
    if (!press || event.pointerId !== press.id) return

    press = undefined
    highlight(noSide)
  }

  function pointerLeave(event) {
    if (press && event.pointerId !== press.id) return
    highlight(noSide)
  }

  root.addEventListener('pointerdown', pointerDown)
  root.addEventListener('pointermove', pointerMove)
  root.addEventListener('pointerup', pointerUp)
  root.addEventListener('pointercancel', pointerCancel)
  root.addEventListener('lostpointercapture', pointerCancel)
  root.addEventListener('pointerleave', pointerLeave)

  return { root, draw }
}

// The ball in the corner of a scene shows which way the camera looks. Each axis has the color that
// other 3D software gives it, and its negative side is a darker shade of the same color.
// An Actor's arrows and the grid's zero lines use the same colors. Change them only here.
const axisColors = ['#ff7b72', '#8be58b', '#b3ccff'] // x, y and z.
const darkShade = .5
const sideNames = [['left', 'right'], ['down', 'up'], ['back', 'front']] // As seen from the front.
const ballSize = .86 // Of the canvas. A click just outside the ball still counts for the nearest side.

function sideColor(axis, sign) {
  return toRgb(axisColors[axis]).map(value => sign > 0 ? value : value * darkShade)
}

// Turns a direction such as [0, 1, 0] into the name of that side.
function sideName(side) {
  const axis = side.findIndex(value => value)
  return sideNames[axis][side[axis] > 0 ? 1 : 0]
}

// Paints the ball pixel by pixel: where the line of sight meets it, which side that spot belongs to,
// and how the light falls there. Rows go down and y goes up.
function paintBall(pixels, size, { right, up, near }, hot) {
  const center = size / 2
  const radius = center * ballSize
  const seam = Math.max(.02, 1 / radius) // Half the dark line between two sides, and at least a pixel.
  const light = [-.5, .62, .6].map(value => value / Math.hypot(.5, .62, .6))
  const paints = [-1, 1].map(sign => [0, 1, 2].map(axis => {
    const color = sideColor(axis, sign)
    return hot[axis] === sign ? color.map(value => value + (1 - value) * .3) : color
  }))
  const dark = [.065, .08, .105]
  const spot = [0, 0, 0]
  pixels.fill(0)

  for (let row = 0; row < size; row++) {
    const y = (center - row - .5) / radius
    for (let column = 0; column < size; column++) {
      const x = (column + .5 - center) / radius
      const distance = Math.hypot(x, y)
      const inside = Math.min(1, (1 - distance) * radius + .5) // Less than 1 on the rim, to smooth it.
      if (inside <= 0) continue
      const z = Math.sqrt(Math.max(0, 1 - distance * distance))

      let first = 0
      let strongest = 0
      let second = 0
      for (let axis = 0; axis < 3; axis++) {
        spot[axis] = right[axis] * x + up[axis] * y + near[axis] * z
        const strength = Math.abs(spot[axis])
        if (strength > strongest) {
          second = strongest
          strongest = strength
          first = axis
        } else if (strength > second) second = strength
      }

      const color = paints[spot[first] > 0 ? 1 : 0][first]
      const apart = ((strongest - second) * Math.SQRT1_2 - seam) * radius + .5
      const painted = Math.max(0, Math.min(1, apart))
      const brightness = .74 + .3 * Math.max(0, x * light[0] + y * light[1] + z * light[2])
      const index = (row * size + column) * 4
      for (let channel = 0; channel < 3; channel++) {
        const value = dark[channel] + (color[channel] * brightness - dark[channel]) * painted
        pixels[index + channel] = value * 255
      }
      pixels[index + 3] = inside * 255
    }
  }
}

// A small upright label on each side in view: its axis and its sign.
function writeLabels(context, width, { right, up, near }) {
  const radius = width / 2 * ballSize
  context.font = `600 ${Math.round(width / 11)}px "JetBrains Mono", Consolas, monospace`
  context.letterSpacing = '-.5px'
  context.textAlign = 'center'
  context.textBaseline = 'middle'
  for (const axis of [0, 1, 2]) {
    for (const sign of [-1, 1]) {
      const visible = Math.min(1, near[axis] * sign * 8 + 1) // It fades as its side goes behind.
      if (visible <= 0) continue
      // A side seen from its edge shows only a strip along the rim. The label stays in the middle of that.
      const away = Math.hypot(right[axis], up[axis])
      const reach = sign * radius * Math.min(1, .855 / Math.max(away, .01))
      context.globalAlpha = visible
      context.fillStyle = sign > 0 ? '#101317' : '#ffffff'
      context.fillText((sign > 0 ? '+' : '−') + 'XYZ'[axis], width / 2 + right[axis] * reach, width / 2 - up[axis] * reach)
    }
  }
  context.globalAlpha = 1
}

function createBall({ turn, lookFrom }) {
  const root = document.createElement('canvas')
  root.className = 'ball'
  root.setAttribute('aria-label', 'Viewing direction')
  const context = root.getContext('2d')
  const noSide = [0, 0, 0]
  let image
  let axes
  let hot = noSide
  let press

  function draw(viewAxes) {
    const width = root.clientWidth
    if (!width) return

    axes = viewAxes
    const size = Math.round(width * (window.devicePixelRatio || 1))
    if (image?.width !== size) {
      root.width = size
      root.height = size
      image = context.createImageData(size, size)
    }
    paintBall(image.data, size, axes, hot)
    context.putImageData(image, 0, 0)
    context.setTransform(size / width, 0, 0, size / width, 0, 0)
    writeLabels(context, width, axes)
  }

  function findSide(event) {
    const bounds = root.getBoundingClientRect()
    const center = bounds.width / 2
    const radius = center * ballSize
    const x = (event.clientX - bounds.left - center) / radius
    const y = (bounds.top + center - event.clientY) / radius
    const distance = Math.hypot(x, y)

    // Just outside the rim, and for a captured pointer anywhere, the nearest spot on it counts.
    const scale = Math.max(1, distance)
    const horizontal = x / scale
    const vertical = y / scale
    const depth = Math.sqrt(Math.max(0, 1 - distance * distance))

    const direction = axes.right.map((value, index) => {
      return value * horizontal +
        axes.up[index] * vertical +
        axes.near[index] * depth
    })

    const magnitude = direction.map(Math.abs)
    const strongest = magnitude.indexOf(Math.max(...magnitude))
    const side = [0, 0, 0]
    side[strongest] = Math.sign(direction[strongest])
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

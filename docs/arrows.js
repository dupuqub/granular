// How far the shape goes from its center along an axis, before any scale.
function scaleReach(shape, axis) {
  const { min, max } = shape.box
  return max[axis] >= -min[axis] ? max[axis] : min[axis]
}

function arrowAxis(placement, handle) {
  if (handle.resize) return placement.axes[handle.axis]
  const direction = [0, 0, 0]
  direction[handle.axis] = 1
  return direction
}

function alongAxis(position, direction, distance) {
  return position.map((value, i) => value + direction[i] * distance)
}

// An arrow and its shaft move together. The square has a separate handle.
function arrowParts(placement, camera, hot) {
  const center = placement.position
  const origin = camera.project(center)
  if (origin.w <= .01) return []
  const scale = camera.scale / origin.w // Pixels in one unit, at the center itself.
  // Arrows follow the world's axes and squares follow the shape's own, so a turned shape has them apart.
  const rotated = placement.axes.some((axis, i) => axis[i] !== 1)

  function makeSquare(axis, color) {
    if (!placement.resize[axis]) return { closer: 0, parts: [] } // A plane has no depth to change.
    const { key: property, value, reach: stretch } = placement.resize[axis]
    const direction = placement.axes[axis]
    const reach = scaleReach(placement.shape, axis)
    const sign = reach < 0 ? -1 : 1

    // On a very small shape the squares stay outside the center.
    const edge = sign * Math.max(43 / scale, Math.abs(reach) * placement.scale[axis])
    const square = camera.project(alongAxis(center, direction, edge))
    const across = square.x - origin.x
    const down = square.y - origin.y
    const screenLength = Math.hypot(across, down)
    if (square.w <= 0 || (rotated && !hasRoom())) return { closer: 0, parts: [] }

    // A turned shape's square waits for the arrow nearest to it, so it never comes out beside that arrow's dot.
    function hasRoom() {
      const along = direction.map(Math.abs)
      const nearest = along.indexOf(Math.max(...along))
      if (arrows[nearest].dot) return false
      return along[nearest] > .999 || screenLength >= Math.abs(edge) * scale * .33
    }

    const handle = {
      axis, property, color,
      resize: true, value, reach: stretch, offset: edge, cursor: arrowCursor(across, down)
    }
    const parts = []
    if (rotated) {
      parts.push({
        kind: 'shaft', handle,
        start: origin, end: square,
        thickness: 4, stroke: 1.5
      })
    }
    const radius = hot === property ? 7.5 : 5.5
    parts.push({
      kind: 'square', handle,
      corners: [
        { x: square.x - radius, y: square.y - radius },
        { x: square.x + radius, y: square.y - radius },
        { x: square.x + radius, y: square.y + radius },
        { x: square.x - radius, y: square.y + radius }
      ],
      thickness: hot === property ? 2.5 : 1.5
    })

    const difference = camera.eye ? 1 / square.w - 1 / origin.w : sign * dot3(camera.near, direction)
    return { closer: difference / screenLength, parts }
  }

  function makeArrow(axis, property, color) {
    function pointAlong(distance) {
      const position = [...center]
      position[axis] += distance
      return camera.project(position)
    }

    // A sign keeps its size on screen, so its box is no reason for longer arrows.
    const half = hasSign(placement) ? 0 : Math.max(0, ...placement.corners.map(corner => corner[axis] - center[axis]))
    const edge = Math.max(43 / scale, half)
    const length = edge + 36 / scale
    const tip = pointAlong(length)
    const across = tip.x - origin.x
    const down = tip.y - origin.y
    const screenLength = Math.hypot(across, down)
    const handle = { axis, property, color, offset: length }
    const hovered = hot === property

    if (tip.w <= 0) return { closer: 0, parts: [] }

    // When there isn't room to show the direction, drag up to come closer.
    if (screenLength < length * scale * .33) {
      const away = camera.near[axis] < 0
      handle.dot = true
      handle.cursor = 'ns-resize'
      const dot = {
        kind: 'dot', handle, point: origin, away,
        radius: hovered ? 10 : 9,
        thickness: hovered ? 4 : 2
      }
      return { closer: away ? -Infinity : Infinity, parts: [dot], dot: true }
    }

    const horizontal = across / screenLength
    const vertical = down / screenLength
    handle.cursor = arrowCursor(across, down)

    function fromTip(forward, sideways) {
      return {
        x: tip.x + horizontal * forward - vertical * sideways,
        y: tip.y + vertical * forward + horizontal * sideways
      }
    }

    const enlargement = hovered ? 1.22 : 1
    const head = {
      kind: 'head', handle,
      corners: [
        fromTip(11 * enlargement, 0),
        fromTip(-5 * enlargement, 7 * enlargement),
        fromTip(-5 * enlargement, -7 * enlargement)
      ],
      thickness: hovered ? 4 : 3
    }
    const shaft = {
      kind: 'shaft', handle,
      start: origin,
      end: fromTip(-9, 0),
      thickness: hovered ? 9 : 6,
      stroke: hovered ? 5.5 : 3
    }

    const parts = [shaft]
    if (!rotated) parts.push(...makeSquare(axis, color).parts)

    // All three arrows start together. At a crossing, compare how quickly each
    // one comes closer for every pixel it travels across the picture.
    const difference = camera.eye ? 1 / tip.w - 1 / origin.w : camera.near[axis]
    const closer = difference / screenLength
    if (closer < 0) parts.unshift(head)
    else parts.push(head)
    return { closer, parts }
  }

  const arrows = [
    makeArrow(0, 'position.x', axisColors[0]),
    makeArrow(1, 'position.y', axisColors[1]),
    makeArrow(2, 'position.z', axisColors[2])
  ]
  if (rotated) {
    arrows.push(makeSquare(0, axisColors[0]))
    arrows.push(makeSquare(1, axisColors[1]))
    arrows.push(makeSquare(2, axisColors[2]))
  }
  arrows.sort((first, second) => first.closer - second.closer)
  return arrows.flatMap(arrow => arrow.parts)
}

function arrowCursor(across, down) {
  const angle = (Math.atan2(down, across) * 180 / Math.PI + 360) % 180
  if (angle < 22.5 || angle >= 157.5) return 'ew-resize'
  if (angle < 67.5) return 'nwse-resize'
  if (angle < 112.5) return 'ns-resize'
  return 'nesw-resize'
}

function drawArrows(context, parts) {
  const dark = '#101317'
  context.lineCap = 'round'
  context.lineJoin = 'round'

  function drawShaft(part) {
    context.beginPath()
    context.moveTo(part.start.x, part.start.y)
    context.lineTo(part.end.x, part.end.y)
    context.strokeStyle = dark
    context.lineWidth = part.thickness
    context.stroke()
    context.strokeStyle = part.handle.color
    context.lineWidth = part.stroke
    context.stroke()
  }

  function drawPolygon(part) {
    const [first, ...others] = part.corners
    context.beginPath()
    context.moveTo(first.x, first.y)
    for (const corner of others) context.lineTo(corner.x, corner.y)
    context.closePath()
    context.fillStyle = part.handle.color
    context.fill()
    context.strokeStyle = dark
    context.lineWidth = part.thickness
    context.stroke()
  }

  function drawDot(part) {
    const { x, y } = part.point
    context.beginPath()
    context.arc(x, y, part.radius, 0, 2 * Math.PI)
    context.fillStyle = dark
    context.fill()
    context.strokeStyle = part.handle.color
    context.lineWidth = part.thickness
    context.stroke()

    context.beginPath()
    if (part.away) {
      context.moveTo(x - 5, y - 5)
      context.lineTo(x + 5, y + 5)
      context.moveTo(x + 5, y - 5)
      context.lineTo(x - 5, y + 5)
      context.stroke()
    } else {
      context.arc(x, y, 3.5, 0, 2 * Math.PI)
      context.fillStyle = part.handle.color
      context.fill()
    }
  }

  for (const part of parts) {
    if (part.kind === 'shaft') drawShaft(part)
    else if (part.kind === 'dot') drawDot(part)
    else drawPolygon(part)
  }
}

function distanceToArrowPart(point, part) {
  const border = part.thickness / 2
  if (part.kind === 'shaft') {
    if (part.handle.resize) return Infinity
    return distanceToSegment(point, part.start, part.end) - border
  }
  if (part.kind === 'dot') {
    const distance = Math.hypot(point.x - part.point.x, point.y - part.point.y)
    return distance - part.radius - border
  }
  return distanceToPolygon(point, part.corners) - border
}

function pickArrow(parts, point, touch) {
  const reach = touch ? 16 : 7
  let nearest = null
  let nearestDistance = Infinity

  // Work back through the drawing order so a visible part always wins a tie.
  for (const part of [...parts].reverse()) {
    const distance = distanceToArrowPart(point, part)
    if (distance <= 0) return part.handle
    const withinReach = part.kind === 'shaft' ? reach * .6 : reach
    if (distance <= withinReach && distance < nearestDistance) {
      nearest = part.handle
      nearestDistance = distance
    }
  }
  return nearest
}

// Measure the drag along the projected axis, starting where the handle was.
function distanceAlongAxis(camera, placement, handle, across, down) {
  const axis = arrowAxis(placement, handle)
  const toward = dot3(camera.near, axis)
  const scale = camera.scale / camera.project(placement.position).w
  const farthest = 2000 / scale
  if (handle.dot) {
    const direction = toward < 0 ? -1 : 1
    return -down / (scale * .45) * direction
  }

  const position = alongAxis(placement.position, axis, handle.offset)
  const start = camera.project(position)

  // Take the measuring step away from the eye so it can't cross behind it.
  const step = toward > 0 ? -1 : 1
  const end = camera.project(alongAxis(position, axis, step / scale))
  const horizontal = (end.x - start.x) * step
  const vertical = (end.y - start.y) * step
  const length = Math.hypot(horizontal, vertical)
  if (!length) return 0

  const pixels = (across * horizontal + down * vertical) / length

  // Perspective divides the projected distance by w. Undo that division
  // using the change in w for the measuring step.
  const changeInW = (end.w - start.w) * step
  const divisor = length * end.w - pixels * changeInW
  if (divisor <= 0) return Math.sign(pixels) * farthest
  const distance = pixels * start.w / divisor / scale
  return Math.max(-farthest, Math.min(farthest, distance))
}

// Measure from the very spot that was grabbed, so it stays under the pointer in perspective.
function grabArrow(camera, placement, handle, point) {
  if (handle.dot) return handle
  const origin = camera.project(placement.position)
  const start = { ...handle, offset: 0 }
  return { ...handle, offset: distanceAlongAxis(camera, placement, start, point.x - origin.x, point.y - origin.y) }
}

// Step is the grid's cell size while snapping, or null. Only positions snap.
function arrowValue(camera, placement, handle, across, down, step) {
  const distance = distanceAlongAxis(camera, placement, handle, across, down)
  const original = handle.resize ? handle.value : placement.position[handle.axis]
  const reach = handle.resize ? handle.reach : 1
  const digits = dragDigits(camera, placement)
  if (step && !handle.resize) return snapTo(original + distance, step)
  const rounded = roundDrag(original + distance / reach, digits)
  return handle.resize ? Math.max(10 ** -digits, rounded) : rounded
}

// Where something new goes so that it touches what is under the pointer, on the side that faces the viewer.
// Something with a clearance, such as a light, stays that far from it instead.
// With nothing there, it goes as deep as the middle of the view. This is the only place that decides it.
function restingPosition(camera, placement, { under, forward, normal }, point, step) {
  const spot = camera.pointAt(point, under ? forward : 0)
  const { corners, position } = placement
  const middle = boxCenter(placement)
  const facing = camera.eye ? camera.eye.map((value, i) => value - spot[i]) : camera.near
  const side = normal && dot3(normal, facing) < 0 ? normal.map(value => -value) : normal
  const reach = under && side ? placement.clearance ?? Math.max(...corners.map(corner => dot3(side, corner) - dot3(side, middle))) : 0
  const digits = dragDigits(camera, { ...placement, position: spot })
  const resting = spot.map((value, i) => value + (reach && side[i] * reach) + position[i] - middle[i])
  const touching = under && side
  if (!step) {
    // Rounding must not push it into what it touches.
    return resting.map((value, i) => roundDrag(value, touching && Math.abs(side[i]) > .001 ? 4 : digits))
  }
  const snapped = resting.map(value => snapTo(value, step))
  if (!touching) return snapped

  // It still touches. The axis that the face points along most makes up for what the other two moved.
  const facings = side.map(Math.abs)
  const out = facings.indexOf(Math.max(...facings))
  const moved = snapped.reduce((sum, value, i) => i === out ? sum : sum + (value - resting[i]) * side[i], 0)
  snapped[out] = roundDrag(resting[out] - moved / side[out], 4)
  return snapped
}

// Closer views round more finely, so the shape still follows the pointer.
function dragDigits(camera, placement) {
  const scale = camera.scale / camera.project(placement.position).w
  return Math.max(1, Math.min(6, Math.round(Math.log10(scale / 10))))
}

function roundDrag(value, digits) {
  return Number(value.toFixed(digits)) + 0
}

// Onto the grid's own lines, wherever it came from. Twelve digits hide what 0.1 × 3 adds.
function snapTo(value, step) {
  return Number((Math.round(value / step) * step).toPrecision(12)) + 0
}

// Grabbing the shape itself slides it along two of the world's axes and leaves the third alone.
// A flat face that lines up with the world slides along itself: a front in x and y, a top in x and z.
// Any other face, or one seen almost edge-on, slides along the two axes that face the viewer most.
function grabShape(camera, forward, normal, point) {
  const spot = camera.pointAt(point, forward)
  const toward = camera.eye ? glbUnit(camera.eye.map((value, i) => value - spot[i])) : camera.near
  let fixed = normal ? normal.findIndex(value => Math.abs(value) > .999) : -1
  if (fixed < 0 || Math.abs(toward[fixed]) < .33) {
    const facing = toward.map(Math.abs)
    fixed = facing.indexOf(Math.max(...facing))
  }
  return { slide: true, spot, fixed, cursor: 'move' }
}

// The position that keeps the grabbed spot under the pointer, or null where the pointer is past the horizon.
function slidePosition(camera, placement, handle, point, step) {
  const { spot, fixed } = handle
  const start = camera.pointAt(point, 0)
  const direction = camera.pointAt(point, 1).map((value, i) => value - start[i])
  const forward = (spot[fixed] - start[fixed]) / direction[fixed]
  if (!Number.isFinite(forward) || 1 - camera.shrink * forward <= .01) return null

  const farthest = 2000 * camera.project(placement.position).w / camera.scale
  const digits = dragDigits(camera, placement)
  return placement.position.map((value, i) => {
    if (i === fixed) return value
    const distance = start[i] + direction[i] * forward - spot[i]
    const moved = value + Math.max(-farthest, Math.min(farthest, distance))
    return step ? snapTo(moved, step) : roundDrag(moved, digits)
  })
}

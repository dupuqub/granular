// The lever of a selected camera, sun or spot: a stick fixed to it, with a ring at its end. Dragging the ring swings
// the camera or the light around its own place. Nothing else in the scene matters to it. A bulb shines everywhere, so it has none.
const leverLength = 150 // Pixels when seen from the side, at any zoom.
const steepest = 89 // Degrees up or down for a camera, because straight up has no level.
const fastestTurn = 3 // Degrees around for each pixel, so a camera pulled over the top turns around smoothly.

function leverHandle(placement, camera) {
  if (!hasSign(placement) || placement.light?.kind === 'bulb') return null
  const origin = camera.project(placement.position)
  if (origin.w <= .01) return null
  const length = leverLength * origin.w / camera.scale
  const way = signDirection(placement)
  const point = camera.project(alongAxis(placement.position, way, length))
  if (point.w <= .01) return null
  const toward = camera.eye ? glbUnit(camera.eye.map((value, i) => value - placement.position[i])) : camera.near
  return { lever: true, property: 'lever', cursor: 'grab', origin, point, length, toward, facing: dot3(toward, way) }
}

// The rotation that makes a light shine in a direction, or a camera look there. Before is what a vertical one keeps.
function rotationToward({ lens }, [x, y, z], before = 0) {
  const degrees = angle => Number((angle * 180 / Math.PI).toFixed(1)) + 0
  const level = Math.hypot(x, z)
  return {
    'rotation.x': Number((degrees(Math.atan2(level, -y)) - (lens ? 90 : 0)).toFixed(1)) + 0,
    'rotation.y': level > 1e-6 * Math.abs(y) ? degrees(Math.atan2(-x, -z)) : before,
    'rotation.z': 0
  }
}

// Gives the direction for any distance dragged, in pixels. The viewer sees the lever lean away from a line between them
// and its foot, to some side. The ring stays under the pointer until it leans 60 degrees. From there it keeps an even pace,
// so pulling past the farthest it reaches swings it on, behind or in front, without a jump.
function leverSwing(placement, camera, { toward, length, facing }) {
  const middle = facing >= 0 ? toward : toward.map(value => -value)
  const right = glbUnit(camera.right.map((value, i) => value - toward[i] * dot3(camera.right, toward)))
  const up = glbCross(toward, right)

  // How many lengths from the foot the pointer is for each lean, every half degree. Perspective makes a near ring look farther.
  const away = camera.eye ? Math.hypot(...camera.eye.map((value, i) => value - placement.position[i])) : Infinity
  const nearness = length / away * (facing >= 0 ? 1 : -1)
  const step = Math.PI / 360
  const seen = lean => Math.sin(lean) / (1 - nearness * Math.cos(lean))
  const reach = [0]
  while (reach.length <= 360) {
    const i = reach.length
    reach.push(reach[i - 1] + Math.max(i <= 180 ? seen(i * step) - seen((i - 1) * step) : 0, .5 * step))
  }

  function reachOf(lean) {
    const i = Math.min(359, Math.floor(lean / step))
    return reach[i] + (reach[i + 1] - reach[i]) * (lean / step - i)
  }
  function leanOf(distance) {
    const i = reach.findIndex(value => value > distance)
    if (i < 0) return Math.PI + (distance - reach[360]) / .5
    return (i - 1 + (distance - reach[i - 1]) / (reach[i] - reach[i - 1])) * step
  }

  const way = signDirection(placement)
  const side = [dot3(way, right), dot3(way, up)]
  const aside = Math.hypot(...side)
  const start = side.map(value => aside ? value / aside * reachOf(Math.acos(Math.min(1, Math.abs(facing)))) : 0)

  return function directionAfter(across, down) {
    const x = start[0] + across / leverLength
    const y = start[1] - down / leverLength
    const distance = Math.hypot(x, y)
    const lean = leanOf(distance)
    const share = distance ? Math.sin(lean) / distance : 0
    return middle.map((value, i) => value * Math.cos(lean) + (right[i] * x + up[i] * y) * share)
  }
}

// The rotation after dragging this far. Pixels is how far the pointer went since the last one, and before is the turn it had.
function pullLever(placement, direction, pixels, before) {
  const next = rotationToward(placement, direction, before)
  if (!placement.lens) return next
  next['rotation.x'] = Math.max(-steepest, Math.min(steepest, next['rotation.x']))
  const shortest = degrees => degrees - 360 * Math.round(degrees / 360)
  const most = fastestTurn * pixels
  const turn = Math.max(-most, Math.min(most, shortest(next['rotation.y'] - before)))
  next['rotation.y'] = Number(shortest(before + turn).toFixed(1)) + 0
  return next
}

function drawLever(context, { origin, point, facing }, hot) {
  const radius = (hot ? 8.5 : 6.5) * (1 + .25 * facing) // Nearer is bigger.
  const across = point.x - origin.x
  const down = point.y - origin.y
  const long = Math.hypot(across, down)
  function stroke(width) {
    context.strokeStyle = '#101317'
    context.lineWidth = width + 2.5
    context.stroke()
    context.strokeStyle = '#87e9bf'
    context.lineWidth = width
    context.stroke()
  }
  context.lineCap = 'round'
  if (long > radius) {
    context.beginPath()
    context.moveTo(origin.x, origin.y)
    context.lineTo(point.x - across / long * radius, point.y - down / long * radius)
    stroke(1.5)
  }
  context.beginPath()
  context.arc(point.x, point.y, radius, 0, 2 * Math.PI)
  context.fillStyle = '#101317'
  context.fill()
  stroke(hot ? 3 : 2)
}

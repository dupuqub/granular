// Lights that an Actor can be: what they start with, what they give the renderer, and how Stage shows them.
// An unturned light shines straight down. Rotation x tilts it and y turns it around, like a lamp on a stand.
const lights = {
  sun: { name: 'Sun', values: { 'rotation.x': 40, 'rotation.y': -30, 'rotation.z': 0, color: '#ffffff', strength: 1 } },
  bulb: { name: 'Bulb', values: { color: '#ffffff', strength: 2 } },
  spot: { name: 'Spot', values: { 'rotation.x': 0, 'rotation.y': 0, 'rotation.z': 0, color: '#ffffff', strength: 3, angle: 45 } }
}

// Nothing to draw, and room to click and to see it when the whole scene shows.
const lightShape = { parts: [], meshes: [], materials: [], box: { min: [-.25, -.25, -.25], max: [.25, .25, .25] } }

// A light dropped on something stays this far from it, in meters, so it has something to shine on.
const lightClearance = 1.5

// Where a light shines, or a camera looks.
function signDirection({ axes, lens }) {
  return axes[lens ? 2 : 1].map(value => -value)
}

// What the renderer needs, in its own words, or null without lights: then colors stay as they are.
// A sun brings its sky, which reaches the sides it can't. At night there is almost none.
function lightingFrom(placements) {
  const shining = placements.filter(({ light }) => light)
  if (!shining.length) return null
  const suns = shining.filter(({ light }) => light.kind === 'sun').reduce((sum, { light }) => sum + light.strength, 0)
  return {
    ambient: { color: '#ffffff', strength: .03 + .17 * Math.min(1, suns) },
    lights: shining.map(placement => {
      const { kind, color, strength, angle } = placement.light
      return {
        kind: kind === 'bulb' ? 'point' : kind, color, strength, angle,
        position: placement.position, direction: signDirection(placement), shadows: true
      }
    })
  }
}

// Lights and cameras have a sign, and nothing to touch.
const hasSign = placement => !!(placement?.light || placement?.lens)

// The nearest one whose sign is under the pointer. Signs keep their size on screen, whatever the distance.
function signAt(placements, camera, point, reach = 15) {
  let nearest = null
  for (const placement of placements) {
    if (!hasSign(placement)) continue
    const { x, y, w } = camera.project(placement.position)
    if (w > .01 && Math.hypot(x - point.x, y - point.y) <= reach && !(nearest?.w < w)) nearest = { placement, w }
  }
  return nearest?.placement || null
}

const signColors = { dark: '#101317', plain: '#c5ccd3', chosen: '#87e9bf' }

// A dark line under each one keeps it visible over any color.
function strokeSign(context, color, width) {
  for (const [style, lineWidth] of [[signColors.dark, width + 2.5], [color, width]]) {
    Object.assign(context, { strokeStyle: style, lineWidth })
    context.stroke()
  }
}

// Each light's sign in its own color. Only the editor draws them.
function drawLights(context, camera, placements, outlined, hot) {
  context.lineCap = context.lineJoin = 'round'

  function drawCone(placement, handle) {
    const { position, axes, light } = placement
    const half = Math.min(89, light.angle / 2) * Math.PI / 180
    const ring = Array.from({ length: 33 }, (_, i) => {
      const turn = i / 16 * Math.PI
      const across = axes[0].map((value, axis) => value * Math.cos(turn) + axes[2][axis] * Math.sin(turn))
      const middle = alongAxis(position, signDirection(placement), handle.length * Math.cos(half))
      return camera.project(alongAxis(middle, across, handle.length * Math.sin(half)))
    })
    if (ring.some(({ w }) => w <= .01)) return
    context.beginPath()
    for (const { x, y } of ring) context.lineTo(x, y)
    for (const i of [0, 8, 16, 24]) {
      context.moveTo(handle.origin.x, handle.origin.y)
      context.lineTo(ring[i].x, ring[i].y)
    }
    strokeSign(context, signColors.chosen, 1)
  }

  for (const placement of placements) {
    if (!placement.light) continue
    const { kind, color } = placement.light
    const { x, y, w } = camera.project(placement.position)
    if (w <= .01) continue
    const chosen = placement === outlined
    const line = chosen ? signColors.chosen : signColors.plain
    const handle = chosen && leverHandle(placement, camera)
    if (handle) {
      if (kind === 'spot') drawCone(placement, handle)
      drawLever(context, handle, hot === 'lever')
    }

    context.beginPath()
    if (kind === 'sun') {
      for (let i = 0; i < 8; i++) {
        const turn = i * Math.PI / 4
        context.moveTo(x + 9 * Math.cos(turn), y + 9 * Math.sin(turn))
        context.lineTo(x + 12 * Math.cos(turn), y + 12 * Math.sin(turn))
      }
    } else if (kind === 'bulb') {
      context.moveTo(x - 3, y + 9)
      context.lineTo(x + 3, y + 9)
      context.moveTo(x - 1.5, y + 12)
      context.lineTo(x + 1.5, y + 12)
    } else {
      context.moveTo(x - 4, y - 7)
      context.lineTo(x - 9, y + 8)
      context.lineTo(x + 9, y + 8)
      context.lineTo(x + 4, y - 7)
    }
    strokeSign(context, line, 1.5)
    context.beginPath()
    context.arc(x, y - (kind === 'sun' ? 0 : 1), kind === 'spot' ? 4 : 6, 0, 2 * Math.PI)
    context.fillStyle = color
    context.fill()
    strokeSign(context, line, 1.5)
  }
}

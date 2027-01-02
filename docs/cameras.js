// Cameras that an Actor can be: what they start with, what they see as a plain view, and how Stage shows and aims them.
// An unturned camera looks along -z, like the flat view. Rotation x tilts it, y turns it around and z rolls it.
// A flat one sees everything at its true size, whatever the distance, and its height says how much fits.
const cameras = {
  camera: { name: 'Camera', values: { 'rotation.x': 0, 'rotation.y': 0, 'rotation.z': 0, fov: 45, flat: false, 'size.height': 6 } }
}

// What has a sign in Stage instead of a shape.
const signKinds = { ...lights, ...cameras }
const isCamera = item => Object.hasOwn(cameras, item.file ?? mainOf(item)?.file ?? '')

// The camera that a game is seen through: the first one that was placed.
function cameraOf(actors) {
  return actors.filter(isCamera).reduce((first, actor) => first?.placedId < actor.placedId ? first : actor, null)
}

const halfSlope = ({ fov }) => Math.tan(Math.max(1, Math.min(170, fov)) * Math.PI / 360)

// The plain view that createCamera and the renderer take, of what a placed camera sees.
// Shadows end at four picture heights behind what a view looks at, so that point goes where they cover what the camera can see.
function cameraView({ position, axes, lens }, aspect, placements) {
  const [right, , near] = axes
  const level = Math.hypot(near[0], near[2])
  const turned = {
    depth: 1,
    yaw: level > 1e-6 ? Math.atan2(-near[0], near[2]) : Math.atan2(right[2], right[0]),
    pitch: Math.atan2(near[1], level)
  }
  const unrolled = cameraAxes(turned)
  const roll = Math.atan2(dot3(right, unrolled.up), dot3(right, unrolled.right))

  const corners = placements.flatMap(placement => placement.corners)
  let farthest = 1
  let outside = 0 // How far the camera is from the box around everything.
  for (let axis = 0; axis < 3 && corners.length; axis++) {
    const values = corners.map(corner => corner[axis] - position[axis])
    const [low, high] = [values.reduce((a, b) => Math.min(a, b)), values.reduce((a, b) => Math.max(a, b))]
    farthest = Math.hypot(farthest, Math.max(-low, high))
    outside = Math.hypot(outside, Math.max(0, low, -high))
  }
  const reach = Math.min(farthest, 100 + 2 * outside)

  const height = Math.max(.001, lens.height)
  const slope = halfSlope(lens)
  const distance = lens.flat ? Math.max(0, reach - 4 * height) : reach / (1 + 8 * slope)
  const zoom = (lens.flat ? 2 / height : 1 / (distance * slope)) / baseZoom(turned, aspect)
  return { ...turned, roll, look: alongAxis(position, near, -distance), zoom, lens: lens.flat ? 0 : 1 / (distance * .08 * zoom) }
}

// A camera that was never turned looks at the middle of what the scene has when it arrives there.
function firstAim(scene, main, position) {
  const corners = scene.actors.map(placementFrom).filter(placement => !hasSign(placement)).flatMap(placement => placement.corners)
  if (!corners.length || axisNames.some(axis => main.values[`rotation.${axis}`])) return {}
  const middle = [0, 1, 2].map(axis => {
    const values = corners.map(corner => corner[axis])
    return (values.reduce((a, b) => Math.min(a, b)) + values.reduce((a, b) => Math.max(a, b))) / 2
  })
  return aimRotation({ position, lens: true }, middle) || {}
}

// Draws each camera, and faintly the edges of what it sees in a picture of this shape. Only the editor does.
function drawCameras(context, camera, placements, outlined, hot) {
  const dark = '#101317'
  const mint = '#87e9bf'
  context.lineCap = context.lineJoin = 'round'

  for (const placement of placements) {
    const { position, axes: [right, up, near], lens } = placement
    if (!lens) continue
    const { x, y, w } = camera.project(position)
    if (w <= .01) continue
    const chosen = placement === outlined
    const long = 120 * w / camera.scale
    const half = lens.flat ? lens.height / 2 : long * halfSlope(lens) / Math.hypot(1, halfSlope(lens))
    const far = lens.flat ? long : long / Math.hypot(1, halfSlope(lens))
    const corner = (across, above, ahead) => camera.project([0, 1, 2].map(i =>
      position[i] + right[i] * across * half * camera.width / camera.height + up[i] * above * half - near[i] * ahead))
    const sides = [[-1, 1], [1, 1], [1, -1], [-1, -1]]
    const ends = sides.map(([across, above]) => corner(across, above, far))
    const starts = lens.flat ? sides.map(([across, above]) => corner(across, above, 0)) : sides.map(() => ({ x, y, w }))
    const edges = [0, 1, 2, 3].flatMap(i => [[starts[i], ends[i]], [ends[i], ends[(i + 1) % 4]], ...lens.flat ? [[starts[i], starts[(i + 1) % 4]]] : []])
    context.beginPath()
    for (const [from, to] of edges) {
      if (from.w <= .01 || to.w <= .01) continue
      context.moveTo(from.x, from.y)
      context.lineTo(to.x, to.y)
    }
    // A mark on the side that is up.
    const mark = [corner(-.2, 1.08, far), corner(0, 1.3, far), corner(.2, 1.08, far)]
    if (mark.every(({ w }) => w > .01)) {
      context.moveTo(mark[0].x, mark[0].y)
      for (const { x, y } of [mark[1], mark[2], mark[0]]) context.lineTo(x, y)
    }
    context.globalAlpha = chosen ? .9 : .35
    context.strokeStyle = chosen ? mint : '#c5ccd3'
    context.lineWidth = 1
    context.stroke()
    context.globalAlpha = 1

    const handle = chosen && aimHandle(placement, camera)
    if (handle) {
      context.beginPath()
      context.moveTo(x, y)
      context.lineTo(handle.point.x, handle.point.y)
      context.lineWidth = 1.5
      context.stroke()
      context.beginPath()
      context.arc(handle.point.x, handle.point.y, hot === 'aim' ? 8 : 6, 0, 2 * Math.PI)
      context.fillStyle = dark
      context.fill()
      context.lineWidth = hot === 'aim' ? 3 : 2
      context.stroke()
    }

    context.beginPath()
    context.roundRect(x - 10, y - 6, 14, 12, 2)
    context.moveTo(x + 4, y - 1)
    context.lineTo(x + 10, y - 5)
    context.lineTo(x + 10, y + 5)
    context.lineTo(x + 4, y + 1)
    context.fillStyle = dark
    context.strokeStyle = dark
    context.lineWidth = 4
    context.stroke()
    context.fill()
    context.strokeStyle = chosen ? mint : '#c5ccd3'
    context.lineWidth = 1.5
    context.stroke()
  }
}

// What the selected camera sees, small in the corner. Little keeps it, so turning the editor's view draws it only once.
// Picture is a canvas where it was just drawn.
const littleSize = width => Math.max(.22, Math.min(.4, 130 / width))
function keepLittle(little, picture, width) {
  little.width = picture.width * littleSize(width)
  little.height = picture.height * littleSize(width)
  const context = little.getContext('2d')
  context.imageSmoothingQuality = 'high'
  context.drawImage(picture, 0, 0, little.width, little.height)
}
function drawLittle(context, little, width, height) {
  const [across, down] = [width, height].map(length => Math.round(length * littleSize(width)))
  const [x, y] = [width - across - 12, height - down - 12]
  context.drawImage(little, x, y, across, down)
  context.strokeStyle = '#87e9bf'
  context.lineWidth = 1
  context.strokeRect(x + .5, y + .5, across - 1, down - 1)
}

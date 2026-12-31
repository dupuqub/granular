// At depth 0 the camera looks straight ahead. At depth 1 it has made the whole turn.
function cameraAxes(view) {
  const yaw = view.yaw * view.depth
  const pitch = view.pitch * view.depth
  const sinYaw = Math.sin(yaw)
  const cosYaw = Math.cos(yaw)
  const sinPitch = Math.sin(pitch)
  const cosPitch = Math.cos(pitch)

  return {
    right: [cosYaw, 0, sinYaw],
    up: [sinPitch * sinYaw, cosPitch, -sinPitch * cosYaw],
    near: [-cosPitch * sinYaw, sinPitch, cosPitch * cosYaw]
  }
}

// The size of one unit when view.zoom is 1: a picture 9 units wide and 5.8 high fits.
function baseZoom(view, aspect) {
  return Math.min(2 / 5.8, 2 * aspect / 9) * (1 - .12 * view.depth)
}

// The camera turns around view.look, which is always in the middle of the picture.
// Zooming in brings the eye closer to it, so a scene of any size can fit.
function cameraProjection(view, aspect) {
  const { right, up, near } = cameraAxes(view)
  const { zoom: closeness = 1, look = [0, 0, 0] } = view
  const shrink = .08 * view.depth * closeness
  const zoom = baseZoom(view, aspect) * closeness

  function column(index) {
    return [
      right[index] * zoom / aspect,
      up[index] * zoom,
      0,
      -near[index] * shrink
    ]
  }

  const columns = [column(0), column(1), column(2)]
  const last = [0, 1, 2, 3].map(row => -columns.reduce((sum, values, axis) => sum + values[row] * look[axis], 0))
  last[3] += 1
  const matrix = new Float32Array([...columns.flat(), ...last])

  // In the flat view the eye is infinitely far in front of the picture.
  const eye = shrink ? look.map((value, axis) => value + near[axis] / shrink) : null

  return { right, up, near, matrix, eye, zoom, shrink, look }
}

function cameraMatrix(view, aspect) {
  return cameraProjection(view, aspect).matrix
}

// Screen positions and distances are in CSS pixels, whatever the canvas resolution.
function createCamera(view, width, height) {
  const { right, up, near, matrix, eye, zoom, shrink, look } = cameraProjection(view, width / height)
  const scale = zoom * height / 2

  // Use the very same numbers WebGL receives, including its rounding.
  function project([x, y, z]) {
    const across = matrix[0] * x + matrix[4] * y + matrix[8] * z + matrix[12]
    const above = matrix[1] * x + matrix[5] * y + matrix[9] * z + matrix[13]
    const w = matrix[3] * x + matrix[7] * y + matrix[11] * z + matrix[15]
    return {
      x: width / 2 + across * width / 2 / w,
      y: height / 2 - above * height / 2 / w,
      w
    }
  }

  // The world point under a screen point, at a distance in front of the look point.
  function pointAt(point, forward) {
    const w = 1 - shrink * forward
    const across = (point.x - width / 2) / scale * w
    const above = (height / 2 - point.y) / scale * w
    return look.map((value, axis) => value + right[axis] * across + up[axis] * above + near[axis] * forward)
  }

  // How far in front of the look point a plane is, along the line of sight through a screen point.
  function forwardTo(z, point) {
    const slope = (right[2] * (point.x - width / 2) + up[2] * (height / 2 - point.y)) / scale
    const divisor = near[2] - slope * shrink
    return Math.abs(divisor) < .000001 ? null : (z - look[2] - slope) / divisor
  }

  function forwardOf(position) {
    return position.reduce((sum, value, axis) => sum + (value - look[axis]) * near[axis], 0)
  }

  return { right, up, near, matrix, eye, scale, shrink, width, height, project, pointAt, forwardTo, forwardOf }
}

// What a screen point touches first, and how far forward it is.
// On empty space, plane is null and the distance is that of the nearest plane in the picture.
function planeAt(camera, ordered, point) {
  let closest = Infinity
  let nearby = 0
  for (const plane of [...ordered].reverse()) {
    const forward = camera.forwardTo(plane.z, point)
    if (forward !== null && 1 - camera.shrink * forward > .01) {
      const [x, y] = camera.pointAt(point, forward)
      const inside = Math.abs(x - plane.x) <= plane.width / 2 && Math.abs(y - plane.y) <= plane.height / 2
      if (inside) return { plane, forward }
    }

    // A thin or edge-on plane is easier to click with a few pixels to spare.
    const corners = planeCorners(plane).map(camera.project)
    if (corners.some(corner => corner.w <= .01)) continue
    const middle = camera.forwardOf([plane.x, plane.y, plane.z])
    const distance = distanceToPolygon(point, corners)
    if (distance < 5) return { plane, forward: middle }
    if (distance < closest) {
      closest = distance
      nearby = middle
    }
  }
  return { plane: null, forward: nearby }
}

function planeCorners(plane) {
  const left = plane.x - plane.width / 2
  const right = plane.x + plane.width / 2
  const bottom = plane.y - plane.height / 2
  const top = plane.y + plane.height / 2
  return [[left, bottom, plane.z], [right, bottom, plane.z], [right, top, plane.z], [left, top, plane.z]]
}

// Whatever is at this distance forward follows the pointer exactly.
function panView(view, camera, across, down, forward) {
  const units = (1 - camera.shrink * forward) / camera.scale
  view.look = view.look.map((value, axis) => {
    return value - camera.right[axis] * across * units + camera.up[axis] * down * units
  })
}

// Shrinking the whole camera around one point keeps that point still in the picture.
function zoomView(view, camera, point, forward, factor) {
  const still = camera.pointAt(point, forward)
  view.look = view.look.map((value, axis) => still[axis] + (value - still[axis]) / factor)
  view.zoom *= factor
}

// Turn around something nearer or farther from now on. The picture doesn't change.
function lookAtDistance(view, camera, forward) {
  view.look = view.look.map((value, axis) => value + camera.near[axis] * forward)
  view.zoom /= 1 - camera.shrink * forward
}

// The look point and zoom that show every plane from the view's direction.
function fitView(view, aspect, planes) {
  const corners = planes.flatMap(planeCorners)
  if (!corners.length) return { look: [0, 0, 0], zoom: 1 }
  const look = [0, 1, 2].map(axis => {
    const values = corners.map(corner => corner[axis])
    return (values.reduce((a, b) => Math.min(a, b)) + values.reduce((a, b) => Math.max(a, b))) / 2
  })
  const { right, up, near } = cameraAxes(view)
  const base = baseZoom(view, aspect)
  const filled = .87
  let zoom = Infinity
  for (const corner of corners) {
    const along = direction => corner.reduce((sum, value, axis) => sum + (value - look[axis]) * direction[axis], 0)
    const closer = .08 * view.depth * along(near)
    const across = base / aspect * Math.abs(along(right)) + filled * closer
    const above = base * Math.abs(along(up)) + filled * closer
    for (const need of [across / filled, above / filled, closer / .8]) {
      if (need > 0) zoom = Math.min(zoom, 1 / need)
    }
  }
  return { look, zoom: Number.isFinite(zoom) ? zoom : 1 }
}

// From the whole scene looking small, to its smallest plane filling the picture twice over.
function zoomLimits(view, aspect, planes) {
  const { zoom } = fitView(view, aspect, planes)
  const sizes = planes.flatMap(plane => [plane.width, plane.height]).filter(size => size > 0)
  const smallest = sizes.reduce((a, b) => Math.min(a, b), Infinity)
  return [zoom / 4, Math.max(zoom * 4, 4 / (baseZoom(view, aspect) * smallest))]
}

function distanceToSegment(point, start, end) {
  const across = end.x - start.x
  const down = end.y - start.y
  const lengthSquared = across * across + down * down
  if (!lengthSquared) return Math.hypot(point.x - start.x, point.y - start.y)

  const along = (point.x - start.x) * across + (point.y - start.y) * down
  const fraction = Math.max(0, Math.min(1, along / lengthSquared))
  const nearestX = start.x + across * fraction
  const nearestY = start.y + down * fraction
  return Math.hypot(point.x - nearestX, point.y - nearestY)
}

// A point inside has distance zero. A polygon seen edge-on still has its edges.
function distanceToPolygon(point, corners) {
  let inside = false
  let distance = Infinity
  let previous = corners[corners.length - 1]

  for (const corner of corners) {
    distance = Math.min(distance, distanceToSegment(point, previous, corner))
    if ((previous.y > point.y) !== (corner.y > point.y)) {
      const fraction = (point.y - previous.y) / (corner.y - previous.y)
      const crossing = previous.x + (corner.x - previous.x) * fraction
      if (point.x < crossing) inside = !inside
    }
    previous = corner
  }

  return inside ? 0 : distance
}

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

function cameraProjection(view, aspect) {
  const { right, up, near } = cameraAxes(view)
  const shrink = .08 * view.depth
  const zoom = Math.min(2 / 5.8, 2 * aspect / 9) * (1 - .12 * view.depth)
  const turnAroundZ = 1.5

  function column(index) {
    return [
      right[index] * zoom / aspect,
      up[index] * zoom,
      0,
      -near[index] * shrink
    ]
  }

  const last = column(2).map(value => -value * turnAroundZ)
  last[3] += 1
  const matrix = new Float32Array([...column(0), ...column(1), ...column(2), ...last])

  // In the flat view the eye is infinitely far in front of the picture.
  const eye = shrink ? [
    near[0] / shrink,
    near[1] / shrink,
    turnAroundZ + near[2] / shrink
  ] : null

  return { right, up, near, matrix, eye, zoom }
}

function cameraMatrix(view, aspect) {
  return cameraProjection(view, aspect).matrix
}

// Screen positions and distances are in CSS pixels, whatever the canvas resolution.
function createCamera(view, width, height) {
  const { right, up, near, matrix, eye, zoom } = cameraProjection(view, width / height)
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

  return { right, up, near, matrix, eye, scale, project }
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

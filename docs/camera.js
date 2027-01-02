// A view is { depth, yaw, pitch, look, zoom }, and may have two more. Roll turns the picture around its middle. Lens is how
// strong the perspective is, with 1 for the usual one and 0 for none.
// At depth 0 the camera looks straight ahead. At depth 1 it has made the whole turn.
function cameraAxes(view) {
  const yaw = view.yaw * view.depth
  const pitch = view.pitch * view.depth
  const sinYaw = Math.sin(yaw)
  const cosYaw = Math.cos(yaw)
  const sinPitch = Math.sin(pitch)
  const cosPitch = Math.cos(pitch)

  const right = [cosYaw, 0, sinYaw]
  const up = [sinPitch * sinYaw, cosPitch, -sinPitch * cosYaw]
  const near = [-cosPitch * sinYaw, sinPitch, cosPitch * cosYaw]
  const roll = (view.roll || 0) * view.depth
  if (!roll) return { right, up, near }
  const [cos, sin] = [Math.cos(roll), Math.sin(roll)]
  return { right: right.map((value, i) => value * cos + up[i] * sin), up: up.map((value, i) => value * cos - right[i] * sin), near }
}

// The size of one unit when view.zoom is 1: a picture 9 units wide and 5.8 high fits.
function baseZoom(view, aspect) {
  return Math.min(2 / 5.8, 2 * aspect / 9) * (1 - .12 * view.depth)
}

// The camera turns around view.look, which is always in the middle of the picture.
// Zooming in brings the eye closer to it, so a scene of any size can fit.
function cameraProjection(view, aspect) {
  const { right, up, near } = cameraAxes(view)
  const { zoom: closeness = 1, look = [0, 0, 0], lens = 1 } = view
  const shrink = .08 * view.depth * closeness * lens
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

  function forwardOf(position) {
    return position.reduce((sum, value, axis) => sum + (value - look[axis]) * near[axis], 0)
  }

  return { right, up, near, look, matrix, eye, scale, shrink, width, height, project, pointAt, forwardOf }
}

function projectedHull(points) {
  points.sort((a, b) => a.x - b.x || a.y - b.y)

  function halfHull(list) {
    const hull = []
    for (const p of list) {
      while (hull.length >= 2) {
        const a = hull[hull.length - 2]
        const b = hull[hull.length - 1]
        if ((b.x - a.x) * (p.y - a.y) > (b.y - a.y) * (p.x - a.x)) break
        hull.pop()
      }
      hull.push(p)
    }
    hull.pop()
    return hull
  }

  return halfHull(points).concat(halfHull(points.reverse()))
}

function edgeForward(camera, placement, point) {
  let best = null
  const { parts } = placement.shape
  for (const part of parts.length ? parts : [null]) { // Without a model, its box has edges too.
    const edges = part ? hardEdges(part) : boxEdges
    const v = part?.positions
    const projected = []

    function vertex(i) {
      if (!projected[i]) {
        const world = v ? shapePoint(placement.matrix, v[3 * i], v[3 * i + 1], v[3 * i + 2]) : placement.corners[i]
        projected[i] = { ...camera.project(world), forward: camera.forwardOf(world) }
      }
      return projected[i]
    }

    let i = 0
    while (i < edges.length) {
      const a = vertex(edges[i])
      const b = vertex(edges[i + 1])
      i += 2
      const dx = b.x - a.x
      const dy = b.y - a.y
      const length = dx * dx + dy * dy
      const along = (point.x - a.x) * dx + (point.y - a.y) * dy
      const f = length ? Math.max(0, Math.min(1, along / length)) : Number(b.forward > a.forward)
      if (Math.hypot(point.x - a.x - f * dx, point.y - a.y - f * dy) > 5) continue

      // Screen fractions divide by w. Convert back before interpolating depth.
      const t = f * a.w / ((1 - f) * b.w + f * a.w)
      const forward = a.forward + (b.forward - a.forward) * t
      if (best === null || forward > best) best = forward
    }
  }
  return best
}

// What a screen point touches first, how far forward it is, and which way the face there points.
// On empty space use the center of the nearest box in the picture.
function placementAt(camera, placements, point) {
  const origin = camera.pointAt(point, 0)
  const direction = camera.pointAt(point, 1).map((value, i) => value - origin[i])
  let closest = Infinity
  let nearby = 0
  let best = null
  let normal = null
  let forward = -Infinity

  function nearer(t, previous) {
    return 1 - camera.shrink * t > .01 && (previous === null || t > previous)
  }

  for (const placement of placements) {
    const surface = hitShape(placement, origin, direction, nearer)
    let hit = surface && surface.distance
    if (hit === null) {
      const corners = placement.corners.map(camera.project)
      if (corners.some(corner => corner.w <= .01)) continue
      const distance = distanceToPolygon(point, projectedHull(corners))
      if (distance <= closest) {
        closest = distance
        nearby = camera.forwardOf(boxCenter(placement))
      }

      // A thin or edge-on shape is easier to click with a few pixels to spare.
      if (distance <= 5) hit = edgeForward(camera, placement, point)
    }
    if (hit !== null && hit >= forward - 1e-9) {
      best = placement
      forward = hit
      normal = surface && surface.normal
    }
  }
  return { placement: best, forward: best ? forward : nearby, normal }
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

// The look point and zoom that show every shape from the view's direction.
function fitView(view, aspect, placements) {
  const corners = placements.flatMap(placement => placement.corners)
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
    const closer = .08 * view.depth * (view.lens ?? 1) * along(near)
    const across = base / aspect * Math.abs(along(right)) + filled * closer
    const above = base * Math.abs(along(up)) + filled * closer
    for (const need of [across / filled, above / filled, closer / .8]) {
      if (need > 0) zoom = Math.min(zoom, 1 / need)
    }
  }
  return { look, zoom: Number.isFinite(zoom) ? zoom : 1 }
}

// From 20 kilometers filling the picture's height, to 10 centimeters. Bigger scenes and smaller things go beyond that.
function zoomLimits(view, aspect, placements) {
  const { zoom } = fitView(view, aspect, placements)
  const sizes = placements.flatMap(({ shape, scale }) => {
    const { min, max } = shape.box
    return max.map((value, i) => (value - min[i]) * scale[i])
  }).filter(size => size > 0)
  const smallest = sizes.reduce((a, b) => Math.min(a, b), Infinity)
  const showing = meters => 2 / (baseZoom(view, aspect) * meters)
  return [Math.min(zoom / 4, showing(20000)), Math.max(zoom * 4, showing(.1), showing(smallest / 2))]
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

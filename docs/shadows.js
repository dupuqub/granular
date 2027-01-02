// Shadow maps know the lights, camera, placement boxes and the parts that can block light.
const shadowFragment = `#version 300 es
  precision highp float;
  precision highp sampler2D;

  in vec4 tint;
  in vec2 firstUV;
  in vec2 secondUV;

  uniform sampler2D baseMap;
  uniform mat3 uvMatrix;
  uniform bool secondSet;
  uniform float opacity;
  uniform float cutoff;

  void main() {
    if (cutoff >= 0.0) {
      vec2 uv = secondSet ? secondUV : firstUV;
      uv = (uvMatrix * vec3(uv, 1.0)).xy;
      float alpha = opacity * (texture(baseMap, uv).a * tint.a);
      if (alpha < cutoff) discard;
    }
  }`

const pointShadowDirections = [
  [1, 0, 0], [-1, 0, 0],
  [0, 1, 0], [0, -1, 0],
  [0, 0, 1], [0, 0, -1]
]

function shadowAxes(forward) {
  const [x, y, z] = forward
  const across = Math.abs(y) < .99 ? [-z, 0, x] : [0, z, -y]
  const length = Math.hypot(...across)
  const right = across.map(value => value / length)
  const up = [
    right[1] * z - right[2] * y,
    right[2] * x - right[0] * z,
    right[0] * y - right[1] * x
  ]
  return { right, up }
}

function shadowRow(axis, scale, offset) {
  return [axis[0] * scale, axis[1] * scale, axis[2] * scale, offset]
}

function shadowMatrix(x, y, z, w) {
  return new Float32Array([
    x[0], y[0], z[0], w[0],
    x[1], y[1], z[1], w[1],
    x[2], y[2], z[2], w[2],
    x[3], y[3], z[3], w[3]
  ])
}

// A box is outside if all its corners are beyond the same clip plane.
function inShadowMap(matrix, corners) {
  let outside = 63
  for (const corner of corners) {
    const a = corner[0]
    const b = corner[1]
    const c = corner[2]
    const x = matrix[0] * a + matrix[4] * b + matrix[8] * c + matrix[12]
    const y = matrix[1] * a + matrix[5] * b + matrix[9] * c + matrix[13]
    const z = matrix[2] * a + matrix[6] * b + matrix[10] * c + matrix[14]
    const w = matrix[3] * a + matrix[7] * b + matrix[11] * c + matrix[15]
    let code = 0
    if (x < -w) code |= 1
    if (x > w) code |= 2
    if (y < -w) code |= 4
    if (y > w) code |= 8
    if (z < -w) code |= 16
    if (z > w) code |= 32
    outside &= code
    if (!outside) return true
  }
  return false
}

// Clip edges in both directions so a large floor can fill the view with every corner off screen.
function visibleShadowPoints(placements, camera) {
  const { right, up, near, look, width, height, scale, shrink } = camera
  const points = []
  let back = Infinity
  let front = -Infinity
  for (const { corners } of placements) {
    for (const corner of corners) {
      const depth = camera.forwardOf(corner)
      back = Math.min(back, depth)
      front = Math.max(front, depth)
    }
  }
  // A floor that reaches the horizon would spread the map too thin to see any shadow.
  // So shadows of the sun end four picture heights behind what the camera looks at.
  if (shrink) {
    front = Math.min(front, .99 / shrink)
    back = Math.max(back, -4 * height / scale)
  }
  if (front < back) return points

  const viewCorners = []
  for (const depth of [back, front]) {
    for (const y of [0, height]) {
      for (const x of [0, width]) viewCorners.push(camera.pointAt({ x, y }, depth))
    }
  }

  const viewPlanes = []
  function sides(axis, half) {
    for (const sign of [-1, 1]) {
      const normal = axis.map((value, i) => sign * value + half * shrink * near[i])
      viewPlanes.push([normal, dot3(normal, look) + half])
    }
  }
  sides(right, width / (2 * scale))
  sides(up, height / (2 * scale))
  viewPlanes.push([near, dot3(near, look) + front])
  viewPlanes.push([near.map(value => -value), -dot3(near, look) - back])

  function add(a, b, t) {
    points.push(
      a[0] + (b[0] - a[0]) * t,
      a[1] + (b[1] - a[1]) * t,
      a[2] + (b[2] - a[2]) * t
    )
  }

  function clipEdges(corners, planes) {
    for (let i = 0; i < boxEdges.length; i += 2) {
      const a = corners[boxEdges[i]]
      const b = corners[boxEdges[i + 1]]
      let start = 0
      let end = 1
      for (let j = 0; j < planes.length; j++) {
        const axis = planes[j][0]
        const bound = planes[j][1]
        const first = dot3(axis, a) - bound
        const last = dot3(axis, b) - bound
        if (first > 0 && last > 0) {
          start = 2
          break
        }
        if (first > 0) start = Math.max(start, first / (first - last))
        if (last > 0) end = Math.min(end, first / (first - last))
        if (start > end) break
      }
      if (start <= end) {
        add(a, b, start)
        if (end > start) add(a, b, end)
      }
    }
  }

  for (const { axes, corners } of placements) {
    clipEdges(corners, viewPlanes)
    const planes = []
    for (const axis of axes) {
      const a = dot3(axis, corners[0])
      const b = dot3(axis, corners[7])
      const pad = Math.max(1e-9, Math.abs(a - b) * 1e-9)
      planes.push([axis, Math.max(a, b) + pad])
      planes.push([axis.map(value => -value), -Math.min(a, b) + pad])
    }
    clipEdges(viewCorners, planes)
  }
  return points
}

function sunShadowLayer(light, points, casters, size) {
  const forward = light.direction
  const { right, up } = shadowAxes(forward)

  function bounds(axis) {
    let low = Infinity
    let high = -Infinity
    for (let i = 0; i < points.length; i += 3) {
      const value = axis[0] * points[i] + axis[1] * points[i + 1] + axis[2] * points[i + 2]
      low = Math.min(low, value)
      high = Math.max(high, value)
    }
    return [low, high]
  }

  // Fit the visible parts of receiver boxes in light space, with a small filtering border.
  // Round the span up in small steps and snap the center to whole texels while panning.
  // Off-screen casters can extend the near end of the depth range without widening the map.
  const [left, rightEdge] = bounds(right)
  const [bottom, top] = bounds(up)
  let [front, back] = bounds(forward)
  const span = Math.max(rightEdge - left, top - bottom, .00001)
  const step = 2 ** (Math.ceil(Math.log2(span) * 32) / 32) / (size - 8)
  const radius = size * step / 2
  const x = Math.round((left + rightEdge) / (2 * step)) * step
  const y = Math.round((bottom + top) / (2 * step)) * step

  const matrix = shadowMatrix(
    shadowRow(right, 1 / radius, -x / radius),
    shadowRow(up, 1 / radius, -y / radius),
    [0, 0, 0, 0],
    [0, 0, 0, 1]
  )

  for (const { corners } of casters) {
    if (!inShadowMap(matrix, corners)) continue
    for (const corner of corners) front = Math.min(front, dot3(forward, corner))
  }

  const pad = Math.max(step * 4, (back - front) * .001, 1e-6)
  front -= pad
  back += pad
  const depth = 2 / (back - front)
  matrix[2] = forward[0] * depth
  matrix[6] = forward[1] * depth
  matrix[10] = forward[2] * depth
  matrix[14] = -(back + front) / (back - front)
  return { matrix, step }
}

function localShadowLayers(light, placements, size) {
  const origin = light.position
  let farthest = 0
  let nearestExtent = Infinity
  for (const { shape, corners } of placements) {
    if (!shape.parts.length) continue
    let extent = 0
    for (const corner of corners) {
      const x = corner[0] - origin[0]
      const y = corner[1] - origin[1]
      const z = corner[2] - origin[2]
      extent = Math.max(extent, x * x + y * y + z * z)
    }
    farthest = Math.max(farthest, extent)
    if (extent > 0) nearestExtent = Math.min(nearestExtent, extent)
  }

  const extent = Math.sqrt(farthest)
  const reference = Math.min(light.range || Infinity, Math.sqrt(nearestExtent), extent)
  const near = Math.max(1e-6, reference * .0005)
  const far = Math.max(near * 2, extent * 1.01)
  const depth = (far + near) / (far - near)
  const shift = -2 * far * near / (far - near)

  // Leave enough overlap for the filter, the normal offset and the blend between cube faces.
  const point = light.kind === 'point'
  const tangent = point ? 1 : Math.tan(Math.min(light.halfAngle, Math.PI / 2 - .0001))
  const slope = tangent / (1 - 12 / size)
  const directions = point ? pointShadowDirections : [light.direction]
  return directions.map(forward => {
    const { right, up } = shadowAxes(forward)
    const start = dot3(forward, origin)
    const matrix = shadowMatrix(
      shadowRow(right, 1 / slope, -dot3(right, origin) / slope),
      shadowRow(up, 1 / slope, -dot3(up, origin) / slope),
      shadowRow(forward, depth, shift - depth * start),
      shadowRow(forward, 1, -start)
    )
    return { matrix, step: 2 * slope / size, face: [1 / slope, depth, shift, 2 * slope / size] }
  })
}

// What can change a caster's shadow.
function casterMarks({ shape, matrix }) {
  const marks = [shape.images, ...matrix]
  for (const part of shape.parts) {
    const { seeThrough, alphaCutoff, opacity, baseColorTexture } = shape.materials[part.material]
    marks.push(part, seeThrough, alphaCutoff, opacity, baseColorTexture)
  }
  return marks
}

function sameMarks(a, b) {
  return !!a && a.length === b.length && a.every((value, i) => value === b[i])
}

function createShadowDrawing(gl, partBuffers) {
  const viewport = gl.getParameter(gl.MAX_VIEWPORT_DIMS)
  const limit = Math.min(gl.getParameter(gl.MAX_TEXTURE_SIZE), viewport[0], viewport[1])
  const store = materialTextureStore(gl)
  const target = gl.TEXTURE_2D_ARRAY
  const identity = new Float32Array([1, 0, 0, 0, 1, 0, 0, 0, 1])

  // Every light has room here. A point needs six maps, so its maps are smaller.
  const flat = createMaps(Math.min(2048, limit), materialShadowUnit)
  const cube = createMaps(Math.min(1024, limit), materialShadowUnit + 1)
  const matrices = new Float32Array(materialLightLimit * 16)
  const steps = new Float32Array(materialLightLimit)
  const faces = new Float32Array(materialLightLimit * 4)
  let marks = [] // Each caster's. An unchanged caster keeps the same list from one picture to the next.
  let framebuffer = null
  let drawing = null

  function createMaps(size, unit) {
    const texture = gl.createTexture()
    gl.activeTexture(gl.TEXTURE0 + unit)
    gl.bindTexture(target, texture)
    gl.texParameteri(target, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
    gl.texParameteri(target, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
    gl.texParameteri(target, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
    gl.texParameteri(target, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
    gl.texParameteri(target, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE)
    gl.texParameteri(target, gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL)
    gl.texParameteri(target, gl.TEXTURE_BASE_LEVEL, 0)
    gl.texParameteri(target, gl.TEXTURE_MAX_LEVEL, 0)
    gl.activeTexture(gl.TEXTURE0)
    return { size, unit, texture, capacity: -1, drawn: [] } // drawn has each map's last matrix and casters.
  }

  function allocate(maps, count) {
    if (count <= maps.capacity) return
    gl.activeTexture(gl.TEXTURE0 + maps.unit)
    gl.bindTexture(target, maps.texture)
    // The comparison sampler needs a complete array even when no light casts a shadow.
    const side = count ? maps.size : 1
    gl.texImage3D(target, 0, gl.DEPTH_COMPONENT24, side, side, Math.max(1, count), 0,
      gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, null)
    maps.capacity = count
    maps.drawn = []
    gl.activeTexture(gl.TEXTURE0)
  }

  function drawCasters(casters, layer) {
    const { uniforms } = drawing
    gl.uniformMatrix4fv(uniforms.camera, false, layer.matrix)
    let bound = null
    for (const { shape, matrix } of casters) {
      gl.uniformMatrix4fv(uniforms.model, false, matrix)
      for (const part of shape.parts) {
        const material = shape.materials[part.material]
        if (material.seeThrough) continue
        const cutoff = material.alphaCutoff ?? -1
        gl.uniform1f(uniforms.cutoff, cutoff)
        const map = cutoff >= 0 && material.baseColorTexture
        let image = store.white
        if (cutoff >= 0) {
          gl.uniform1f(uniforms.opacity, material.opacity ?? 1)
          gl.uniform1i(uniforms.secondSet, map?.texCoord === 1)
          gl.uniformMatrix3fv(uniforms.uvMatrix, false, map ? store.matrix(map) : identity)
          if (map) image = store.texture(shape.images[map.image], true, map.sampler)
        }
        if (image !== bound) {
          gl.bindTexture(gl.TEXTURE_2D, image)
          bound = image
        }
        const { vao, triangles } = partBuffers(part)
        gl.bindVertexArray(vao)
        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, triangles)
        gl.drawElements(gl.TRIANGLES, part.indices.length, gl.UNSIGNED_INT, 0)
      }
    }
  }

  // A map is drawn again only when its light moved or something in it changed, so moving the camera costs little.
  function render(maps, layers, casters, changed) {
    const stale = []
    for (const [i, { matrix }] of layers.entries()) {
      const last = maps.drawn[i]
      const moved = !sameMarks(last?.matrix, matrix)
      if (!moved && !changed) continue
      const inside = casters.map((_, index) => index).filter(index => inShadowMap(matrix, casters[index].corners))
      const shown = inside.map(index => marks[index])
      if (moved || !sameMarks(last.shown, shown)) stale.push({ i, matrix, shown, inside })
    }
    if (!stale.length) return
    if (!drawing) {
      drawing = createMaterialProgram(gl, materialVertex, shadowFragment, [
        'camera', 'model', 'baseMap', 'uvMatrix', 'secondSet', 'opacity', 'cutoff'
      ])
      gl.uniform1i(drawing.uniforms.baseMap, 0)
      framebuffer = gl.createFramebuffer()
    }
    const culling = gl.isEnabled(gl.CULL_FACE)
    gl.useProgram(drawing.program)
    gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer)
    gl.drawBuffers([gl.NONE])
    gl.readBuffer(gl.NONE)
    gl.viewport(0, 0, maps.size, maps.size)
    gl.colorMask(false, false, false, false)
    gl.depthMask(true)
    gl.depthFunc(gl.LESS)
    gl.disable(gl.BLEND)
    gl.disable(gl.CULL_FACE)
    gl.enable(gl.POLYGON_OFFSET_FILL)
    gl.polygonOffset(1.3, 2)
    gl.activeTexture(gl.TEXTURE0)
    gl.bindTexture(gl.TEXTURE_2D, store.white)

    try {
      for (const { i, matrix, shown, inside } of stale) {
        gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, maps.texture, 0, i)
        if (i === stale[0].i && gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) {
          throw new Error('Incomplete shadow framebuffer')
        }
        gl.clear(gl.DEPTH_BUFFER_BIT)
        drawCasters(inside.map(index => casters[index]), layers[i])
        maps.drawn[i] = { matrix, shown }
      }
    } finally {
      gl.bindFramebuffer(gl.FRAMEBUFFER, null)
      gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight)
      gl.colorMask(true, true, true, true)
      gl.depthMask(true)
      gl.depthFunc(gl.LEQUAL)
      gl.disable(gl.POLYGON_OFFSET_FILL)
      gl.polygonOffset(1, 1)
      if (culling) gl.enable(gl.CULL_FACE)
      gl.enable(gl.BLEND)
      gl.activeTexture(gl.TEXTURE0)
    }
  }

  return function drawShadows(placements, camera, { lights, receivers }) {
    const casters = placements.filter(({ shape }) =>
      shape.parts.some(part => !shape.materials[part.material].seeThrough))
    const flats = []
    const cubes = []
    let visible = null

    for (const light of casters.length ? lights : []) {
      if (!light.shadows) continue
      if (light.kind === 'point') {
        const layers = localShadowLayers(light, placements, cube.size)
        light.shadow = cubes.length / 6
        faces.set(layers[0].face, light.shadow * 4)
        cubes.push(...layers)
        continue
      }

      if (light.kind === 'sun') visible ||= visibleShadowPoints(receivers, camera)
      if (light.kind === 'sun' && !visible.length) continue
      const layer = light.kind === 'sun'
        ? sunShadowLayer(light, visible, casters, flat.size)
        : localShadowLayers(light, placements, flat.size)[0]
      light.shadow = flats.length
      matrices.set(layer.matrix, light.shadow * 16)
      steps[light.shadow] = layer.step
      flats.push(layer)
    }

    allocate(flat, flats.length)
    allocate(cube, cubes.length)
    if (flats.length || cubes.length) {
      const now = casters.map((caster, i) => {
        const fresh = casterMarks(caster)
        return sameMarks(marks[i], fresh) ? marks[i] : fresh
      })
      const changed = !sameMarks(marks, now)
      marks = now
      render(flat, flats, casters, changed)
      render(cube, cubes, casters, changed)
    }
    return { flat, cube, matrices, steps, faces }
  }
}

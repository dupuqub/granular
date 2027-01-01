// Rendering draws the shapes it is given with WebGL 2. It knows nothing about contact.
function toRgb(hex) {
  return [1, 3, 5].map(index => parseInt(hex.slice(index, index + 2), 16) / 255)
}

function depthMatrix(placements, camera) {
  const matrix = camera.matrix.slice()
  let min = Infinity
  let max = -Infinity
  for (const { corners } of placements) {
    for (const corner of corners) {
      const forward = camera.forwardOf(corner)
      min = Math.min(min, forward)
      max = Math.max(max, forward)
    }
  }
  if (!placements.length) return matrix

  const s = camera.shrink
  const pad = Math.max(.001, (max - min) * .001)
  min -= pad
  max += pad
  if (s) max = Math.min(max, .99 / s)
  min = Math.min(min, max - .001)

  const p = ((1 - s * min) + (1 - s * max)) / (min - max)
  const q = 1 - s * min - p * min
  for (const i of [0, 1, 2]) matrix[4 * i + 2] = p * camera.near[i]
  matrix[14] = q + p * camera.forwardOf([0, 0, 0])
  return matrix
}

function drawingOrder(placements, camera) {
  const { eye, near } = camera

  function entry(placement) {
    const center = boxCenter(placement)
    const distance = eye ? Math.hypot(...center.map((value, i) => value - eye[i])) : -camera.forwardOf(center)
    const faces = placement.axes.map(axis => {
      const low = dot3(axis, placement.corners[0])
      const high = dot3(axis, placement.corners[7])
      const toward = dot3(axis, eye || near)
      return { axis, low, high, toward }
    })
    const flat = flatAxis(placement.shape)
    if (flat > 0) faces.unshift(...faces.splice(flat, 1))
    return { placement, distance, faces, after: [], pending: 0 }
  }

  // A layer's face decides which layer is nearer, even when their centers are far apart.
  function separate(a, b) {
    const epsilon = 1e-6
    let order = 0
    for (const { axis, low, high, toward } of a.faces) {
      let min = Infinity
      let max = -Infinity
      for (const corner of b.placement.corners) {
        const value = dot3(axis, corner)
        min = Math.min(min, value)
        max = Math.max(max, value)
      }
      if (Math.max(high, max) - Math.min(low, min) <= epsilon) return 0
      if (order || (!eye && Math.abs(toward) < 1e-12)) continue
      if (min >= high - epsilon) {
        order = -Math.sign(eye ? toward - high : toward)
      } else if (max <= low + epsilon) {
        order = Math.sign(eye ? toward - low : toward)
      }
    }
    return order || null
  }

  const entries = placements.map(entry)
  for (const [i, a] of entries.entries()) {
    for (const b of entries.slice(i + 1)) {
      let order = separate(a, b)
      if (order === null) {
        const reverse = separate(b, a)
        order = reverse === null ? b.distance - a.distance : -reverse
      }
      const [first, last] = order <= 0 ? [a, b] : [b, a]
      first.after.push(last)
      last.pending += 1
    }
  }

  const ordered = []
  while (entries.length) {
    let next = entries.findIndex(item => item.pending === 0)
    if (next < 0) {
      // Break a cycle at the farthest center.
      next = 0
      for (const [i, item] of entries.entries()) {
        if (item.distance > entries[next].distance) next = i
      }
    }
    const [item] = entries.splice(next, 1)
    ordered.push(item.placement)
    for (const later of item.after) later.pending -= 1
  }
  return ordered
}

function createRenderer(canvas) {
  const gl = canvas.getContext('webgl2', { antialias: true })
  if (!gl) return null
  const program = gl.createProgram()

  function addShader(type, source) {
    const shader = gl.createShader(type)
    gl.shaderSource(shader, source)
    gl.compileShader(shader)
    gl.attachShader(program, shader)
  }

  addShader(gl.VERTEX_SHADER, `#version 300 es
    in vec3 position;
    in vec3 normal;
    uniform mat4 camera;
    uniform mat4 model;
    uniform mat3 turn;
    out vec3 facing;
    void main() {
      gl_Position = camera * (model * vec4(position, 1.0));
      facing = turn * normal;
    }`)
  addShader(gl.FRAGMENT_SHADER, `#version 300 es
    precision highp float;
    in vec3 facing;
    uniform vec4 color;
    uniform vec3 light; // The direction toward the light. Zero leaves colors as they are.
    out vec4 pixel;

    // Light adds up in linear color, which is not how screens store it.
    vec3 toLinear(vec3 c) {
      return mix(c / 12.92, pow((c + .055) / 1.055, vec3(2.4)), step(.04045, c));
    }
    vec3 toScreen(vec3 c) {
      return mix(c * 12.92, 1.055 * pow(c, vec3(1. / 2.4)) - .055, step(.0031308, c));
    }

    void main() {
      vec3 shown = color.rgb;
      float size = length(facing);
      if (light != vec3(0.) && size > 0.) {
        float toward = dot(facing / size, light) * (gl_FrontFacing ? 1. : -1.);
        shown = toScreen(toLinear(shown) * (.3 + .7 * max(toward, 0.)));
      }
      pixel = vec4(shown * color.a, color.a);
    }`)
  gl.linkProgram(program)
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program))
  gl.useProgram(program)
  const [cameraUniform, model, turn, color, light] = ['camera', 'model', 'turn', 'color', 'light']
    .map(name => gl.getUniformLocation(program, name))

  const position = gl.getAttribLocation(program, 'position')
  const normal = gl.getAttribLocation(program, 'normal')
  const buffers = new WeakMap()
  gl.enable(gl.BLEND)
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
  gl.enable(gl.DEPTH_TEST)
  gl.depthFunc(gl.LEQUAL)
  gl.polygonOffset(1, 1)

  const background = [.063, .075, .09]
  const mint = toRgb('#87e9bf')

  function vertices() {
    const vao = gl.createVertexArray()
    gl.bindVertexArray(vao)
    const buffer = gl.createBuffer()
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
    gl.enableVertexAttribArray(position)
    gl.vertexAttribPointer(position, 3, gl.FLOAT, false, 0, 0)
    return { vao, buffer }
  }

  function elements(data) {
    const buffer = gl.createBuffer()
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, buffer)
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, data, gl.STATIC_DRAW)
    return buffer
  }

  function partBuffers(part) {
    if (!buffers.has(part)) {
      const { vao } = vertices()
      gl.bufferData(gl.ARRAY_BUFFER, part.positions, gl.STATIC_DRAW)
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
      gl.bufferData(gl.ARRAY_BUFFER, part.normals, gl.STATIC_DRAW)
      gl.enableVertexAttribArray(normal)
      gl.vertexAttribPointer(normal, 3, gl.FLOAT, false, 0, 0)
      const triangles = elements(part.indices)
      buffers.set(part, { vao, triangles, lines: new Map() })
    }
    return buffers.get(part)
  }

  // Each set of lines is sent to WebGL the first time it is drawn.
  function drawLines(part, edgesOf, tint) {
    const { lines } = partBuffers(part)
    if (!lines.has(edgesOf)) {
      const edges = edgesOf(part)
      lines.set(edgesOf, { buffer: elements(edges), count: edges.length })
    }
    const { buffer, count } = lines.get(edgesOf)
    gl.uniform4f(color, ...tint, 1)
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, buffer)
    gl.drawElements(gl.LINES, count, gl.UNSIGNED_INT, 0)
  }

  // Dark lines show on light colors and light lines on dark ones.
  function lineOver([red, green, blue]) {
    return .3 * red + .59 * green + .11 * blue > .25 ? background : [.75, .78, .8]
  }

  function edgeOn(placement, camera) {
    const i = flatAxis(placement.shape)
    if (i < 0) return false
    const axis = placement.axes[i]
    if (!camera.eye) return Math.abs(dot3(axis, camera.near)) < 1e-6
    const delta = camera.eye.map((value, j) => value - placement.position[j])
    return Math.abs(dot3(axis, delta)) < .001
  }

  // The light in Assets and on an open main Actor stays above the viewer's left shoulder, however the view turns.
  function lightFrom({ right, up, near }) {
    const direction = [0, 1, 2].map(axis => -.45 * right[axis] + .6 * up[axis] + .66 * near[axis])
    const length = Math.hypot(...direction)
    return direction.map(value => value / length)
  }

  // Normals lean the other way when a shape is stretched. Multiplying by the other two scales
  // does that without dividing, so a scale of zero is fine.
  function normalMatrix({ axes, scale: [x, y, z] }) {
    return [y * z, x * z, x * y].flatMap((stretch, axis) => axes[axis].map(value => value * stretch))
  }

  function drawParts(placement, camera, transparent, { wireframe, lit }) {
    const { shape, matrix } = placement
    gl.uniformMatrix4fv(model, false, matrix)
    gl.uniformMatrix3fv(turn, false, normalMatrix(placement))
    const side = edgeOn(placement, camera)
    for (const part of shape.parts) {
      const material = shape.materials[part.material]
      if (material.seeThrough !== transparent) continue
      const { vao, triangles } = partBuffers(part)
      gl.bindVertexArray(vao)
      if (material.doubleSided) gl.disable(gl.CULL_FACE)
      else gl.enable(gl.CULL_FACE)
      const fill = toRgb(material.color)
      gl.uniform4f(color, ...fill, material.opacity)
      if (lit && !material.unlit) gl.uniform3fv(light, lightFrom(camera))
      gl.enable(gl.POLYGON_OFFSET_FILL)
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, triangles)
      gl.drawElements(gl.TRIANGLES, part.indices.length, gl.UNSIGNED_INT, 0)
      gl.disable(gl.POLYGON_OFFSET_FILL)
      gl.uniform3f(light, 0, 0, 0)

      // A plane seen edge-on has no fill left to see, so a line in its own color keeps it visible.
      if (side) drawLines(part, hardEdges, fill)
      else if (wireframe) drawLines(part, triangleEdges, lineOver(fill))
    }
  }

  const box = vertices()
  elements(boxEdges)
  const identity = new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1])

  function drawBox(placement, tint) {
    gl.bindVertexArray(box.vao)
    gl.bindBuffer(gl.ARRAY_BUFFER, box.buffer)
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(placement.corners.flat()), gl.DYNAMIC_DRAW)
    gl.uniformMatrix4fv(model, false, identity)
    gl.uniform4f(color, ...tint, 1)
    gl.drawElements(gl.LINES, 24, gl.UNSIGNED_INT, 0)
  }

  function drawSelection(placement) {
    drawBox(placement, mint)

    // Offset the line in screen pixels so it stays thick even when seen edge-on.
    const radius = Math.max(1, Math.round(devicePixelRatio))
    let offset = 1
    while (offset <= radius) {
      for (const direction of [-1, 1]) {
        gl.viewport(direction * offset, 0, canvas.width, canvas.height)
        gl.drawElements(gl.LINES, 24, gl.UNSIGNED_INT, 0)
        gl.viewport(0, direction * offset, canvas.width, canvas.height)
        gl.drawElements(gl.LINES, 24, gl.UNSIGNED_INT, 0)
      }
      offset += 1
    }
    gl.viewport(0, 0, canvas.width, canvas.height)
  }

  // A canvas that isn't on the page has no size of its own, so its caller gives one.
  function fitCanvas(bounds = canvas.getBoundingClientRect()) {
    const width = bounds.width || 1
    const height = bounds.height || 1
    const pixelsAcross = Math.max(1, Math.round(width * devicePixelRatio))
    const pixelsDown = Math.max(1, Math.round(height * devicePixelRatio))
    if (canvas.width !== pixelsAcross) canvas.width = pixelsAcross
    if (canvas.height !== pixelsDown) canvas.height = pixelsDown

    gl.viewport(0, 0, canvas.width, canvas.height)
    gl.clearColor(...background, 1)
    gl.depthMask(true)
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT)
    return { width, height }
  }

  function draw(placements, view, outlined, options = {}) {
    const { width, height } = fitCanvas(options.bounds)
    const camera = createCamera(view, width, height)
    const matrix = depthMatrix(placements, camera)
    gl.uniformMatrix4fv(cameraUniform, false, matrix)

    const { grids = [], gridsOnTop = false } = options
    function showGrids() {
      if (!grids.length) return
      drawGrids ||= createGridDrawing(gl)
      drawGrids(grids, camera, matrix)
      gl.useProgram(program)
    }

    const transparent = []
    for (const placement of placements) {
      drawParts(placement, camera, false, options)
      if (!placement.shape.parts.length) drawBox(placement, [.5, .54, .6]) // Nothing else would show where it is.
      const { parts, materials } = placement.shape
      if (parts.some(part => materials[part.material].seeThrough)) transparent.push(placement)
    }

    gl.depthMask(false)
    if (!gridsOnTop) showGrids()
    if (outlined && placements.includes(outlined) && !transparent.includes(outlined)) drawSelection(outlined)
    for (const placement of drawingOrder(transparent, camera)) {
      drawParts(placement, camera, true, options)
      if (placement === outlined) drawSelection(placement)
    }
    if (gridsOnTop) {
      gl.disable(gl.DEPTH_TEST)
      showGrids()
      gl.enable(gl.DEPTH_TEST)
    }
    gl.depthMask(true)

    return { camera }
  }

  let drawGrids = null
  let flat = null
  const flatDrawing = () => flat ||= createFlatDrawing(gl)

  // Text and boxes over the whole canvas, in its own pixels from the top left. text.js says what a mark is.
  draw.page = marks => {
    const { width, height } = fitCanvas()
    gl.disable(gl.DEPTH_TEST)
    gl.disable(gl.CULL_FACE)
    flatDrawing().draw(marks, new Float32Array([
      2 / width, 0, 0, 0, 0, -2 / height, 0, 0, 0, 0, 1, 0, -1, 1, 0, 1
    ]), canvas.width / width)
    gl.enable(gl.DEPTH_TEST)
    gl.useProgram(program)
  }
  draw.textWidth = (text, size) => flatDrawing().widthOf(text, size)
  return draw
}

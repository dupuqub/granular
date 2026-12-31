// The bird in the corner of a scene shows which way the camera looks. Each color means one side,
// and the arrows on an Actor use the same colors. Change them only here.
const sideColors = {
  front: '#f51940',
  back: '#ff8500',
  up: '#18d464',
  down: '#286aff',
  left: '#ffffff', // The bird's own left, where x grows.
  right: '#ffed14'
}

// Legs and feet are lighter than the belly, so they stand out. This color doesn't mean a side.
const legColor = '#7fd0ff'

function birdVertices() {
  const vertices = []
  const colors = {}

  for (const side in sideColors) {
    colors[side] = toRgb(sideColors[side])
  }

  function subtract(a, b) {
    return a.map((value, index) => value - b[index])
  }

  function dot(a, b) {
    return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
  }

  function normal(a, b, c) {
    const first = subtract(b, a)
    const second = subtract(c, a)
    const cross = [
      first[1] * second[2] - first[2] * second[1],
      first[2] * second[0] - first[0] * second[2],
      first[0] * second[1] - first[1] * second[0]
    ]
    const length = Math.hypot(...cross) || 1
    return cross.map(value => value / length)
  }

  function vertex(point, face, color) {
    vertices.push(...point, ...face, ...color)
  }

  function triangle(a, b, c, inside, color) {
    let face = normal(a, b, c)

    // Keep the winding outward so back-face culling works on both sides.
    if (dot(face, subtract(a, inside)) < 0) {
      face = face.map(value => -value)
      vertex(a, face, color)
      vertex(c, face, color)
      vertex(b, face, color)
    } else {
      vertex(a, face, color)
      vertex(b, face, color)
      vertex(c, face, color)
    }
  }

  function panel(inner, outer, innerHub, outerHub, paint, walls = inner.length) {
    const inside = innerHub.map((value, index) => (value + outerHub[index]) / 2)

    for (let index = 0; index < inner.length; index++) {
      const next = (index + 1) % inner.length
      const color = Array.isArray(paint[0]) ? paint[index] : paint

      triangle(inner[index], inner[next], innerHub, inside, color)
      triangle(outer[index], outer[next], outerHub, inside, color)

      if (index >= walls) continue

      if (inner[index][0] !== outer[index][0]) {
        triangle(inner[index], outer[index], inner[next], inside, color)
      }

      if (inner[next][0] !== outer[next][0]) {
        triangle(inner[next], outer[index], outer[next], inside, color)
      }
    }
  }

  // Body outlines give z, y and either a half width or two x positions.
  function bodyPanel(outline, hub, paint, walls = outline.length, side = 1) {
    function innerPoint([z, y, width, outer]) {
      const x = outer === undefined ? -width : width
      return [x * side, y, z]
    }

    function outerPoint([z, y, width, outer]) {
      const x = outer === undefined ? width : outer
      return [x * side, y, z]
    }

    panel(
      outline.map(innerPoint),
      outline.map(outerPoint),
      innerPoint(hub),
      outerPoint(hub),
      paint,
      walls
    )
  }

  const nape = [.29, .43, .155]
  const neck = [.26, .34, .215]
  const shoulder = [.37, .14, .2945]
  const breast = [.50, .02, .2325]

  // The head and body share their open edges.
  bodyPanel([
    nape,
    [.47, .64, 0],
    [1.01, .26, 0],
    [.62, .25, .115],
    breast,
    shoulder,
    neck
  ], [.47, .365, .24], colors.front, 4)

  bodyPanel([
    nape,
    [-.38, .09, .20925],
    [-.38, -.055, .248],
    [-.38, -.20, .1705],
    [.40, -.19, .1705],
    breast,
    shoulder,
    neck
  ], [.04, .04, .36425], [
    colors.up,
    colors.up,
    colors.down,
    colors.down,
    colors.down,
    colors.down,
    colors.up,
    colors.up
  ], 5)

  bodyPanel([
    [-1.01, -.02, .35],
    [-.705, .02, .31],
    [-.40, .06, .248],
    [-.355, .055, .22475],
    [-.355, -.175, .22475],
    [-.42, -.18, .248],
    [-.715, -.10, .31]
  ], [-.61, -.045, .3], colors.back)

  // The legs reach the ground inside the feet, so the two never come apart.
  const leg = [
    [.036, -.15, .1581, .2263],
    [.084, -.15, .1581, .2263],
    [.084, -.64, .1581, .2263],
    [.036, -.64, .1581, .2263]
  ]

  // A crow's foot: three toes forward and one back. Each toe is a low ridge that ends in a claw of the same color.
  function crowFoot(side) {
    const ankle = [.1922, .06]
    const ground = -.644
    const color = toRgb(legColor)

    function toe(angle, length) {
      // forward runs along the toe, across is its width.
      function point(forward, across, height) {
        const x = ankle[0] + Math.sin(angle) * forward + Math.cos(angle) * across
        const z = ankle[1] + Math.cos(angle) * forward - Math.sin(angle) * across
        return [x * side, ground + height, z]
      }

      const heel = [point(-.03, -.032, 0), point(-.03, 0, .07), point(-.03, .032, 0)]
      const knuckle = [point(length, -.026, 0), point(length, 0, .045), point(length, .026, 0)]
      const tip = point(length + .09, 0, 0)
      const inside = point(length / 2, 0, .02)
      const insideClaw = point(length + .02, 0, .015)

      for (let index = 0; index < 3; index++) {
        const next = (index + 1) % 3
        triangle(heel[index], heel[next], knuckle[index], inside, color)
        triangle(heel[next], knuckle[next], knuckle[index], inside, color)
        triangle(knuckle[index], knuckle[next], tip, insideClaw, color)
      }
      triangle(...heel, inside, color)
    }

    toe(0, .23)
    toe(.48, .18)
    toe(-.48, .18)
    toe(Math.PI, .14)
  }

  for (const side of [1, -1]) {
    bodyPanel(leg, [.06, -.35, .155, .2294], toRgb(legColor), leg.length, side)
    crowFoot(side)
  }

  // The wings are wide open. Each is one solid: a shoulder, a blunt tip, and a root hidden in the body.
  function wing(side, color) {
    function point([x, y, z]) {
      return [x * side, y, z]
    }

    // Both outlines go shoulder, front of the tip, back of the tip, back of the root, front of the root.
    const top = [
      [.62, .30, .24],
      [.98, .14, -.06],
      [.92, .06, -.34],
      [.20, .08, -.24],
      [.20, .24, .30]
    ].map(point)

    const bottom = [
      [.64, .00, .18],
      [.98, .02, -.06],
      [.92, .00, -.34],
      [.20, -.08, -.24],
      [.20, -.08, .24]
    ].map(point)

    const inside = point([.58, .07, 0])

    for (const face of [top, bottom]) {
      for (let index = 1; index < face.length - 1; index++) {
        triangle(face[0], face[index], face[index + 1], inside, color)
      }
    }

    for (let index = 0; index < top.length; index++) {
      const next = (index + 1) % top.length
      triangle(top[index], top[next], bottom[index], inside, color)
      triangle(top[next], bottom[next], bottom[index], inside, color)
    }
  }

  wing(1, colors.left)
  wing(-1, colors.right)

  // Center the bird once so its bounding sphere fits at every angle.
  const minimum = [Infinity, Infinity, Infinity]
  const maximum = [-Infinity, -Infinity, -Infinity]

  for (let index = 0; index < vertices.length; index += 9) {
    for (let axis = 0; axis < 3; axis++) {
      const value = vertices[index + axis]
      minimum[axis] = Math.min(minimum[axis], value)
      maximum[axis] = Math.max(maximum[axis], value)
    }
  }

  const center = minimum.map((value, axis) => (value + maximum[axis]) / 2)
  let radius = 0

  for (let index = 0; index < vertices.length; index += 9) {
    const x = vertices[index] - center[0]
    const y = vertices[index + 1] - center[1]
    const z = vertices[index + 2] - center[2]
    radius = Math.max(radius, Math.hypot(x, y, z))
  }

  const scale = 1.2 / radius

  for (let index = 0; index < vertices.length; index += 9) {
    for (let axis = 0; axis < 3; axis++) {
      vertices[index + axis] = (vertices[index + axis] - center[axis]) * scale
    }
  }

  return new Float32Array(vertices)
}

function birdProgram(gl) {
  const program = gl.createProgram()

  function attachShader(type, source) {
    const shader = gl.createShader(type)
    gl.shaderSource(shader, source)
    gl.compileShader(shader)

    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
      throw new Error(gl.getShaderInfoLog(shader))
    }

    gl.attachShader(program, shader)
    gl.deleteShader(shader)
  }

  attachShader(gl.VERTEX_SHADER, `#version 300 es
    in vec3 position;
    in vec3 normal;
    in vec3 color;

    uniform vec3 right;
    uniform vec3 up;
    uniform vec3 near;

    out vec3 faceColor;
    out vec3 viewNormal;
    out vec3 worldNormal;
    out vec3 worldPosition;

    void main() {
      faceColor = color;
      worldNormal = normal;
      worldPosition = position;

      viewNormal = vec3(
        dot(right, normal),
        dot(up, normal),
        dot(near, normal)
      );

      gl_Position = vec4(
        dot(right, position) * .8,
        dot(up, position) * .8,
        -dot(near, position) * .4,
        1.
      );
    }
  `)

  attachShader(gl.FRAGMENT_SHADER, `#version 300 es
    precision highp float;

    in vec3 faceColor;
    in vec3 viewNormal;
    in vec3 worldNormal;
    in vec3 worldPosition;

    uniform vec3 hot;

    out vec4 fragment;

    vec3 strongestSide(vec3 position) {
      vec3 magnitude = abs(position);

      if (magnitude.x > magnitude.y && magnitude.x > magnitude.z) {
        return vec3(sign(position.x), 0., 0.);
      }

      if (magnitude.y > magnitude.z) {
        return vec3(0., sign(position.y), 0.);
      }

      return vec3(0., 0., sign(position.z));
    }

    void main() {
      vec3 lightDirection = normalize(vec3(-.5, .62, .6));
      float light = max(0., dot(viewNormal, lightDirection));
      float upward = worldNormal.y * .5 + .5;
      float brightness = .8 + .23 * light + .05 * upward;
      vec3 color = faceColor * brightness;

      if (dot(hot, strongestSide(worldPosition)) > .5) {
        color = mix(color, vec3(1.), .3);
      }

      fragment = vec4(min(color, 1.), 1.);
    }
  `)

  gl.linkProgram(program)

  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    throw new Error(gl.getProgramInfoLog(program))
  }

  return program
}

// Turns a direction such as [0, 1, 0] into its name in sideColors.
function sideName(side) {
  const axis = side.findIndex(value => value)
  return side[axis] > 0 ? ['left', 'up', 'front'][axis] : ['right', 'down', 'back'][axis]
}

function createBird({ turn, lookFrom }) {
  const root = document.createElement('canvas')
  root.className = 'bird'
  root.setAttribute('aria-label', 'Viewing direction')

  const gl = root.getContext('webgl2', {
    alpha: true,
    antialias: true,
    depth: true
  })

  if (!gl) {
    root.hidden = true
    return { root, draw() {} }
  }

  const program = birdProgram(gl)
  gl.useProgram(program)
  gl.enable(gl.DEPTH_TEST)
  gl.enable(gl.CULL_FACE)
  gl.cullFace(gl.BACK)

  const vertices = birdVertices()
  const buffer = gl.createBuffer()
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
  gl.bufferData(gl.ARRAY_BUFFER, vertices, gl.STATIC_DRAW)

  function attribute(name, offset) {
    const location = gl.getAttribLocation(program, name)
    gl.enableVertexAttribArray(location)
    gl.vertexAttribPointer(location, 3, gl.FLOAT, false, 36, offset)
  }

  attribute('position', 0)
  attribute('normal', 12)
  attribute('color', 24)

  const rightLocation = gl.getUniformLocation(program, 'right')
  const upLocation = gl.getUniformLocation(program, 'up')
  const nearLocation = gl.getUniformLocation(program, 'near')
  const hotLocation = gl.getUniformLocation(program, 'hot')

  const noSide = [0, 0, 0]
  let axes
  let hot = noSide
  let press

  function draw(viewAxes) {
    const width = root.clientWidth
    if (!width) return

    axes = viewAxes

    const size = Math.round(width * (window.devicePixelRatio || 1))

    if (root.width !== size || root.height !== size) {
      root.width = size
      root.height = size
    }

    gl.viewport(0, 0, size, size)
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT)
    gl.uniform3fv(rightLocation, axes.right)
    gl.uniform3fv(upLocation, axes.up)
    gl.uniform3fv(nearLocation, axes.near)
    gl.uniform3fv(hotLocation, hot)
    gl.drawArrays(gl.TRIANGLES, 0, vertices.length / 9)
  }

  function findSide(event) {
    const bounds = root.getBoundingClientRect()
    const radius = bounds.width / 2
    const x = (event.clientX - bounds.left - radius) / radius
    const y = (bounds.top + radius - event.clientY) / radius
    const distance = Math.hypot(x, y)

    // Captured pointers can travel past the rim of the ball.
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

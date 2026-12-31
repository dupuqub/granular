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

// Every scene has a bird, so its model is loaded once.
const birdModel = loadBird()

async function loadBird() {
  const response = await fetch('bird.glb', { cache: 'no-cache' })
  if (!response.ok) throw new Error('bird.glb could not be loaded.')
  return birdVertices(readGlb(await response.arrayBuffer(), 'bird.glb'))
}

// Each vertex is its position, normal and color, for every corner of every triangle.
function birdVertices({ parts, materials, box }) {
  // Center the bird, and size it so it fits at every angle.
  const center = box.min.map((value, axis) => (value + box.max[axis]) / 2)
  let radius = 0

  for (const { positions } of parts) {
    for (let index = 0; index < positions.length; index += 3) {
      const offset = center.map((value, axis) => positions[index + axis] - value)
      radius = Math.max(radius, Math.hypot(...offset))
    }
  }

  const scale = 1.2 / radius
  const vertices = []

  for (const { positions, normals, indices, material } of parts) {
    // Materials named after a side take that side's color. The legs don't mean a side and keep their own.
    const { name, color } = materials[material]
    const paint = toRgb(sideColors[name.toLowerCase()] || color)

    for (const index of indices) {
      const start = index * 3
      const position = center.map((value, axis) => (positions[start + axis] - value) * scale)
      vertices.push(...position, ...normals.subarray(start, start + 3), ...paint)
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

  const buffer = gl.createBuffer()
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer)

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
  let vertexCount = 0
  let axes
  let hot = noSide
  let press

  birdModel.then(vertices => {
    gl.bufferData(gl.ARRAY_BUFFER, vertices, gl.STATIC_DRAW)
    vertexCount = vertices.length / 9
    if (axes) draw(axes)
  }, error => {
    console.error(error)
    root.hidden = true
  })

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
    gl.drawArrays(gl.TRIANGLES, 0, vertexCount)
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

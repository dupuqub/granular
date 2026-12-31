// Rendering draws the planes it is given with WebGL 2. It knows nothing about contact.
function toRgb(hex) {
  return [1, 3, 5].map(index => parseInt(hex.slice(index, index + 2), 16) / 255)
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
    in vec2 corner;
    uniform mat4 camera;
    uniform vec3 center;
    uniform vec2 size;
    void main() { gl_Position = camera * vec4(center.xy + corner * size, center.z, 1.0); }`)
  addShader(gl.FRAGMENT_SHADER, `#version 300 es
    precision mediump float;
    uniform vec4 color;
    out vec4 pixel;
    void main() { pixel = vec4(color.rgb * color.a, color.a); }`)
  gl.linkProgram(program)
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program))
  gl.useProgram(program)
  const [cameraUniform, center, size, color] = ['camera', 'center', 'size', 'color']
    .map(name => gl.getUniformLocation(program, name))

  // One square, resized for every plane.
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-.5, -.5, .5, -.5, .5, .5, -.5, .5]), gl.STATIC_DRAW)
  const corner = gl.getAttribLocation(program, 'corner')
  gl.enableVertexAttribArray(corner)
  gl.vertexAttribPointer(corner, 2, gl.FLOAT, false, 0, 0)
  gl.enable(gl.BLEND)
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)

  const background = [.063, .075, .09]
  const mint = toRgb('#87e9bf')

  function drawingOrder(planes, eye) {
    if (!eye) return [...planes].sort((first, second) => first.z - second.z)

    function distance(plane) {
      return Math.abs(eye[2] - plane.z)
    }

    return [...planes].sort((first, second) => distance(second) - distance(first))
  }

  function drawSelection() {
    gl.uniform4f(color, ...mint, 1)
    gl.drawArrays(gl.LINE_LOOP, 0, 4)

    // Offset the line in screen pixels so it stays thick even when seen edge-on.
    const radius = Math.max(1, Math.round(devicePixelRatio))
    let offset = 1
    while (offset <= radius) {
      for (const direction of [-1, 1]) {
        gl.viewport(direction * offset, 0, canvas.width, canvas.height)
        gl.drawArrays(gl.LINE_LOOP, 0, 4)
        gl.viewport(0, direction * offset, canvas.width, canvas.height)
        gl.drawArrays(gl.LINE_LOOP, 0, 4)
      }
      offset += 1
    }
    gl.viewport(0, 0, canvas.width, canvas.height)
  }

  return function draw(planes, view, outlined) {
    const bounds = canvas.getBoundingClientRect()
    const width = bounds.width || 1
    const height = bounds.height || 1
    const pixelsAcross = Math.max(1, Math.round(width * devicePixelRatio))
    const pixelsDown = Math.max(1, Math.round(height * devicePixelRatio))
    if (canvas.width !== pixelsAcross) canvas.width = pixelsAcross
    if (canvas.height !== pixelsDown) canvas.height = pixelsDown

    gl.viewport(0, 0, canvas.width, canvas.height)
    gl.clearColor(...background, 1)
    gl.clear(gl.COLOR_BUFFER_BIT)
    const camera = createCamera(view, width, height)
    gl.uniformMatrix4fv(cameraUniform, false, camera.matrix)

    const ordered = drawingOrder(planes, camera.eye)
    for (const plane of ordered) {
      const fill = toRgb(plane.color)
      gl.uniform3f(center, plane.x, plane.y, plane.z)
      gl.uniform2f(size, plane.width, plane.height)
      gl.uniform4f(color, ...fill, .8)
      gl.drawArrays(gl.TRIANGLE_FAN, 0, 4)

      // A dark edge separates neighboring planes. A plane seen edge-on
      // needs its own color because there may be no fill left to see.
      const edgeOn = camera.eye && Math.abs(camera.eye[2] - plane.z) < .001
      const edge = edgeOn ? fill : background
      gl.uniform4f(color, ...edge, 1)
      gl.drawArrays(gl.LINE_LOOP, 0, 4)
      if (plane === outlined) drawSelection()
    }

    return { camera, ordered }
  }
}

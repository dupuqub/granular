// Rendering draws the planes it is given with WebGL 2. It knows nothing about contact.
function toRgb(hex) {
  return [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255)
}

// view.depth goes from 0, flat, to 1, perspective.
// Flat means the camera doesn't turn and distance doesn't change size.
function cameraMatrix(view, aspect) {
  const yaw = view.yaw * view.depth
  const pitch = view.pitch * view.depth
  const shrink = .08 * view.depth // How much size changes per unit of distance.
  const zoom = Math.min(2 / 5.8, 2 * aspect / 9) * (1 - .12 * view.depth)
  const [sy, cy, sp, cp] = [Math.sin(yaw), Math.cos(yaw), Math.sin(pitch), Math.cos(pitch)]
  // Each line turns a world position into one direction of the camera.
  const right = [cy, 0, sy]
  const up = [sp * sy, cp, -sp * cy]
  const near = [-cp * sy, sp, cp * cy]
  const turnAroundZ = 1.5
  const column = i => [right[i] * zoom / aspect, up[i] * zoom, 0, -near[i] * shrink]
  const last = column(2).map(value => -value * turnAroundZ)
  last[3] += 1
  return new Float32Array([...column(0), ...column(1), ...column(2), ...last])
}

// Where a world position lands on the canvas, from 0 to 1. Labels use it.
function projectToCanvas(m, x, y, z) {
  const row = i => m[i] * x + m[4 + i] * y + m[8 + i] * z + m[12 + i]
  return { left: (row(0) / row(3) + 1) / 2, top: (1 - row(1) / row(3)) / 2, visible: row(3) > 0 }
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
    uniform vec3 centre;
    uniform vec2 size;
    void main() { gl_Position = camera * vec4(centre.xy + corner * size, centre.z, 1.0); }`)
  addShader(gl.FRAGMENT_SHADER, `#version 300 es
    precision mediump float;
    uniform vec4 colour;
    out vec4 pixel;
    void main() { pixel = vec4(colour.rgb * colour.a, colour.a); }`)
  gl.linkProgram(program)
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program))
  gl.useProgram(program)
  const [camera, centre, size, colour] = ['camera', 'centre', 'size', 'colour']
    .map(name => gl.getUniformLocation(program, name))

  // One square, resized for every plane.
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-.5, -.5, .5, -.5, .5, .5, -.5, .5]), gl.STATIC_DRAW)
  const corner = gl.getAttribLocation(program, 'corner')
  gl.enableVertexAttribArray(corner)
  gl.vertexAttribPointer(corner, 2, gl.FLOAT, false, 0, 0)
  gl.enable(gl.BLEND)
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)

  // Returns the camera it used, so labels can follow the same view.
  return function draw(planes, view, outlined) {
    canvas.width = Math.max(1, Math.round(canvas.clientWidth * devicePixelRatio))
    canvas.height = Math.max(1, Math.round(canvas.clientHeight * devicePixelRatio))
    gl.viewport(0, 0, canvas.width, canvas.height)
    gl.clearColor(.063, .075, .09, 1)
    gl.clear(gl.COLOR_BUFFER_BIT)
    const matrix = cameraMatrix(view, canvas.width / canvas.height)
    gl.uniformMatrix4fv(camera, false, matrix)

    // Lowest z first, so nearer planes cover farther ones.
    const farthestFirst = [...planes].sort((a, b) => a.z - b.z)
    for (const plane of farthestFirst) {
      gl.uniform3f(centre, plane.x, plane.y, plane.z)
      gl.uniform2f(size, plane.width, plane.height)
      gl.uniform4f(colour, ...toRgb(plane.color), .8)
      gl.drawArrays(gl.TRIANGLE_FAN, 0, 4)
      // A dark edge keeps planes of the same color apart. The selected one gets a thick white edge.
      gl.uniform4f(colour, .063, .075, .09, 1)
      gl.drawArrays(gl.LINE_LOOP, 0, 4)
      if (plane !== outlined) continue
      gl.uniform4f(colour, 1, 1, 1, 1)
      // WebGL lines are one pixel wide, so a thick outline is several of them.
      for (let inset = 0; inset < .06; inset += .01) {
        gl.uniform2f(size, plane.width - inset, plane.height - inset)
        gl.drawArrays(gl.LINE_LOOP, 0, 4)
      }
    }
    return matrix
  }
}

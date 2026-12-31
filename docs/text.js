// Flat text and boxes, drawn with WebGL. Marks are placed in pixels, and a matrix says where those pixels are.
// Letters are drawn once into a picture, at the size they are needed, and copied from there.
function createFlatDrawing(gl) {
  const program = gl.createProgram()

  function addShader(type, source) {
    const shader = gl.createShader(type)
    gl.shaderSource(shader, source)
    gl.compileShader(shader)
    gl.attachShader(program, shader)
  }

  addShader(gl.VERTEX_SHADER, `#version 300 es
    in vec2 position;
    in vec2 source;
    in vec3 color;
    uniform mat4 place;
    out vec2 from;
    out vec3 ink;
    void main() {
      gl_Position = place * vec4(position, 0.0, 1.0);
      from = source;
      ink = color;
    }`)
  addShader(gl.FRAGMENT_SHADER, `#version 300 es
    precision highp float;
    uniform sampler2D letters;
    in vec2 from;
    in vec3 ink;
    out vec4 pixel;
    void main() {
      float cover = texture(letters, from).a;
      pixel = vec4(ink * cover, cover);
    }`)
  gl.linkProgram(program)
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program))
  const place = gl.getUniformLocation(program, 'place')

  const vao = gl.createVertexArray()
  const buffer = gl.createBuffer()
  gl.bindVertexArray(vao)
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
  for (const [name, size, offset] of [['position', 2, 0], ['source', 2, 8], ['color', 3, 16]]) {
    const location = gl.getAttribLocation(program, name)
    gl.enableVertexAttribArray(location)
    gl.vertexAttribPointer(location, size, gl.FLOAT, false, 28, offset)
  }

  const texture = gl.createTexture()
  gl.bindTexture(gl.TEXTURE_2D, texture)
  for (const side of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, side, gl.CLAMP_TO_EDGE)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)

  const picture = document.createElement('canvas')
  const context = picture.getContext('2d', { willReadFrequently: true })
  const segmenter = new Intl.Segmenter()
  const split = text => Array.from(segmenter.segment(text), piece => piece.segment)
  let letters = new Map()
  let fontReady = false

  function useFont(pixels) {
    context.font = `${pixels}px "JetBrains Mono", Consolas, monospace`
    context.textBaseline = 'middle'
    context.fillStyle = '#fff'
  }

  // Keeps only the letters asked for now, so old sizes don't pile up.
  function drawLetters(wanted) {
    letters = new Map()
    const width = 1024
    let x = 4 // The first corner is solid, for boxes.
    let y = 0
    let tallest = 4
    for (const [key, { letter, pixels }] of wanted) {
      useFont(pixels)
      const advance = context.measureText(letter).width
      const w = Math.min(width, Math.ceil(advance) + 4)
      const h = Math.ceil(pixels * 1.6)
      if (x + w > width) {
        x = 0
        y += tallest
        tallest = 0
      }
      letters.set(key, { letter, pixels, advance, x, y, w, h })
      x += w
      tallest = Math.max(tallest, h)
    }
    picture.width = width
    picture.height = y + tallest
    context.fillStyle = '#fff'
    context.fillRect(0, 0, 4, 4)
    for (const { letter, pixels, x, y, h } of letters.values()) {
      useFont(pixels)
      context.fillText(letter, x + 2, y + Math.round(h / 2))
    }
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, picture)
  }

  // A mark is text, with x at its left and y at its middle, or a box, with x and y at its top left corner.
  // Scale is how many screen pixels one pixel takes.
  function draw(marks, matrix, scale) {
    gl.useProgram(program)
    gl.bindVertexArray(vao)
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
    gl.bindTexture(gl.TEXTURE_2D, texture)

    const wanted = new Map()
    const rows = marks.filter(mark => mark.text !== undefined).map(mark => {
      const pixels = mark.size * scale
      const keys = split(mark.text).map(letter => {
        const key = pixels + letter
        wanted.set(key, { letter, pixels })
        return key
      })
      return { mark, pixels, keys }
    })
    // The font may arrive after the first picture. Letters drawn before that need drawing again.
    const ready = document.fonts.check('13px "JetBrains Mono"')
    if (!letters.size || ready !== fontReady || [...wanted.keys()].some(key => !letters.has(key))) drawLetters(wanted)
    fontReady = ready

    const data = []
    function add(x, y, w, h, color, from) {
      const [u, v, right, bottom] = from
      const corner = (i, j) => [
        (x + i * w) / scale, (y + j * h) / scale,
        (i ? right : u) / picture.width, (j ? bottom : v) / picture.height, ...color
      ]
      data.push(...corner(0, 0), ...corner(1, 0), ...corner(0, 1), ...corner(0, 1), ...corner(1, 0), ...corner(1, 1))
    }
    for (const { x, y, width, height, color, text } of marks) {
      if (text !== undefined) continue
      const [left, top, right, bottom] = [x, y, x + width, y + height].map(value => Math.round(value * scale))
      add(left, top, right - left, bottom - top, toRgb(color), [2, 2, 2, 2])
    }
    for (const { mark, keys } of rows) {
      const color = toRgb(mark.color)
      let x = mark.x * scale
      for (const key of keys) {
        const from = letters.get(key)
        // Whole screen pixels keep the letters sharp.
        add(Math.round(x) - 2, Math.round(mark.y * scale) - Math.round(from.h / 2), from.w, from.h, color,
          [from.x, from.y, from.x + from.w, from.y + from.h])
        x += from.advance
      }
    }
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data), gl.DYNAMIC_DRAW)
    gl.uniformMatrix4fv(place, false, matrix)
    gl.drawArrays(gl.TRIANGLES, 0, data.length / 7)
  }

  function widthOf(text, size) {
    useFont(size)
    return split(text).reduce((sum, letter) => sum + context.measureText(letter).width, 0)
  }

  return { draw, widthOf }
}

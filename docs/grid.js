// Draws endless flat grids. Each one is a single triangle over the whole picture, and the shader finds
// where every pixel meets the grid's plane. It knows nothing about settings or what is in the scene.
function createGridDrawing(gl) {
  const program = gl.createProgram()
  for (const [type, source] of [[gl.VERTEX_SHADER, `#version 300 es
    out vec2 spot;
    void main() {
      spot = vec2(gl_VertexID == 1 ? 3. : -1., gl_VertexID == 2 ? 3. : -1.);
      gl_Position = vec4(spot, 0., 1.);
    }`], [gl.FRAGMENT_SHADER, `#version 300 es
    precision highp float;
    in vec2 spot;
    uniform vec3 look, right, up, near;
    uniform vec2 reach;     // World units from the middle to each side of the picture.
    uniform float shrink;
    uniform vec4 depthRow;  // What turns a world point into its depth.
    uniform int axis;       // The one this grid doesn't spread along: 0 side, 1 floor, 2 front.
    uniform float at, cell, strength, pixels;
    uniform vec3 plus[3], minus[3];
    out vec4 pixel;

    float lines(vec2 place, vec2 slope, float size, float from, float to) {
      vec2 p = place / size, s = max(slope / size, vec2(1e-9));
      vec2 away = abs(fract(p - .5) - .5) / s;
      vec2 line = clamp(pixels * .5 + .5 - away, 0., 1.);
      float room = 1. / max(s.x, s.y); // Canvas pixels in one cell, on its tightest side.
      return max(line.x, line.y) * smoothstep(from * pixels, to * pixels, room);
    }

    void main() {
      vec3 aside = right * spot.x * reach.x + up * spot.y * reach.y;
      vec3 from = look + aside;
      vec3 way = near - shrink * aside;
      float t = (at - from[axis]) / way[axis];
      vec3 world = from + way * t;
      vec2 place = axis == 0 ? world.zy : axis == 1 ? world.xz : world.xy;
      vec2 slope = fwidth(place);
      float w = 1. - shrink * t;
      float depth = (dot(depthRow.xyz, world) + depthRow.w) / w;
      float lean = fwidth(depth);
      if (abs(way[axis]) < 1e-5 || w < .01) discard;

      // Every tenth line is stronger. It fades to an ordinary one as the lines between it get too close to see.
      vec2 tight = cell / max(slope, vec2(1e-9));
      float between = smoothstep(4. * pixels, 12. * pixels, min(tight.x, tight.y));
      float thin = lines(place, slope, cell, 4., 12.) * .2;
      float thick = lines(place, slope, cell * 10., 4., 12.) * mix(.2, .42, between);
      thick = max(thick, lines(place, slope, cell * 100., 4., 12.) * .42);
      vec3 color = vec3(.72, .78, .86);
      float alpha = max(thin, thick);

      // The world's own axes, each half in the color of the bird's side that it points to.
      if (abs(at) < 1e-6) {
        int a = axis == 0 ? 2 : 0, b = axis == 1 ? 2 : 1;
        vec2 on = clamp(pixels * .75 + .5 - abs(place.yx) / max(slope.yx, vec2(1e-9)), 0., 1.) * .85;
        if (on.x > alpha) { alpha = on.x; color = place.x > 0. ? plus[a] : minus[a]; }
        if (on.y > alpha) { alpha = on.y; color = place.y > 0. ? plus[b] : minus[b]; }
      }
      alpha *= strength * smoothstep(.0, .12, abs(normalize(way)[axis]));
      if (alpha < .004) discard;
      // A little farther than it is, so whatever lies exactly on the grid covers it.
      gl_FragDepth = clamp(depth * .5 + .5 + 2e-5 + min(lean * 2., .01), 0., 1.);
      pixel = vec4(color * alpha, alpha);
    }`]]) {
    const shader = gl.createShader(type)
    gl.shaderSource(shader, source)
    gl.compileShader(shader)
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader))
    gl.attachShader(program, shader)
  }
  gl.linkProgram(program)
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program))
  const names = ['look', 'right', 'up', 'near', 'reach', 'shrink', 'depthRow', 'pixels', 'plus', 'minus', 'axis', 'at', 'cell', 'strength']
  const uniforms = Object.fromEntries(names.map(name => [name, gl.getUniformLocation(program, name)]))
  const vao = gl.createVertexArray()
  const colorsOf = names => names.flatMap(name => toRgb(sideColors[name]))

  // Each grid is { axis, at, cell, strength }: what it doesn't spread along, where on it, and its cell size.
  return function drawGrids(grids, camera, matrix) {
    gl.useProgram(program)
    gl.bindVertexArray(vao)
    gl.disable(gl.CULL_FACE)
    for (const name of ['look', 'right', 'up', 'near']) gl.uniform3fv(uniforms[name], camera[name])
    gl.uniform2f(uniforms.reach, camera.width / 2 / camera.scale, camera.height / 2 / camera.scale)
    gl.uniform1f(uniforms.shrink, camera.shrink)
    gl.uniform4f(uniforms.depthRow, matrix[2], matrix[6], matrix[10], matrix[14])
    gl.uniform1f(uniforms.pixels, devicePixelRatio)
    gl.uniform3fv(uniforms.plus, colorsOf(['left', 'up', 'front']))
    gl.uniform3fv(uniforms.minus, colorsOf(['right', 'down', 'back']))
    for (const { axis, at, cell, strength } of grids) {
      // Lines less than 4 pixels apart would fill the picture, so only every tenth, hundredth and so on is drawn.
      const skipped = Math.max(0, Math.ceil(Math.log10(4 / (cell * camera.scale))))
      gl.uniform1f(uniforms.cell, cell * 10 ** skipped)
      gl.uniform1i(uniforms.axis, axis)
      gl.uniform1f(uniforms.at, at)
      gl.uniform1f(uniforms.strength, strength)
      gl.drawArrays(gl.TRIANGLES, 0, 3)
    }
  }
}

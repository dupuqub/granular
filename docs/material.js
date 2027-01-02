// Draws plain materials with WebGL 2. It knows their colors, surface properties, pictures and the camera.
const materialVertex = `#version 300 es
  in vec3 position;
  in vec3 normal;
  in vec4 tangent;
  in vec4 vertexColor;
  in vec2 uv0;
  in vec2 uv1;

  uniform mat4 camera;
  uniform mat4 model;
  uniform mat3 turn;

  out vec3 world;
  out vec3 facing;
  out vec4 along;
  out vec4 tint;
  out vec2 firstUV;
  out vec2 secondUV;

  void main() {
    vec4 point = model * vec4(position, 1.0);
    gl_Position = camera * point;
    world = point.xyz;
    facing = turn * normal;
    along = vec4(mat3(model) * tangent.xyz, tangent.w);
    tint = vertexColor;
    firstUV = uv0;
    secondUV = uv1;
  }`

const materialFragment = `#version 300 es
  precision highp float;
  precision highp int;
  precision highp sampler2D;

  in vec3 world;
  in vec3 facing;
  in vec4 along;
  in vec4 tint;
  in vec2 firstUV;
  in vec2 secondUV;

  uniform vec4 color;
  uniform vec3 baseFactor;
  uniform vec3 emission;
  uniform float metallic;
  uniform float roughness;
  uniform float normalScale;
  uniform float occlusionStrength;
  uniform float cutoff;
  uniform bool blend;
  uniform bool plain;
  uniform bool lit;
  uniform bool hasTangent;

  uniform vec3 light;
  uniform vec4 viewer;
  uniform mat3 studio;

  uniform sampler2D baseMap;
  uniform sampler2D surfaceMap;
  uniform sampler2D normalMap;
  uniform sampler2D occlusionMap;
  uniform sampler2D emissionMap;
  uniform mat3 uvMatrix[5];
  uniform int maps;
  uniform int secondSet;

  out vec4 pixel;

  vec3 toLinear(vec3 c) {
    return mix(c / 12.92, pow((c + .055) / 1.055, vec3(2.4)), step(.04045, c));
  }

  vec3 toScreen(vec3 c) {
    return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - .055, step(.0031308, c));
  }

  vec3 unitOr(vec3 v, vec3 fallback) {
    float size = dot(v, v);
    return size > 1e-30 ? v * inversesqrt(size) : fallback;
  }

  bool hasMap(int i) {
    return (maps & (1 << i)) != 0;
  }

  vec2 coordinates(int i) {
    vec2 uv = (secondSet & (1 << i)) != 0 ? secondUV : firstUV;
    return (uvMatrix[i] * vec3(uv, 1.0)).xy;
  }

  vec3 mappedNormal(vec3 n) {
    vec2 uv = coordinates(2);
    vec3 detail = texture(normalMap, uv).xyz * 2.0 - 1.0;
    detail.xy *= normalScale;
    vec3 t = along.xyz;
    float handed = sign(along.w);

    if (!hasTangent) {
      vec3 dx = dFdx(world);
      vec3 dy = dFdy(world);
      vec2 sx = dFdx(uv);
      vec2 sy = dFdy(uv);
      float orientation = sign(sx.x * sy.y - sx.y * sy.x);
      t = (dx * sy.y - dy * sx.y) * orientation;
      vec3 b = (dy * sx.x - dx * sy.x) * orientation;
      handed = -sign(dot(cross(n, t), b)); // Up in a normal map is up in its picture, where uv grows down.
    }

    t = unitOr(t - n * dot(n, t), vec3(0.0));
    if (handed == 0.0 || dot(t, t) == 0.0) return n;
    vec3 b = cross(n, t) * handed;
    return unitOr(t * detail.x + b * detail.y + n * detail.z, n);
  }

  vec3 fresnel(vec3 f0, float cosine) {
    float x = 1.0 - cosine;
    return f0 + (1.0 - f0) * (x * x * x * x * x);
  }

  // The light's radiance is in units where a white Lambert surface returns one at normal incidence.
  vec3 reflectedLight(vec3 n, vec3 v, vec3 l, vec3 radiance, vec3 diffuse, vec3 f0, float rough, vec3 regain) {
    float nl = max(dot(n, l), 0.0);
    float nv = max(dot(n, v), .0001);
    vec3 h = unitOr(v + l, n);
    float nh = clamp(dot(n, h), 0.0, 1.0);
    float vh = clamp(dot(v, h), 0.0, 1.0);
    float a = max(rough * rough, .0025);
    float a2 = a * a;

    // GGX and height-correlated Smith visibility.
    float d = (1.0 - nh * nh) + nh * nh * a2;
    float distribution = a2 / (d * d);
    float gv = nl * sqrt(nv * nv * (1.0 - a2) + a2);
    float gl = nv * sqrt(nl * nl * (1.0 - a2) + a2);
    float visibility = .5 / max(gv + gl, 1e-7);
    vec3 f = fresnel(f0, vh);
    return radiance * nl * (diffuse * (1.0 - f) + distribution * visibility * f * regain);
  }

  // The floor, ceiling and two broad light panels soften as the reflection spreads.
  vec3 surroundings(vec3 direction, float rough) {
    vec3 r = direction * studio;
    float blur = rough * rough;
    float sky = smoothstep(-.25 - blur, .45 + blur, r.y);
    vec3 room = mix(vec3(.075, .068, .065), vec3(.36, .40, .46), sky);
    float left = dot(r, normalize(vec3(-.82, .48, .28)));
    float right = dot(r, normalize(vec3(.91, .18, -.38)));
    float wide = smoothstep(.73 - .6 * blur, .96, left);
    float narrow = smoothstep(.88 - .7 * blur, .99, right);
    room += vec3(1.1, 1.04, .95) * wide + vec3(.6, .7, .85) * narrow;
    return mix(room, vec3(.3), blur);
  }

  // Karis's approximation to the split-sum integral.
  vec2 environmentBRDF(float nv, float rough) {
    vec4 r = rough * vec4(-1.0, -.0275, -.572, .022) + vec4(1.0, .0425, 1.04, -.04);
    float a = min(r.x * r.x, exp2(-9.28 * nv)) * r.x + r.y;
    return vec2(-1.04, 1.04) * a + r.zw;
  }

  vec3 shade(vec3 base, vec3 n, float metal, float rough, float ao) {
    vec3 v = unitOr(viewer.xyz - world * viewer.w, studio[2]);
    float nv = clamp(dot(n, v), 0.0, 1.0);
    vec3 f0 = mix(vec3(.04), base, metal);
    vec3 diffuse = base * (1.0 - metal);
    vec2 split = environmentBRDF(nv, rough);
    // A rough surface also reflects light that bounced in it more than once. Without this, rough metal is too dark.
    vec3 regain = 1.0 + f0 * (1.0 / max(split.x + split.y, .1) - 1.0);
    vec3 direct = reflectedLight(n, v, light, vec3(.7), diffuse, f0, rough, regain);
    vec3 specular = max(f0 * split.x + split.y, vec3(0.0)) * regain;
    vec3 reflected = surroundings(reflect(-v, n), rough);
    vec3 indirect = .3 * diffuse * (1.0 - f0) + reflected * specular;
    return direct + ao * indirect;
  }

  void main() {
    vec3 shown = color.rgb;
    float alpha = color.a;

    // Lines and plain unlit colors keep their original screen values.
    if (!plain) {
      vec4 texel = vec4(1.0);
      if (hasMap(0)) texel = texture(baseMap, coordinates(0));
      vec3 base = baseFactor.x < 0.0 ? toLinear(color.rgb) : baseFactor;
      base *= texel.rgb * tint.rgb;
      if (blend || cutoff >= 0.0) alpha *= texel.a * tint.a;

      vec3 glow = emission;
      if (hasMap(4)) glow *= texture(emissionMap, coordinates(4)).rgb;

      vec3 result = base;
      if (lit) {
        float metal = metallic;
        float rough = roughness;
        if (hasMap(1)) {
          vec4 surface = texture(surfaceMap, coordinates(1));
          metal *= surface.b;
          rough *= surface.g;
        }

        float ao = 1.0;
        if (hasMap(3)) {
          float cover = texture(occlusionMap, coordinates(3)).r;
          ao = mix(1.0, cover, occlusionStrength);
        }

        vec3 n = unitOr(facing, vec3(0.0));
        if (hasMap(2)) n = mappedNormal(n);
        if (!gl_FrontFacing) n = -n;
        if (dot(facing, facing) > 0.0) result = shade(base, n, metal, rough, ao);
      }
      shown = toScreen(clamp(result + glow, 0.0, 1.0));
    }

    // All texture lookups and derivatives happen before any fragment leaves.
    if (alpha < cutoff) discard;
    if (cutoff >= 0.0) alpha = 1.0;
    pixel = vec4(shown * alpha, alpha);
  }`

const materialTextureStores = new WeakMap()

function materialTextureStore(gl) {
  if (materialTextureStores.has(gl)) return materialTextureStores.get(gl)
  const pictures = new WeakMap()
  const limit = gl.getParameter(gl.MAX_TEXTURE_SIZE)
  const filter = gl.getExtension('EXT_texture_filter_anisotropic')
  const anisotropy = filter ? Math.min(8, gl.getParameter(filter.MAX_TEXTURE_MAX_ANISOTROPY_EXT)) : 1

  function fit(picture) {
    const ratio = limit / Math.max(picture.width, picture.height)
    if (ratio >= 1) return picture
    // Canvas resizing costs a temporary copy and loses some color precision near transparent edges.
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.floor(picture.width * ratio))
    canvas.height = Math.max(1, Math.floor(picture.height * ratio))
    const context = canvas.getContext('2d')
    context.imageSmoothingQuality = 'high'
    context.drawImage(picture, 0, 0, canvas.width, canvas.height)
    return canvas
  }

  function upload(picture, srgb, sampler) {
    const { wrapS = gl.REPEAT, wrapT = gl.REPEAT, magFilter = gl.LINEAR,
      minFilter = gl.LINEAR_MIPMAP_LINEAR } = sampler
    const texture = gl.createTexture()
    gl.bindTexture(gl.TEXTURE_2D, texture)
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false)
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false)
    gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE)
    try {
      if (picture) {
        const format = srgb ? gl.SRGB8_ALPHA8 : gl.RGBA8
        gl.texImage2D(gl.TEXTURE_2D, 0, format, gl.RGBA, gl.UNSIGNED_BYTE, fit(picture))
      } else {
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE,
          new Uint8Array([255, 255, 255, 255]))
      }
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrapS)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrapT)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, magFilter)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, minFilter)
      if (minFilter !== gl.NEAREST && minFilter !== gl.LINEAR) gl.generateMipmap(gl.TEXTURE_2D)
      if (filter && magFilter === gl.LINEAR &&
          [gl.LINEAR, gl.LINEAR_MIPMAP_NEAREST, gl.LINEAR_MIPMAP_LINEAR].includes(minFilter)) {
        gl.texParameterf(gl.TEXTURE_2D, filter.TEXTURE_MAX_ANISOTROPY_EXT, anisotropy)
      }
      return texture
    } catch (error) {
      gl.deleteTexture(texture)
      throw error
    } finally {
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false)
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false)
      gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.BROWSER_DEFAULT_WEBGL)
    }
  }

  gl.activeTexture(gl.TEXTURE0)
  const white = upload(null, false, { minFilter: gl.LINEAR })

  function texture(image, srgb, sampler = {}) {
    const picture = image.picture
    if (!pictures.has(picture)) pictures.set(picture, new Map())
    const variants = pictures.get(picture)
    const key = `${srgb}:${sampler.wrapS ?? gl.REPEAT}:${sampler.wrapT ?? gl.REPEAT}:` +
      `${sampler.magFilter ?? gl.LINEAR}:${sampler.minFilter ?? gl.LINEAR_MIPMAP_LINEAR}`
    if (!variants.has(key)) variants.set(key, upload(picture, srgb, sampler))
    return variants.get(key)
  }

  const store = { white, texture }
  materialTextureStores.set(gl, store)
  return store
}

function createMaterialDrawing(gl) {
  const program = gl.createProgram()
  for (const [type, source] of [[gl.VERTEX_SHADER, materialVertex], [gl.FRAGMENT_SHADER, materialFragment]]) {
    const shader = gl.createShader(type)
    gl.shaderSource(shader, source)
    gl.compileShader(shader)
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader))
    gl.attachShader(program, shader)
    gl.deleteShader(shader)
  }
  gl.linkProgram(program)
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program))
  gl.useProgram(program)

  const names = [
    'camera', 'model', 'turn', 'color', 'baseFactor', 'emission', 'metallic', 'roughness',
    'normalScale', 'occlusionStrength', 'cutoff', 'blend', 'plain', 'lit', 'hasTangent',
    'light', 'viewer', 'studio', 'maps', 'secondSet'
  ]
  const uniforms = Object.fromEntries(names.map(name => [name, gl.getUniformLocation(program, name)]))
  const fields = [
    'baseColorTexture', 'metallicRoughnessTexture', 'normalTexture', 'occlusionTexture', 'emissiveTexture'
  ]
  const samplers = ['baseMap', 'surfaceMap', 'normalMap', 'occlusionMap', 'emissionMap']
  const matrices = samplers.map((name, i) => {
    gl.uniform1i(gl.getUniformLocation(program, name), i)
    return gl.getUniformLocation(program, `uvMatrix[${i}]`)
  })
  const store = materialTextureStore(gl)
  const transforms = new WeakMap()
  const bound = new Array(fields.length)
  const black = [0, 0, 0]
  let textured = false

  function matrix(map) {
    if (!transforms.has(map)) {
      const { offset = [0, 0], scale = [1, 1], rotation = 0 } = map
      const c = Math.cos(rotation)
      const s = Math.sin(rotation)
      transforms.set(map, new Float32Array([
        c * scale[0], s * scale[0], 0,
        -s * scale[1], c * scale[1], 0,
        offset[0], offset[1], 1
      ]))
    }
    return transforms.get(map)
  }

  function clearMaps() {
    if (!textured) return
    for (let i = 0; i < fields.length; i++) {
      if (bound[i] === store.white) continue
      gl.activeTexture(gl.TEXTURE0 + i)
      gl.bindTexture(gl.TEXTURE_2D, store.white)
      bound[i] = store.white
    }
    gl.activeTexture(gl.TEXTURE0)
    gl.uniform1i(uniforms.maps, 0)
    textured = false
  }

  // Other programs can change any of the texture bindings.
  function resume() {
    gl.useProgram(program)
    bound.fill(null)
    textured = true
    clearMaps()
  }

  function begin(camera, matrix, light) {
    resume()
    gl.uniformMatrix4fv(uniforms.camera, false, matrix)
    gl.uniform3fv(uniforms.light, light)
    gl.uniform4f(uniforms.viewer, ...(camera.eye || camera.near), camera.eye ? 1 : 0)
    gl.uniformMatrix3fv(uniforms.studio, false, [
      ...camera.right, ...camera.up, ...camera.near
    ])
  }

  function bindMaps(material, images, lit, glowing) {
    let maps = 0
    let second = 0
    for (let i = 0; i < fields.length; i++) {
      const used = i === 0 || (i === 4 ? glowing : lit)
      const map = used && material[fields[i]]
      if (!map && bound[i] === store.white) continue
      gl.activeTexture(gl.TEXTURE0 + i)
      let texture = store.white
      if (map) {
        texture = store.texture(images[map.image], i === 0 || i === 4, map.sampler)
        gl.uniformMatrix3fv(matrices[i], false, matrix(map))
        maps |= 1 << i
        if (map.texCoord === 1) second |= 1 << i
      }
      if (bound[i] !== texture) {
        gl.bindTexture(gl.TEXTURE_2D, texture)
        bound[i] = texture
      }
    }
    gl.activeTexture(gl.TEXTURE0)
    gl.uniform1i(uniforms.maps, maps)
    gl.uniform1i(uniforms.secondSet, second)
    textured = maps !== 0
  }

  function line(tint) {
    clearMaps()
    gl.uniform1i(uniforms.plain, 1)
    gl.uniform1f(uniforms.cutoff, -1)
    gl.uniform4f(uniforms.color, ...tint, 1)
  }

  function surface(material, part, images, lighting, fill) {
    const lit = !!lighting && !material.unlit
    const glow = material.unlit ? black : material.emissiveFactor || black
    const strength = material.emissiveStrength ?? 1
    const glowing = strength > 0 && (glow[0] > 0 || glow[1] > 0 || glow[2] > 0)
    const plain = !lit && !glowing && !material.baseColorTexture && !part.colors
    gl.uniform4f(uniforms.color, ...fill, material.opacity ?? 1)
    gl.uniform1f(uniforms.cutoff, material.alphaCutoff ?? -1)
    gl.uniform1i(uniforms.plain, plain)
    if (plain) {
      clearMaps()
      return
    }

    if (material.baseFactor) gl.uniform3fv(uniforms.baseFactor, material.baseFactor)
    else gl.uniform3f(uniforms.baseFactor, -1, -1, -1)
    gl.uniform1i(uniforms.blend, !!material.seeThrough)
    gl.uniform1i(uniforms.lit, lit)
    gl.uniform3f(uniforms.emission, glow[0] * strength, glow[1] * strength, glow[2] * strength)
    if (lit) {
      gl.uniform1f(uniforms.metallic, material.metallicFactor ?? 0)
      gl.uniform1f(uniforms.roughness, material.roughnessFactor ?? 1)
      gl.uniform1f(uniforms.normalScale, material.normalScale ?? 1)
      gl.uniform1f(uniforms.occlusionStrength, material.occlusionStrength ?? 1)
      gl.uniform1i(uniforms.hasTangent, !!part.tangents)
    }
    if (material.baseColorTexture || glowing && material.emissiveTexture ||
        lit && (material.metallicRoughnessTexture || material.normalTexture || material.occlusionTexture)) {
      bindMaps(material, images, lit, glowing)
    } else clearMaps()
  }

  return { program, uniforms, begin, resume, surface, line }
}

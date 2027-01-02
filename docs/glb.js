// Reads a glTF 2 file (.glb) into plain data: parts to draw, their meshes, materials, images and the box around it all.
// It knows nothing about WebGL. What it can't read stops it with a message, so a picture is never silently wrong.
function readGlb(buffer, path) {
  try {
    const g = glbFile(buffer)
    const nodes = glbNodes(g)
    const models = new Map()
    const slots = new Map()
    const bad = new Set()
    const meshes = []
    const materials = []
    const images = []
    const parts = []
    const box = { min: [Infinity, Infinity, Infinity], max: [-Infinity, -Infinity, -Infinity] }
    const texture = glbTextures(g, path, images, bad)

    for (const [node] of nodes) {
      if (node.mesh !== undefined) models.set(node.mesh, [])
    }
    for (const i of models.keys()) {
      for (const p of glbAt(g.meshes, i).primitives) slots.set(p.material, 0)
    }
    for (const i of [...slots.keys()].sort(glbOrder)) {
      const m = i === undefined ? { name: 'Default' } : glbAt(g.materials, i)
      slots.set(i, materials.length)
      materials.push(glbMaterial(m, i, texture))
    }
    glbSupport(g, nodes, models, bad)

    for (const i of [...models.keys()].sort(glbOrder)) {
      const mesh = g.meshes[i]
      const info = { name: mesh.name || `Mesh ${i + 1}`, vertices: 0, triangles: 0 }
      const counted = new Set()
      for (const p of mesh.primitives) {
        const a = p.attributes
        glbCheck(a && a.POSITION !== undefined, 'missing vertex positions')
        glbCheck(p.mode === undefined || p.mode === 4, 'invalid primitive mode')
        const xyz = glbData(g, a.POSITION, 'POSITION')
        const count = xyz.length / 3
        const attribute = name => a[name] === undefined ? null : glbData(g, a[name], name, count)
        const n = attribute('NORMAL')
        const tangents = n ? attribute('TANGENT') : null
        const colors = attribute('COLOR_0')
        const uv0 = attribute('TEXCOORD_0')
        const uv1 = attribute('TEXCOORD_1')
        const material = slots.get(p.material)
        const m = materials[material]
        for (const map of [m.baseColorTexture, m.metallicRoughnessTexture, m.normalTexture,
          m.occlusionTexture, m.emissiveTexture]) {
          if (map) glbCheck(map.texCoord ? uv1 : uv0, 'missing texture coordinates')
        }

        let ids
        if (p.indices === undefined) {
          ids = new Uint32Array(count)
          for (let j = 0; j < count; j++) ids[j] = j
        } else ids = glbData(g, p.indices, 'index')
        glbCheck(ids.length % 3 === 0, 'incomplete triangle')
        for (const id of ids) glbCheck(id < count, 'index outside vertex data')
        if (!counted.has(a.POSITION)) info.vertices += count
        counted.add(a.POSITION)
        info.triangles += ids.length / 3
        models.get(i).push({ mesh: meshes.length, material, xyz, n, ids, tangents, colors, uv0, uv1 })
      }
      meshes.push(info)
    }
    for (const [node, world] of nodes) {
      for (const p of models.get(node.mesh) || []) {
        if (p.ids.length) parts.push(glbPart(p, world, box))
      }
    }
    if (!parts.length) throw new Error('has no shape to show.')
    return { parts, meshes, materials, images, box }
  } catch (e) {
    const reason = e.constructor === Error ? e.message : 'is damaged: invalid data.'
    throw new Error(`${path} ${reason}`)
  }
}

function glbOrder(a, b) {
  return a - b
}

function glbCheck(ok, reason) {
  if (!ok) throw new Error(`is damaged: ${reason}.`)
}

function glbAt(list, i) {
  glbCheck(Number.isSafeInteger(i) && i >= 0 && Array.isArray(list) && list[i] &&
    typeof list[i] === 'object' && !Array.isArray(list[i]), 'invalid reference')
  return list[i]
}

function glbVersion(x) {
  throw new Error(`needs a newer glTF version (${x}) than Granular reads (2.0).`)
}

// A .glb file says how long it is in its first bytes. A server that compresses it can't say.
function glbSize(bytes) {
  if (bytes.length < 12) return 0
  const data = new DataView(bytes.buffer, bytes.byteOffset)
  return data.getUint32(0, true) === 0x46546c67 ? data.getUint32(8, true) : 0
}

function glbFile(buffer) {
  const d = new DataView(buffer)
  if (d.byteLength < 4 || d.getUint32(0, true) !== 0x46546c67) throw new Error('is not a .glb file.')
  glbCheck(d.byteLength >= 12, 'incomplete header')
  const version = d.getUint32(4, true)
  if (version !== 2) glbVersion(version)
  const end = d.getUint32(8, true)
  glbCheck(end <= d.byteLength, 'file is shorter than its header says')
  let pos = 12
  let g, bin
  while (pos < end) {
    glbCheck(pos + 8 <= end, 'incomplete chunk header')
    const size = d.getUint32(pos, true)
    const type = d.getUint32(pos + 4, true)
    pos += 8
    glbCheck(pos + size <= end, 'chunk extends past the file')
    if (pos === 20) {
      glbCheck(type === 0x4e4f534a, 'missing JSON chunk')
      try {
        const bytes = new Uint8Array(buffer, pos, size)
        g = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes))
      } catch {
        throw new Error('is damaged: invalid JSON chunk.')
      }
    } else if (type === 0x004e4942) {
      glbCheck(!bin, 'more than one BIN chunk')
      bin = new DataView(buffer, pos, size)
    }
    pos += size
  }
  glbCheck(g && typeof g === 'object', 'missing or invalid JSON chunk')
  glbCheck(g.asset?.version, 'missing asset version')
  const { version: v, minVersion } = g.asset
  if (!/^2\.\d+$/.test(v)) glbVersion(v)
  if (minVersion !== undefined && !/^(?:[01]\.\d+|2\.0+)$/.test(minVersion)) glbVersion(minVersion)
  if (g.buffers?.length > 1 || g.buffers?.[0]?.uri !== undefined) {
    throw new Error('keeps its data in another file. Export it as one .glb.')
  }
  return { ...g, bin }
}

function glbNodes(g) {
  const scene = g.scenes?.length ? glbAt(g.scenes, g.scene ?? 0) : {}
  const stack = [[{ children: scene.nodes }, null]]
  const seen = new Set()
  const nodes = []
  while (stack.length) {
    const [node, parent] = stack.pop()
    glbCheck(!seen.has(node), 'cycle or repeated node in the scene')
    seen.add(node)
    const world = glbWorld(node, parent)
    nodes.push([node, world])
    for (const i of (node.children || []).slice().reverse()) {
      stack.push([glbAt(g.nodes, i), world])
    }
  }
  return nodes
}

function glbSupport(g, nodes, models, bad) {
  for (const [node] of nodes) {
    if (node.skin !== undefined) bad.add('skeletons')
  }
  for (const i of models.keys()) {
    for (const p of g.meshes[i].primitives) {
      for (const key of Object.keys(p.attributes || {})) {
        if (/^COLOR_\d+$/.test(key) && key !== 'COLOR_0') bad.add('vertex colors')
        if (/^(JOINTS|WEIGHTS)_/.test(key)) bad.add('skeletons')
      }
      if (p.targets?.length) bad.add('shape keys')
      if ([0, 1, 2, 3].includes(p.mode)) bad.add('points or lines')
      if ([5, 6].includes(p.mode)) bad.add('triangle strips or fans')
      if (p.extensions?.KHR_draco_mesh_compression) bad.add('compression')
    }
  }
  if (g.animations?.length) bad.add('animations')
  for (const a of g.accessors || []) {
    if (a.sparse) bad.add('sparse data')
  }
  const ignored = new Set([
    'KHR_materials_ior', 'KHR_materials_specular', 'KHR_materials_clearcoat',
    'KHR_materials_sheen', 'KHR_materials_anisotropy', 'KHR_materials_iridescence',
    'KHR_materials_dispersion', 'KHR_xmp_json_ld'
  ])
  const handled = new Set([
    'KHR_materials_unlit', 'KHR_materials_emissive_strength', 'KHR_texture_transform',
    // These can have an ordinary image as a fallback. Check each used texture instead.
    'EXT_texture_webp', 'KHR_texture_basisu', 'EXT_texture_avif'
  ])
  for (const name of [...g.extensionsUsed || [], ...g.extensionsRequired || []]) {
    if (ignored.has(name) || handled.has(name)) continue
    if (/^(KHR_draco_mesh_compression|EXT_meshopt_compression|KHR_meshopt_compression)$/.test(name)) bad.add('compression')
    else if (name === 'KHR_mesh_quantization') bad.add('quantized positions')
    else if (name === 'KHR_lights_punctual') bad.add('lights')
    else bad.add(`the ${name} extension`)
  }
  if (!bad.size) return
  const names = [...bad]
  const last = names.pop()
  const list = names.length ? names.join(', ') + ' and ' + last : last
  throw new Error(`uses ${list}, which Granular can't read yet.`)
}

function glbNumber(value, reason, low = -Infinity, high = Infinity) {
  glbCheck(Number.isFinite(value) && Number.isFinite(Math.fround(value)) &&
    value >= low && value <= high, reason)
  return value
}

function glbNumbers(values, count, reason, low, high) {
  glbCheck(Array.isArray(values) && values.length === count, reason)
  for (const value of values) glbNumber(value, reason, low, high)
  return values
}

function glbView(g, id, reason) {
  const v = glbAt(g.bufferViews, id)
  const start = v.byteOffset === undefined ? 0 : v.byteOffset
  const total = g.buffers?.[0]?.byteLength
  glbCheck([start, v.byteLength, total].every(Number.isSafeInteger) &&
    v.buffer === 0 && start >= 0 && v.byteLength >= 0 &&
    start + v.byteLength <= total && total <= g.bin?.byteLength, reason)
  return v
}

function glbSampler(s) {
  const {
    wrapS = 10497, wrapT = 10497, magFilter = 9729, minFilter = 9987
  } = s
  const wraps = [33071, 33648, 10497]
  glbCheck(wraps.includes(wrapS) && wraps.includes(wrapT) &&
    [9728, 9729].includes(magFilter) &&
    [9728, 9729, 9984, 9985, 9986, 9987].includes(minFilter), 'invalid texture sampler')
  return { wrapS, wrapT, magFilter, minFilter }
}

function glbTextures(g, path, images, bad) {
  const sources = new Map()
  const samplers = new Map()
  const formats = {
    'image/webp': 'EXT_texture_webp',
    'image/ktx2': 'KHR_texture_basisu',
    'image/avif': 'EXT_texture_avif'
  }

  function image(i) {
    if (sources.has(i)) return sources.get(i)
    const source = glbAt(g.images, i)
    if (source.uri !== undefined) {
      throw new Error('keeps its images in another file. Export it as one .glb.')
    }
    const type = source.mimeType
    if (Object.hasOwn(formats, type)) {
      bad.add(`the ${formats[type]} extension`)
      return null
    }
    glbCheck(type === 'image/png' || type === 'image/jpeg', 'invalid image type')
    const v = glbView(g, source.bufferView, 'image outside binary data')
    glbCheck(v.byteLength > 0 && v.byteStride === undefined, 'invalid image data')
    const bytes = new Uint8Array(g.bin.buffer, g.bin.byteOffset + (v.byteOffset ?? 0), v.byteLength)
    const index = images.length
    images.push({ bytes, type, label: `${path} image ${i + 1}` })
    sources.set(i, index)
    return index
  }

  return function texture(info) {
    if (info === undefined) return null
    glbCheck(info && typeof info === 'object' && !Array.isArray(info), 'invalid texture')
    const t = glbAt(g.textures, info.index)
    const transform = info.extensions?.KHR_texture_transform
    glbCheck(transform === undefined || transform && typeof transform === 'object' &&
      !Array.isArray(transform), 'invalid texture transform')
    const { offset = [0, 0], scale = [1, 1], rotation = 0, texCoord = info.texCoord } = transform || {}
    const set = texCoord === undefined ? 0 : texCoord
    glbCheck(Number.isSafeInteger(set) && set >= 0, 'invalid texture coordinates')
    if (set > 1) bad.add('more than two sets of texture coordinates')
    glbNumbers(offset, 2, 'invalid texture transform')
    glbNumbers(scale, 2, 'invalid texture transform')
    glbNumber(rotation, 'invalid texture transform')

    if (t.source === undefined) {
      const names = Object.values(formats).filter(name => t.extensions?.[name] !== undefined)
      if (!names.length) bad.add('textures without an image')
      for (const name of names) bad.add(`the ${name} extension`)
      return null
    }
    const index = image(t.source)
    if (index === null) return null
    if (!samplers.has(t.sampler)) {
      const s = t.sampler === undefined ? {} : glbAt(g.samplers, t.sampler)
      samplers.set(t.sampler, glbSampler(s))
    }
    return { image: index, sampler: samplers.get(t.sampler), texCoord: set, offset, scale, rotation }
  }
}

function glbHex(x) {
  const s = x <= 0.0031308 ? 12.92 * x : 1.055 * x ** (1 / 2.4) - 0.055
  return Math.round(s * 255).toString(16).padStart(2, '0')
}

function glbMaterial(m, i, texture) {
  const { pbrMetallicRoughness: p = {}, alphaMode = 'OPAQUE', alphaCutoff = .5, doubleSided = false } = m
  glbCheck(p && typeof p === 'object' && !Array.isArray(p), 'invalid material')
  glbCheck(['OPAQUE', 'MASK', 'BLEND'].includes(alphaMode), 'invalid alpha mode')
  glbCheck(typeof doubleSided === 'boolean', 'invalid material')
  glbNumber(alphaCutoff, 'invalid alpha cutoff', 0)
  const { baseColorFactor: c = [1, 1, 1, 1], metallicFactor = 1, roughnessFactor = 1 } = p
  glbNumbers(c, 4, 'invalid material color', 0, 1)
  glbNumber(metallicFactor, 'invalid metallic factor', 0, 1)
  glbNumber(roughnessFactor, 'invalid roughness factor', 0, 1)
  const color = '#' + glbHex(c[0]) + glbHex(c[1]) + glbHex(c[2])
  const seeThrough = alphaMode === 'BLEND'
  const name = m.name || `Material ${i + 1}`
  const { emissiveFactor = [0, 0, 0] } = m
  const strength = m.extensions?.KHR_materials_emissive_strength
  glbCheck(strength === undefined || strength && typeof strength === 'object' &&
    !Array.isArray(strength), 'invalid emissive strength')
  const { emissiveStrength = 1 } = strength || {}
  glbNumbers(emissiveFactor, 3, 'invalid emissive factor', 0, 1)
  glbNumber(emissiveStrength, 'invalid emissive strength', 0)
  const normalTexture = texture(m.normalTexture)
  const occlusionTexture = texture(m.occlusionTexture)
  const { scale: normalScale = 1 } = m.normalTexture || {}
  const { strength: occlusionStrength = 1 } = m.occlusionTexture || {}
  glbNumber(normalScale, 'invalid normal scale')
  glbNumber(occlusionStrength, 'invalid occlusion strength', 0, 1)
  return {
    name, color, baseFactor: c.slice(0, 3),
    opacity: alphaMode === 'OPAQUE' ? 1 : c[3],
    seeThrough, doubleSided, unlit: !!m.extensions?.KHR_materials_unlit,
    alphaCutoff: alphaMode === 'MASK' ? alphaCutoff : undefined,
    metallicFactor, roughnessFactor, emissiveFactor, emissiveStrength,
    baseColorTexture: texture(p.baseColorTexture),
    metallicRoughnessTexture: texture(p.metallicRoughnessTexture),
    normalTexture, normalScale, occlusionTexture, occlusionStrength,
    emissiveTexture: texture(m.emissiveTexture)
  }
}

// All attributes are flat arrays. A fourth color component of one saves a special case at draw time.
function glbData(g, id, kind, count) {
  const a = glbAt(g.accessors, id)
  const index = kind === 'index'
  const color = kind === 'COLOR_0'
  const uv = kind === 'TEXCOORD_0' || kind === 'TEXCOORD_1'
  const width = index ? 1 : uv ? 2 : kind === 'TANGENT' || color && a.type === 'VEC4' ? 4 : 3
  const type = a.componentType
  const normalized = a.normalized === undefined ? false : a.normalized
  const integer = type === 5121 || type === 5123
  const valid = index ? (integer || type === 5125) && normalized === false :
    type === 5126 && normalized === false || (color || uv) && integer && normalized === true
  glbCheck(valid && a.type === (index ? 'SCALAR' : `VEC${width}`), 'invalid accessor type')
  glbCheck(Number.isSafeInteger(a.count) && a.count >= 0, 'invalid accessor count')
  if (count !== undefined) {
    glbCheck(a.count === count, kind === 'NORMAL' ? 'normal count differs from vertex count' :
      `${kind} count differs from vertex count`)
  }

  const v = glbView(g, a.bufferView, 'accessor outside binary data')
  const start = v.byteOffset ?? 0
  const offset = a.byteOffset === undefined ? 0 : a.byteOffset
  const bytes = type === 5121 ? 1 : type === 5123 ? 2 : 4
  const size = bytes * width
  const stride = v.byteStride === undefined ? size : v.byteStride
  glbCheck(Number.isSafeInteger(offset) && offset >= 0 && Number.isSafeInteger(stride) && stride >= size &&
    offset + (a.count ? (a.count - 1) * stride + size : 0) <= v.byteLength,
  'accessor outside binary data')

  const d = g.bin
  const get = { 5121: 'getUint8', 5123: 'getUint16', 5125: 'getUint32', 5126: 'getFloat32' }[type]
  const divisor = normalized ? type === 5121 ? 255 : 65535 : 1
  const out = index ? new Uint32Array(a.count) : new Float32Array(a.count * (color ? 4 : width))
  let pos = start + offset
  let dest = 0
  for (let i = 0; i < a.count; i++) {
    for (let j = 0; j < width; j++) {
      const value = d[get](pos + j * bytes, true) / divisor
      glbCheck(Number.isFinite(value), 'non-finite vertex data')
      if (color) glbCheck(value >= 0 && value <= 1, 'invalid vertex color')
      out[dest++] = value
    }
    if (color && width === 3) out[dest++] = 1
    pos += stride
  }
  return out
}

function glbVector(m, [x, y, z], point = false) {
  const out = []
  for (const i of [0, 1, 2]) {
    out.push(m[0][i] * x + m[1][i] * y + m[2][i] * z + (point ? m[3][i] : 0))
  }
  return out
}

function glbWorld(node, parent) {
  const a = node.matrix
  let m
  if (a !== undefined) {
    glbCheck(Array.isArray(a) && a.length === 16 && a.every(Number.isFinite) &&
      a[3] === 0 && a[7] === 0 && a[11] === 0 && a[15] === 1, 'invalid node matrix')
    m = [a.slice(0, 3), a.slice(4, 7), a.slice(8, 11), a.slice(12, 15)]
  } else {
    const { rotation = [0, 0, 0, 1], scale: s = [1, 1, 1], translation = [0, 0, 0] } = node
    const [x, y, z, w] = glbNumbers(rotation, 4, 'invalid node transform')
    glbNumbers(s, 3, 'invalid node transform')
    glbNumbers(translation, 3, 'invalid node transform')
    m = [
      [1 - 2 * (y*y + z*z), 2 * (x*y + z*w), 2 * (x*z - y*w)],
      [2 * (x*y - z*w), 1 - 2 * (x*x + z*z), 2 * (y*z + x*w)],
      [2 * (x*z + y*w), 2 * (y*z - x*w), 1 - 2 * (x*x + y*y)],
      translation
    ]
    for (const i of [0, 1, 2]) {
      for (const j of [0, 1, 2]) m[i][j] *= s[i]
    }
  }
  for (const i of [0, 1, 2, 3]) {
    if (parent) m[i] = glbVector(parent, m[i], i === 3)
    glbCheck(m[i].length === 3 && m[i].every(Number.isFinite), 'invalid node transform')
  }
  return m
}

function glbCross([a, b, c], [x, y, z]) {
  return [b*z - c*y, c*x - a*z, a*y - b*x]
}

function glbEdge(points, a, b) {
  return [
    points[b] - points[a],
    points[b + 1] - points[a + 1],
    points[b + 2] - points[a + 2]
  ]
}

function glbUnit([x, y, z]) {
  const length = Math.hypot(x, y, z) || 1
  return [x / length, y / length, z / length]
}

// Points include translation. Directions are normalized after the transform.
function glbTransform(m, source, out, width, sign) {
  const [a, b, c, move] = m
  for (let i = 0; i < source.length; i += width) {
    const x = source[i]
    const y = source[i + 1]
    const z = source[i + 2]
    const u = a[0] * x + b[0] * y + c[0] * z
    const v = a[1] * x + b[1] * y + c[1] * z
    const w = a[2] * x + b[2] * y + c[2] * z
    if (sign === undefined) {
      out[i] = u + move[0]
      out[i + 1] = v + move[1]
      out[i + 2] = w + move[2]
      glbCheck(Number.isFinite(out[i]) && Number.isFinite(out[i + 1]) &&
        Number.isFinite(out[i + 2]), 'non-finite transformed position')
    } else {
      const length = Math.hypot(u, v, w) || 1
      out[i] = sign * u / length
      out[i + 1] = sign * v / length
      out[i + 2] = sign * w / length
    }
  }
}

function glbExpand(data, width, indices) {
  if (!data) return null
  const out = new Float32Array(indices.length * width)
  for (let i = 0; i < indices.length; i++) {
    const from = indices[i] * width
    for (let j = 0; j < width; j++) out[i * width + j] = data[from + j]
  }
  return out
}

function glbPart(p, world, box) {
  const { mesh, material, xyz, n, ids } = p
  const [a, b, c] = world
  // Normalization cancels the magnitude of the inverse determinant.
  const co = [glbCross(b, c), glbCross(c, a), glbCross(a, b)]
  const det = a[0] * co[0][0] + a[1] * co[0][1] + a[2] * co[0][2]
  glbCheck(Number.isFinite(det) && (!n || det !== 0), 'invalid normal transform')
  const indices = new Uint32Array(ids)
  if (det < 0) {
    for (let i = 0; i < indices.length; i += 3) {
      const second = indices[i + 1]
      indices[i + 1] = indices[i + 2]
      indices[i + 2] = second
    }
  }

  const positions = new Float32Array(n ? xyz.length : 3 * ids.length)
  const normals = new Float32Array(positions.length)
  let { colors, uv0, uv1 } = p
  let tangents = null
  if (n) {
    glbTransform(world, xyz, positions, 3)
    glbTransform(co, n, normals, 3, Math.sign(det))
    if (p.tangents) {
      tangents = new Float32Array(p.tangents.length)
      glbTransform(world, p.tangents, tangents, 4, 1)
      for (let i = 3; i < tangents.length; i += 4) {
        tangents[i] = (p.tangents[i] < 0 ? -1 : 1) * Math.sign(det)
      }
      glbCheck(tangents.every(Number.isFinite), 'non-finite geometry')
    }
  } else {
    // Each face needs its own three vertices, including their colors and coordinates.
    const points = new Float64Array(xyz.length)
    glbTransform(world, xyz, points, 3)
    colors = glbExpand(colors, 4, indices)
    uv0 = glbExpand(uv0, 2, indices)
    uv1 = glbExpand(uv1, 2, indices)
    for (let i = 0; i < indices.length; i += 3) {
      const u = 3 * indices[i]
      const v = 3 * indices[i + 1]
      const w = 3 * indices[i + 2]
      const face = glbUnit(glbCross(glbEdge(points, u, v), glbEdge(points, u, w)))
      for (let j = i; j < i + 3; j++) {
        const from = 3 * indices[j]
        positions[3 * j] = points[from]
        positions[3 * j + 1] = points[from + 1]
        positions[3 * j + 2] = points[from + 2]
        normals.set(face, 3 * j)
        indices[j] = j
      }
    }
  }
  glbCheck(positions.every(Number.isFinite) && normals.every(Number.isFinite), 'non-finite geometry')
  for (const id of indices) {
    for (let k = 0; k < 3; k++) {
      const x = positions[3 * id + k]
      box.min[k] = Math.min(box.min[k], x)
      box.max[k] = Math.max(box.max[k], x)
    }
  }
  return { mesh, material, positions, normals, indices, tangents, colors, uv0, uv1 }
}

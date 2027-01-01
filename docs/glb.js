// Reads a glTF 2 file (.glb) into plain data: parts to draw, their meshes and materials, and the box around it all.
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
    const parts = []
    const box = { min: [Infinity, Infinity, Infinity], max: [-Infinity, -Infinity, -Infinity] }

    for (const [node] of nodes) {
      if (node.mesh !== undefined) models.set(node.mesh, [])
    }
    for (const i of models.keys()) {
      for (const p of glbAt(g.meshes, i).primitives) slots.set(p.material, 0)
    }
    for (const i of [...slots.keys()].sort(glbOrder)) {
      const m = i === undefined ? { name: 'Default' } : glbAt(g.materials, i)
      slots.set(i, materials.length)
      materials.push(glbMaterial(m, i, bad))
    }
    glbSupport(g, nodes, models, bad)

    for (const i of [...models.keys()].sort(glbOrder)) {
      const mesh = g.meshes[i]
      const info = { name: mesh.name || `Mesh ${i + 1}`, vertices: 0, triangles: 0 }
      const counted = new Set()
      for (const p of mesh.primitives) {
        const a = p.attributes
        const xyz = glbData(g, a.POSITION)
        const n = a.NORMAL === undefined ? null : glbData(g, a.NORMAL)
        const ids = p.indices === undefined ? Array.from(xyz.keys()) : glbData(g, p.indices, true)
        glbCheck(!n || n.length === xyz.length, 'normal count differs from vertex count')
        glbCheck(ids.length % 3 === 0, 'incomplete triangle')
        for (const id of ids) glbCheck(id < xyz.length, 'index outside vertex data')
        if (!counted.has(a.POSITION)) info.vertices += xyz.length
        counted.add(a.POSITION)
        info.triangles += ids.length / 3
        models.get(i).push({ mesh: meshes.length, material: slots.get(p.material), xyz, n, ids })
      }
      meshes.push(info)
    }
    for (const [node, world] of nodes) {
      for (const p of models.get(node.mesh) || []) {
        if (p.ids.length) parts.push(glbPart(p, world, box))
      }
    }
    if (!parts.length) throw new Error('has no shape to show.')
    return { parts, meshes, materials, box }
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
  glbCheck(Number.isInteger(i) && i >= 0 && list?.[i], 'invalid reference')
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
        if (/^COLOR_\d+$/.test(key)) bad.add('vertex colors')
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
    'KHR_materials_unlit', 'KHR_materials_ior', 'KHR_materials_specular',
    'KHR_materials_clearcoat', 'KHR_materials_sheen', 'KHR_materials_anisotropy',
    'KHR_materials_iridescence', 'KHR_materials_emissive_strength',
    'KHR_materials_dispersion', 'KHR_texture_transform', 'KHR_xmp_json_ld'
  ])
  for (const name of [...g.extensionsUsed || [], ...g.extensionsRequired || []]) {
    if (ignored.has(name)) continue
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

function glbHex(x) {
  const s = x <= 0.0031308 ? 12.92 * x : 1.055 * x ** (1 / 2.4) - 0.055
  return Math.round(s * 255).toString(16).padStart(2, '0')
}

function glbMaterial(m, i, bad) {
  const p = m.pbrMetallicRoughness || {}
  if (p.baseColorTexture || p.metallicRoughnessTexture || m.normalTexture ||
      m.occlusionTexture || m.emissiveTexture) bad.add('textures')
  if (m.emissiveFactor?.some(Boolean)) bad.add('glowing materials')
  if (m.alphaMode === 'MASK') bad.add('cut-out materials')
  const c = p.baseColorFactor || [1, 1, 1, 1]
  glbCheck(c.length === 4 && c.every(Number.isFinite) && Math.min(...c) >= 0 && Math.max(...c) <= 1, 'invalid material color')
  const color = '#' + glbHex(c[0]) + glbHex(c[1]) + glbHex(c[2])
  const seeThrough = m.alphaMode === 'BLEND'
  const name = m.name || `Material ${i + 1}`
  return { name, color, opacity: seeThrough ? c[3] : 1, seeThrough, doubleSided: m.doubleSided === true, unlit: !!m.extensions?.KHR_materials_unlit }
}

function glbData(g, id, index = false) {
  const a = glbAt(g.accessors, id)
  const v = glbAt(g.bufferViews, a.bufferView)
  const size = index ? { 5121: 1, 5123: 2, 5125: 4 }[a.componentType] : 12
  glbCheck(index ? size && a.type === 'SCALAR' : a.componentType === 5126 && a.type === 'VEC3', 'invalid accessor type')
  const start = v.byteOffset ?? 0
  const offset = a.byteOffset ?? 0
  const stride = v.byteStride ?? size
  const total = g.buffers?.[0]?.byteLength
  const d = g.bin
  glbCheck([start, offset, stride, v.byteLength, a.count, total].every(Number.isSafeInteger) &&
    v.buffer === 0 && start >= 0 && offset >= 0 && stride >= size && a.count >= 0 &&
    start + v.byteLength <= total && total <= d?.byteLength &&
    offset + (a.count ? (a.count - 1) * stride + size : 0) <= v.byteLength, 'accessor outside binary data')
  const out = []
  const get = { 1: 'getUint8', 2: 'getUint16', 4: 'getUint32' }[size]
  let pos = start + offset
  while (out.length < a.count) {
    if (index) out.push(d[get](pos, true))
    else {
      const v = [d.getFloat32(pos, true), d.getFloat32(pos + 4, true), d.getFloat32(pos + 8, true)]
      glbCheck(v.every(Number.isFinite), 'non-finite vertex data')
      out.push(v)
    }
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
  if (a) {
    glbCheck(a.length === 16 && a.every(Number.isFinite) &&
      a[3] === 0 && a[7] === 0 && a[11] === 0 && a[15] === 1, 'invalid node matrix')
    m = [a.slice(0, 3), a.slice(4, 7), a.slice(8, 11), a.slice(12, 15)]
  } else {
    const [x, y, z, w] = node.rotation || [0, 0, 0, 1]
    const s = node.scale || [1, 1, 1]
    m = [
      [1 - 2 * (y*y + z*z), 2 * (x*y + z*w), 2 * (x*z - y*w)],
      [2 * (x*y - z*w), 1 - 2 * (x*x + z*z), 2 * (y*z + x*w)],
      [2 * (x*z + y*w), 2 * (y*z - x*w), 1 - 2 * (x*x + y*y)],
      node.translation || [0, 0, 0]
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

function glbEdge(a, b) {
  return [b[0] - a[0], b[1] - a[1], b[2] - a[2]]
}

function glbUnit([x, y, z], sign = 1) {
  const length = Math.hypot(x, y, z) || 1
  return [sign * x / length, sign * y / length, sign * z / length]
}

function glbPart({ mesh, material, xyz, n, ids }, world, box) {
  const [a, b, c] = world
  // Normalization cancels the magnitude of the inverse determinant.
  const co = [glbCross(b, c), glbCross(c, a), glbCross(a, b)]
  const det = a[0] * co[0][0] + a[1] * co[0][1] + a[2] * co[0][2]
  glbCheck(Number.isFinite(det) && (!n || det !== 0), 'invalid normal transform')
  const indices = new Uint32Array(ids)
  const positions = new Float32Array(3 * (n ? xyz.length : ids.length))
  const normals = new Float32Array(positions.length)
  const points = []
  for (const [i, v] of xyz.entries()) {
    const point = glbVector(world, v, true)
    glbCheck(point.every(Number.isFinite), 'non-finite transformed position')
    if (n) {
      positions.set(point, 3 * i)
      normals.set(glbUnit(glbVector(co, n[i]), Math.sign(det)), 3 * i)
    } else points.push(point)
  }
  let i = 0
  while (i < indices.length) {
    if (det < 0) [indices[i + 1], indices[i + 2]] = [indices[i + 2], indices[i + 1]]
    if (!n) {
      const u = points[indices[i]]
      const v = points[indices[i + 1]]
      const w = points[indices[i + 2]]
      const face = glbUnit(glbCross(glbEdge(u, v), glbEdge(u, w)))
      for (const j of [i, i + 1, i + 2]) {
        positions.set(points[indices[j]], 3 * j)
        normals.set(face, 3 * j)
        indices[j] = j
      }
    }
    i += 3
  }
  glbCheck(positions.every(Number.isFinite) && normals.every(Number.isFinite), 'non-finite geometry')
  for (const id of indices) {
    for (const k of [0, 1, 2]) {
      const x = positions[3 * id + k]
      box.min[k] = Math.min(box.min[k], x)
      box.max[k] = Math.max(box.max[k], x)
    }
  }
  return { mesh, material, positions, normals, indices }
}

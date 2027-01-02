// The open project's items, as plain data. Project, Stage and Vision all read this one copy.
// Buttons, tabs and pictures live in workspace.js, never in here.
let projectItems = []

// Goes up when the files change in a way that older projects can't follow. Those are refused, and nothing reads them.
const projectFormat = 5

// Reads the files of a project folder on the web, as bytes. loadProject only needs a function like
// the one this returns, so another kind of folder can use the same loader.
function webFolder(address) {
  const folder = address.endsWith('/') ? address : address + '/'
  return async function read(path, arrived) {
    if (location.protocol === 'file:') {
      throw new Error('This page was opened from disk, so the browser can\'t read project files. Open Granular from its web address.')
    }
    try {
      const response = await fetch(folder + path.split('/').map(encodeURIComponent).join('/'), { cache: 'no-cache' })
      if (response.ok) return await readBody(response, arrived)
    } catch {
      throw new Error(`Could not read ${path} over the network.`)
    }
    throw new Error(`Could not open ${path} in the project folder.`)
  }
}

// Tells how much has arrived, from 0 to 1, or null when the size isn't known.
// For a compressed file the server gives the compressed size, which can't be compared with what arrives here.
async function readBody(response, arrived) {
  const comparable = response.type === 'basic' && !response.headers.has('content-encoding')
  let size = comparable ? Number(response.headers.get('content-length')) : 0
  let count = 0
  const chunks = []
  const reader = response.body.getReader()
  while (true) {
    const { done, value } = await reader.read()
    if (done) return new Blob(chunks).arrayBuffer()
    chunks.push(value)
    count += value.length
    size ||= glbSize(chunks[0])
    arrived(count <= size ? count / size : null)
  }
}

// The names of one Actor's values, such as 'scale.x' or 'size.radius'.
const vectors = ['position', 'rotation', 'scale']
const axisNames = ['x', 'y', 'z']
const valueNames = { position: axisNames, rotation: axisNames, scale: axisNames, size: sizeNames }

// What lights and cameras add: one number each, or true or false.
const signNumbers = ['strength', 'angle', 'fov']
const signBooleans = ['flat']
const signValues = [...signNumbers, ...signBooleans]

// Anything else an Actor has is a variable its author made: a number, a boolean or a string. Its name is its key.
// Files keep the ones made on a placed Actor in ownVariables, apart from its values of the main Actor's.
const isVariable = key => !key.includes('.') && key !== 'color' && !signValues.includes(key)
function canBeVariable(name) {
  return /^\p{L}[\p{L}\p{N}_]*$/u.test(name) && isVariable(name) && !Object.hasOwn(valueNames, name)
}
const canBeNegative = key => !/^(scale|size)\./.test(key) && !signNumbers.includes(key)
const freshValues = { number: 0, boolean: false, string: '' }

// A main Actor starts unturned. A primitive has its sizes and a color, and anything else the model's own size.
function startingValues(file) {
  if (signKinds[file]) return { ...signKinds[file].values }
  const values = { 'rotation.x': 0, 'rotation.y': 0, 'rotation.z': 0 }
  if (!primitives[file]) return { ...values, 'scale.x': 1, 'scale.y': 1, 'scale.z': 1 }
  for (const [name, size] of Object.entries(primitives[file].sizes)) values[`size.${name}`] = size
  return { ...values, color: plainGray }
}

// Reads and checks every file before returning, so a broken project never opens halfway.
// Each file is a step in the log, checks included, so a problem shows on the line of the file that has it.
// A main object's id is its file name. A reference names that id in main, and holds only its own values.
// The files hold only what the author decided. Group is the workspace's own word.
async function loadProject(read, log) {
  function readFile(path, check) {
    return log.run(path, async arrived => {
      const bytes = await read(path, arrived)
      let data
      try {
        data = JSON.parse(new TextDecoder().decode(bytes))
      } catch {
        throw new Error(`${path} contains invalid JSON.`)
      }
      return check(data)
    })
  }

  function checkName(item, path) {
    if (typeof item?.name !== 'string' || !item.name.trim()) {
      throw new Error(`${path} needs a name.`)
    }
  }

  function checkId(id, where) {
    if (!Number.isSafeInteger(id) || id < 1) throw new Error(`The ${where} must be a whole number from 1.`)
  }

  function checkList(list, key) {
    if (!Array.isArray(list)) {
      throw new Error(`project.json needs an array of file names for ${key}.`)
    }
    const names = new Set()
    for (const name of list) {
      if (typeof name !== 'string' || !/^[a-zA-Z0-9_-]+$/.test(name)) {
        throw new Error(`File names in project.json under ${key} must use only letters, digits, hyphens and underscores.`)
      }
      if (names.has(name)) throw new Error(`project.json lists "${name}" twice under ${key}.`)
      names.add(name)
    }
  }

  // Anything Granular doesn't know is an error, so a typing mistake never passes unnoticed.
  function checkKeys(item, known, path) {
    for (const key of Object.keys(item)) {
      if (!known.includes(key)) throw new Error(`${path} has "${key}", which Granular doesn't know.`)
    }
  }

  // Files group x, y and z, and the sizes. In memory each number has its own name, because each can be an Actor's own.
  function readValues(item, allowed, path) {
    const values = {}
    if (item.color !== undefined) {
      if (!/^#[0-9a-f]{6}$/.test(item.color)) throw new Error(`${path} needs a color such as #e0794a.`)
      values.color = item.color
    }
    for (const name of signBooleans) {
      if (item[name] === undefined) continue
      if (typeof item[name] !== 'boolean') throw new Error(`${path} needs true or false for ${name}.`)
      values[name] = item[name]
    }
    for (const name of signNumbers) {
      if (item[name] === undefined) continue
      if (!Number.isFinite(item[name]) || item[name] < 0) throw new Error(`${path} needs a ${name} of 0 or more.`)
      values[name] = item[name]
    }
    for (const list of ['variables', 'ownVariables']) {
      if (item[list] === undefined) continue
      if (!item[list] || typeof item[list] !== 'object' || Array.isArray(item[list])) throw new Error(`${path} needs names and values inside ${list}.`)
      for (const [name, value] of Object.entries(item[list])) {
        if (!canBeVariable(name)) throw new Error(`${path} has a variable named "${name}". A name has letters, digits and _, and starts with a letter.`)
        if (!Object.hasOwn(freshValues, typeof value) || value !== value) throw new Error(`${path} needs a number, a string, true or false for ${name}.`)
        if (Object.hasOwn(values, name)) throw new Error(`${path} has two variables named ${name}.`)
        values[name] = value
      }
    }
    for (const name of allowed) {
      const vector = item[name]
      if (vector === undefined) continue
      if (!vector || typeof vector !== 'object' || Array.isArray(vector)) {
        throw new Error(`${path} needs ${name === 'size' ? 'its sizes' : 'x, y or z'} inside ${name}.`)
      }
      checkKeys(vector, valueNames[name], `The ${name} in ${path}`)
      for (const axis of valueNames[name]) {
        if (!Object.hasOwn(vector, axis)) continue
        const value = vector[axis]
        if (!Number.isFinite(value)) throw new Error(`${path} needs a number for ${name} ${axis}.`)
        if ((name === 'scale' || name === 'size') && value < 0) throw new Error(`${path} needs a ${name} ${axis} of 0 or more.`)
        values[`${name}.${axis}`] = value
      }
    }
    return values
  }

  // A model is a .glb file in the folder.
  function checkModelPath(file, path) {
    if (typeof file !== 'string' || !file) throw new Error(`${path} needs the file of its 3D model.`)
    if (!/\.glb$/i.test(file)) throw new Error(`${path} names ${file}. Granular reads .glb files.`)
    const inside = file.split('/').every(part => part && part !== '.' && part !== '..') && !/[\\:]/.test(file)
    if (!inside) throw new Error(`${path} names ${file}, which is not inside the project folder.`)
  }

  function checkModels(files) {
    if (!Array.isArray(files)) throw new Error('project.json needs an array of .glb files for models.')
    for (const [index, file] of files.entries()) {
      checkModelPath(file, 'project.json')
      if (files.indexOf(file) !== index) throw new Error(`project.json lists "${file}" twice under models.`)
    }
  }

  const project = await readFile('project.json', project => {
    if (project?.format !== projectFormat) {
      throw new Error('This project was made with an older version of Granular, and this one can\'t open it.')
    }
    checkName(project, 'project.json')
    checkKeys(project, ['format', 'name', 'firstScene', 'scenes', 'actors', 'models', 'nextId', 'stepsPerSecond'], 'project.json')
    checkId(project.nextId, 'nextId in project.json')
    const rate = project.stepsPerSecond
    if (!Number.isInteger(rate) || rate < 1 || rate > mostRate) throw new Error(`stepsPerSecond in project.json must be a whole number from 1 to ${mostRate}.`)
    checkList(project.scenes, 'scenes')
    checkList(project.actors, 'actors')
    if (project.models !== undefined) checkModels(project.models)
    if (project.scenes.length ? !project.scenes.includes(project.firstScene) : project.firstScene !== undefined) {
      throw new Error('In project.json, firstScene must name a file listed in scenes.')
    }
    return project
  })
  const scenePath = id => `scenes/${id}.json`
  const actorPath = id => `actors/${id}.json`
  log.expect(['logic.json', ...project.scenes.map(scenePath), ...project.actors.map(actorPath)])

  const logic = await readFile('logic.json', file => {
    checkKeys(file, ['boxes'], 'logic.json')
    return checkLogic(file.boxes, 'logic.json', { checkKeys, checkName, checkId })
  })

  const items = []
  const madeOn = new Map() // The names of the variables that were made on each placed Actor.
  const usedIds = new Set()
  for (const id of project.scenes) {
    const path = scenePath(id)
    items.push(await readFile(path, scene => {
      checkName(scene, path)
      checkKeys(scene, ['name', 'actors', 'step'], path)
      if (!Array.isArray(scene.actors)) throw new Error(`${path} needs an array of actors.`)
      const actors = scene.actors.map((actor, index) => {
        const where = `Actor ${index + 1} in ${path}`
        if (actor?.name !== undefined || !actor) checkName(actor, where)
        checkKeys(actor, ['id', 'name', 'main', 'locked', 'hidden', 'color', 'variables', 'ownVariables', ...signValues, ...Object.keys(valueNames)], where)
        const { id: placedId, name, main, locked, hidden } = actor
        for (const key of ['locked', 'hidden']) {
          if (![undefined, true, false].includes(actor[key])) throw new Error(`${where} needs true or false for ${key}.`)
        }
        checkId(placedId, `id of ${where}`)
        if (usedIds.has(placedId)) throw new Error(`${where} has the id ${placedId}, which another Actor already has.`)
        if (placedId >= project.nextId) throw new Error(`${where} has the id ${placedId}, which nextId in project.json would give again.`)
        usedIds.add(placedId)
        if (typeof main !== 'string' || !main) throw new Error(`${where} needs a main object name.`)
        if (!project.actors.includes(main)) throw new Error(`${where} refers to an unknown main object "${main}".`)
        const start = { 'position.x': 0, 'position.y': 0, 'position.z': 0 }
        const placed = { placedId, name, main, locked: locked || undefined, hidden: hidden || undefined, values: { ...start, ...readValues(actor, Object.keys(valueNames), where) } }
        madeOn.set(placed, Object.keys(actor.ownVariables || {}))
        return placed
      })
      return { group: 'Scenes', fileName: id, name: scene.name, values: {}, actors, step: checkStep(scene.step, path, logic, { checkKeys }) }
    }))
  }

  const firstScene = items[project.scenes.indexOf(project.firstScene)]
  const shapes = new Map() // Main objects that name the same file share one shape.
  const models = new Map() // The files themselves, for saving.
  async function readModel(file) {
    if (shapes.has(file)) return
    if (primitives[file]) return shapes.set(file, primitiveShape(file))
    shapes.set(file, await log.run(file, async arrived => {
      models.set(file, await read(file, arrived))
      return readGlb(models.get(file), file)
    }))
  }
  for (const id of project.actors) {
    const path = actorPath(id)
    const { name, file, values: written } = await readFile(path, actor => {
      checkName(actor, path)
      checkKeys(actor, ['name', 'file', 'rotation', 'scale', 'size', 'color', 'variables', ...signValues], path)
      if (actor.file !== undefined && ![primitives, signKinds].some(kinds => Object.hasOwn(kinds, actor.file))) checkModelPath(actor.file, path)
      const values = readValues(actor, ['rotation', 'scale', 'size'], path)
      const known = startingValues(actor.file)
      for (const key of Object.keys(values).filter(isVariable)) known[key] = values[key]
      function checkFits(values, where, own = []) {
        const twice = own.find(key => Object.hasOwn(known, key))
        if (twice) throw new Error(`${where} has a variable of its own named ${twice}, which ${path} has too.`)
        const other = Object.keys(values).find(key => isVariable(key) && !own.includes(key) && typeof values[key] !== typeof known[key])
        if (other) throw new Error(`${where} has the variable ${other}, which ${path} doesn't have or has as something else.`)
        const extra = Object.keys(values).find(key => !key.startsWith('position.') && !own.includes(key) && !Object.hasOwn(known, key))
        if (extra) throw new Error(`${where} has a ${extra.replace('.', ' ')}, which ${(primitives[actor.file] || signKinds[actor.file])?.name.toLowerCase() || 'its model'} doesn't use.`)
      }
      checkFits(values, path)
      for (const scene of items) {
        for (const placed of scene.actors || []) if (placed.main === id) checkFits(placed.values, `An Actor made from ${id} in ${scenePath(scene.fileName)}`, madeOn.get(placed))
      }
      return { name: actor.name, file: actor.file, values }
    })
    if (file && !signKinds[file]) await readModel(file)
    const main = createMain(id, name, file, signKinds[file] ? lightShape : shapes.get(file), written)
    items.push(main)
    // A placed Actor keeps only what differs from its main object.
    for (const reference of items.flatMap(item => item.actors || []).filter(placed => placed.main === id)) {
      for (const key of Object.keys(main.values)) {
        if (reference.values[key] === main.values[key]) delete reference.values[key]
      }
    }
  }
  for (const placed of items.flatMap(item => item.actors || [])) {
    if (placed.name === items.find(item => item.id === placed.main).name) placed.name = undefined
  }

  // An Actor's model is an asset even when project.json doesn't list it.
  for (const file of project.models || []) await readModel(file)
  const files = [...new Set([...project.models || [], ...shapes.keys()])]
  items.unshift(...files.filter(file => !primitives[file]).map(file => createAsset(file, shapes.get(file), models.get(file))))
  return { name: project.name, firstScene, nextId: project.nextId, stepsPerSecond: project.stepsPerSecond, logic, items, shapes: [...shapes.values()] }
}

// A model. Its bytes are the file as it came, for saving.
// The number tells two files apart when one takes the place of another with the same name.
let assetsMade = 0
function createAsset(file, shape, bytes) {
  return { group: 'Assets', name: file.replace(/^models\//, ''), file, shape, bytes, number: assetsMade++, values: {} }
}

// A main Actor. It may have no model, or be a light or a camera.
function createMain(id, name, file, shape = emptyShape, values) {
  return { id, fileName: id, group: 'Actors', name, file, shape, values: { ...startingValues(file), ...values } }
}

// A main Actor with a name and a file name that are free.
function newMain(asset, items = projectItems) {
  const word = asset ? asset.file.split('/').pop().replace(/\.glb$/i, '').trim() || 'actor' : 'actor'
  const id = freeFileName(word.replace(/[^a-zA-Z0-9_-]+/g, '-').replace(/^-+|-+$/g, '') || 'actor', item => item.id, items)
  return createMain(id, unusedName(word[0].toUpperCase() + word.slice(1), 'Actors', items), asset?.file, asset?.shape)
}

function freeFileName(word, sameKind, items = projectItems) {
  const taken = new Set(items.filter(sameKind).map(item => item.fileName.toLowerCase()))
  let name = word
  for (let number = 2; taken.has(name.toLowerCase()); number++) name = `${word}-${number}`
  return name
}

function unusedName(word, group, items = projectItems) {
  let name = word
  for (let number = 2; items.some(item => item.group === group && item.name === name); number++) name = `${word} ${number}`
  return name
}

// The first scene can be deleted. The next one takes its place, unless there is none.
function firstSceneOf({ firstScene, items }) {
  return items.includes(firstScene) ? firstScene : items.find(item => item.actors)
}

// Assets are the project's models: files that Granular shows and never changes.
function isAsset(item) {
  return item.group === 'Assets'
}

// Opens a project's files the way loadProject does, without showing anything, and fails with the reason if they wouldn't open.
async function checkOpens(files) {
  const quiet = { expect() {}, run: (name, work) => work(() => {}) }
  try {
    await loadProject(folderOf(files), quiet)
  } catch (error) {
    throw new Error(`The project would not open again. ${error.message}`)
  }
}

// The opposite of loadProject: every file but the models, as text, by its path in the project folder.
function projectTexts(project) {
  const { name, items, nextId, logic, stepsPerSecond } = project
  function writeValues(item) {
    const written = Object.fromEntries(['color', ...signValues].map(key => [key, item.values[key]]))
    for (const [vector, names] of Object.entries(valueNames)) {
      const own = names.filter(axis => Object.hasOwn(item.values, `${vector}.${axis}`))
      if (own.length) written[vector] = Object.fromEntries(own.map(axis => [axis, item.values[`${vector}.${axis}`]]))
    }
    const own = item.main ? ownVariables(item) : []
    const variables = Object.entries(item.values).filter(([key]) => isVariable(key) && !own.includes(key))
    if (variables.length) written.variables = Object.fromEntries(variables)
    if (own.length) written.ownVariables = Object.fromEntries(own.map(name => [name, item.values[name]]))
    return written
  }

  const scenes = items.filter(item => item.actors)
  const mains = items.filter(item => item.id)
  const files = {
    'project.json': {
      format: projectFormat, name, firstScene: firstSceneOf(project)?.fileName,
      scenes: scenes.map(scene => scene.fileName),
      actors: mains.map(main => main.fileName),
      models: items.filter(isAsset).map(asset => asset.file),
      nextId, stepsPerSecond
    },
    'logic.json': { boxes: logic }
  }
  for (const scene of scenes) {
    const actors = scene.actors.map(actor => ({ id: actor.placedId, name: actor.name, main: actor.main, locked: actor.locked, hidden: actor.hidden, ...writeValues(actor) }))
    files[`scenes/${scene.fileName}.json`] = { name: scene.name, actors, step: scene.step }
  }
  for (const main of mains) {
    files[`actors/${main.fileName}.json`] = { name: main.name, file: main.file, ...writeValues(main) }
  }
  return Object.fromEntries(Object.entries(files).map(([path, data]) => [path, JSON.stringify(data, null, 2) + '\n']))
}

// The open project's items, as plain data. Project, Stage and Vision all read this one copy.
// Buttons, tabs and pictures live in workspace.js, never in here.
let projectItems = []

// Reads the files of a project folder on the web. loadProject only needs a function like the one
// this returns, so another kind of folder can use the same loader.
function webFolder(address) {
  const folder = address.endsWith('/') ? address : address + '/'
  return async function read(path) {
    if (location.protocol === 'file:') {
      throw new Error('This page was opened from disk, so the browser can\'t read project files. Open Granular from its web address.')
    }
    try {
      const response = await fetch(folder + path, { cache: 'no-cache' })
      if (response.ok) return await response.text()
    } catch {
      throw new Error(`Could not read ${path} over the network.`)
    }
    throw new Error(`Could not open ${path} in the project folder.`)
  }
}

// Reads and checks every file before returning, so a broken project never opens halfway.
// A main object's id is its file name. A reference names that id in main, and holds only its own values.
// The files hold only what the author decided. Group is the workspace's own word.
async function loadProject(read) {
  async function readFile(path) {
    const text = await read(path)
    try {
      return JSON.parse(text)
    } catch {
      throw new Error(`${path} contains invalid JSON.`)
    }
  }

  function checkName(item, path) {
    if (typeof item?.name !== 'string' || !item.name.trim()) {
      throw new Error(`${path} needs a name.`)
    }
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

  function checkValues(values, path) {
    if (!values || typeof values !== 'object' || Array.isArray(values)) {
      throw new Error(`${path} needs a values object.`)
    }
    for (const [key, value] of Object.entries(values)) {
      if (key === 'Color') {
        if (typeof value !== 'string' || !/^#[0-9a-fA-F]{6}$/.test(value)) {
          throw new Error(`${path} needs a Color in #rrggbb format.`)
        }
        values.Color = value.toLowerCase()
      } else if (key === 'Width' || key === 'Height') {
        if (!Number.isFinite(value) || value < 0) {
          throw new Error(`${path} needs a finite, non-negative number for ${key}.`)
        }
      } else if (key === 'X' || key === 'Y' || key === 'Z') {
        if (!Number.isFinite(value)) throw new Error(`${path} needs a finite number for ${key}.`)
      } else if (typeof value !== 'string' && !Number.isFinite(value)) {
        throw new Error(`${path} needs text or a finite number for ${key}.`)
      }
    }
  }

  const project = await readFile('project.json')
  if (project?.format !== 1) throw new Error('The format in project.json must be 1.')
  checkName(project, 'project.json')
  checkList(project.scenes, 'scenes')
  checkList(project.actors, 'actors')
  if (!project.scenes.length) throw new Error('project.json needs at least one scene.')
  if (!project.scenes.includes(project.firstScene)) {
    throw new Error('In project.json, firstScene must name a file listed in scenes.')
  }

  const items = []
  for (const id of project.scenes) {
    const path = `scenes/${id}.json`
    const scene = await readFile(path)
    checkName(scene, path)
    if (!Array.isArray(scene.actors)) throw new Error(`${path} needs an array of actors.`)
    const actors = scene.actors.map((actor, index) => {
      const where = `Actor ${index + 1} in ${path}`
      checkName(actor, where)
      const { name, main, values } = actor
      if (typeof main !== 'string' || !main) throw new Error(`${where} needs a main object name.`)
      if (!project.actors.includes(main)) throw new Error(`${where} refers to an unknown main object "${main}".`)
      checkValues(values, where)
      return { group: 'Actors', name, main, values: { X: 0, Y: 0, Z: 0, ...values } }
    })
    items.push({ group: 'Scenes', name: scene.name, values: {}, actors })
  }

  const firstScene = items[project.scenes.indexOf(project.firstScene)]
  for (const id of project.actors) {
    const path = `actors/${id}.json`
    const actor = await readFile(path)
    checkName(actor, path)
    const { name, values } = actor
    checkValues(values, path)
    for (const key of ['Width', 'Height', 'Color']) {
      if (!Object.hasOwn(values, key)) throw new Error(`${path} is missing ${key} in values.`)
    }
    items.push({ id, group: 'Gallery', name, values })
    // A placed Actor keeps only what differs from its main object.
    for (const reference of items.flatMap(item => item.actors || []).filter(placed => placed.main === id)) {
      for (const key of Object.keys(values)) {
        if (reference.values[key] === values[key]) delete reference.values[key]
      }
    }
  }
  return { name: project.name, firstScene, items }
}

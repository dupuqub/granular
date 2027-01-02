// Undo and redo for the open project's data: names, values, models, what is locked or hidden, logic, and which assets, main Actors, scenes and placed Actors there are.
// Whatever changes the data calls recordStep once the change is finished, so a whole drag is one step.
// Nothing here needs to know what kind of change it was.
const mostSteps = 200
let steps = []
let position = 0 // How many of the steps are done. The ones after it were undone.
let recorded = new Map() // The data after the last step, one entry for each item.

function sameValues(first, second) {
  const keys = Object.keys(first)
  return keys.length === Object.keys(second).length &&
    keys.every(key => Object.hasOwn(second, key) && first[key] === second[key])
}
function sameEntry(first, second) {
  return first.name === second.name && first.locked === second.locked && first.hidden === second.hidden && first.file === second.file && first.shape === second.shape && first.step === second.step && first.logic === second.logic && first.stepsPerSecond === second.stepsPerSecond && sameValues(first.values, second.values) &&
    sameValues(first.actors || [], second.actors || [])
}

// An item that hasn't changed keeps its entry, so a step only takes room for what it changed.
function currentData() {
  const data = new Map()
  // The project itself comes along for its logic. Its name isn't part of history.
  for (const item of [...project ? [project] : [], ...projectItems.flatMap(item => [item, ...item.actors || []])]) {
    const { name, locked, hidden, file, shape, step, logic, stepsPerSecond } = item
    const entry = { name, locked, hidden, file, shape, step, logic, stepsPerSecond, values: { ...item.values }, actors: item.actors && [...item.actors] }
    const before = recorded.get(item)
    data.set(item, before && sameEntry(before, entry) ? before : entry)
  }
  return data
}

function startHistory() {
  steps = []
  position = 0
  recorded = new Map()
  recorded = currentData()
}

// Item is what the change was about. Undo and redo select it.
function recordStep(item) {
  const data = currentData()
  if (data.size === recorded.size && [...data].every(([item, entry]) => recorded.get(item) === entry)) return
  steps.splice(position, Infinity, { before: recorded, after: data, item })
  if (steps.length > mostSteps) steps.shift()
  position = steps.length
  recorded = data
}

// Puts the data back and returns { item }, the one to select if any, or null when there is nothing to undo or redo.
function moveInHistory(direction) {
  const step = steps[direction < 0 ? position - 1 : position]
  if (!step) return null
  position += direction
  recorded = direction < 0 ? step.before : step.after
  for (const [item, { name, locked, hidden, file, shape, step, logic, stepsPerSecond, values, actors }] of recorded) {
    if (item === project) {
      Object.assign(project, { logic, stepsPerSecond })
      continue
    }
    item.name = name
    if (item.main) Object.assign(item, { locked, hidden })
    if (shape) Object.assign(item, { file, shape })
    item.values = { ...values }
    if (actors) Object.assign(item, { actors: [...actors], step })
  }
  // The list itself stays the same one, because the project holds it too.
  projectItems.splice(0, Infinity, ...[...recorded.keys()].filter(item => item !== project && !item.main))
  if (recorded.has(step.item) || boxOf(step.item?.box)) return { item: step.item }

  // An Actor that is out of its scene now leaves the scene as what changed.
  const other = direction < 0 ? step.after : step.before
  const scene = [...other].find(([, entry]) => entry.actors?.includes(step.item))?.[0]
  return { item: recorded.has(scene) ? scene : null }
}

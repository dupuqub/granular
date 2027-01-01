// Undo and redo for the open project's data: names, values, main Actors, and which Actors each scene has.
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
  return first.name === second.name && sameValues(first.values, second.values) &&
    sameValues(first.actors || [], second.actors || [])
}

// An item that hasn't changed keeps its entry, so a step only takes room for what it changed.
function currentData() {
  const data = new Map()
  for (const item of projectItems.flatMap(item => [item, ...item.actors || []])) {
    const entry = { name: item.name, values: { ...item.values }, actors: item.actors && [...item.actors] }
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

// Puts the data back and returns the item to select, or null when there is nothing to undo or redo.
function moveInHistory(direction) {
  const step = steps[direction < 0 ? position - 1 : position]
  if (!step) return null
  position += direction
  recorded = direction < 0 ? step.before : step.after
  for (const [item, { name, values, actors }] of recorded) {
    item.name = name
    item.values = { ...values }
    if (actors) item.actors = [...actors]
  }
  // The list itself stays the same one, because the project holds it too.
  projectItems.splice(0, Infinity, ...[...recorded.keys()].filter(item => !item.main))
  if (recorded.has(step.item)) return step.item

  // The Actor is out of its scene now, so the scene is what changed.
  const other = direction < 0 ? step.after : step.before
  return [...other].find(([, entry]) => entry.actors?.includes(step.item))[0]
}

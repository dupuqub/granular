// A reference names its main object and keeps only the values that are its own.
// Any value it doesn't have comes from the main object, so changing that changes every reference.
function mainOf(item) {
  return projectItems.find(other => other.id && other.id === item.main)
}
// A placed Actor has its main object's name, unless it was given one of its own. Its ID tells it from the others.
function nameOf(item) {
  return item.name ?? mainOf(item).name
}
function fullName(item) {
  return item.main ? `${nameOf(item)} ${item.placedId}` : item.name
}
// Everyone an Actor gets values from, the nearest last. Only its main Actor for now, and a list because there may be more.
const sourcesOf = item => [mainOf(item)].filter(Boolean)
const sourceOf = (item, key) => sourcesOf(item).findLast(source => Object.hasOwn(source.values, key))
function valuesOf(item) {
  return Object.assign({}, ...sourcesOf(item).map(source => source.values), item.values)
}
// Each variable belongs to who it was made on. Made on a main Actor, every placed one has it, with a value of its own. Made on a
// placed one, only that one has it. What no source has is the Actor's own, so nobody may take a name that another one uses.
function variablesOf(item) {
  return Object.keys(valuesOf(item)).filter(isVariable).map(name => ({ name, from: sourceOf(item, name) || item }))
}
// An instance variable. In a game, each Actor knows the names of its own.
const ownVariables = actor => actor.own || variablesOf(actor).filter(({ from }) => from === actor).map(({ name }) => name)
const isOwn = (actor, key) => isVariable(key) && (actor.own ? actor.own.includes(key) : !sourceOf(actor, key))
// Who would have two variables with one name if owner got this one: { item, name }. Paths don't tell capitals apart.
function whoHas(owner, name, except) {
  for (const item of [owner, ...owner.id ? referencesTo(owner) : []]) {
    const same = variablesOf(item).find(other => other.name !== except && other.name.toLowerCase() === name.toLowerCase())
    if (same) return { item, name: same.name }
  }
}
const sceneWith = actor => projectItems.find(item => item.actors?.includes(actor))
function referencesTo(main) {
  return projectItems.flatMap(item => item.actors || []).filter(actor => actor.main === main.id)
}
// Only a value that isn't the source's is kept. One that matches it again follows it again.
function setValue(item, key, value) {
  if (matchesSource(item, key, value)) delete item.values[key]
  else item.values[key] = value
}
function matchesSource(item, key, value) {
  const source = sourceOf(item, key)?.values
  return !!source && source[key] === value
}
function differsFromSource(item, key) {
  const source = sourceOf(item, key)?.values
  return !!source && Object.hasOwn(item.values, key) && item.values[key] !== source[key]
}
// After a main object's value changes, references that already had the new value follow it from now on.
function followWhereEqual(main, key) {
  for (const reference of referencesTo(main)) {
    if (matchesSource(reference, key, reference.values[key])) delete reference.values[key]
  }
}
// The colors that the project's primitives and lights have, each one once.
function colorsInUse() {
  const colors = projectItems.flatMap(item => [item, ...item.actors || []]).map(item => item.values.color)
  return [...new Set(colors.filter(Boolean))]
}
// A variable's new name, in the Actor it belongs to and everything made from that. Without a name it goes.
function renameValue(owner, from, to) {
  for (const item of [owner, ...owner.id ? referencesTo(owner) : []]) {
    const entries = Object.entries(item.values).map(([key, value]) => [key === from ? to : key, value])
    item.values = Object.fromEntries(entries.filter(([key]) => key))
  }
}
// What rendering and picking read: one complete shape in its place, whoever owns each value.
function placementFrom(item) {
  const values = valuesOf(item)
  const [position, rotation, scale] = vectors.map(name => axisNames.map(axis => values[`${name}.${axis}`] ?? (name === 'scale' ? 1 : 0)))
  const { file, shape } = mainOf(item) || item
  if (lights[file]) {
    const { color, strength, angle } = values
    return { ...placeShape(shape, position, rotation, scale), resize: [], light: { kind: file, color, strength, angle }, clearance: lightClearance }
  }
  if (cameras[file]) {
    const { fov, flat } = values
    return { ...placeShape(shape, position, rotation, scale), resize: [], lens: { fov, flat, height: values['size.height'] }, clearance: lightClearance }
  }
  const primitive = primitives[file]
  if (!primitive) {
    const resize = axisNames.map((axis, i) => ({ key: `scale.${axis}`, value: scale[i], reach: scaleReach(shape, i) || .5 }))
    return { ...placeShape(shape, position, rotation, scale), resize }
  }
  const sizes = Object.fromEntries(Object.entries(primitive.sizes).map(([name, start]) => [name, values[`size.${name}`] ?? start]))
  const sized = sizedPrimitive(file, sizes)
  const resize = primitive.resize.map(name => name && { key: `size.${name}`, value: sizes[name], reach: name === 'radius' ? 1 : .5 })
  return { ...placeShape(paintedShape(sized.shape, values.color ?? plainGray), position, rotation, sized.scale), resize }
}
// A capsule's height includes its two round ends, so a finished change never leaves it shorter than them, nor any made from it.
function fitSizes(item) {
  if ((mainOf(item) || item).file !== 'capsule') return
  for (const one of [item, ...item.id ? referencesTo(item) : []]) {
    const values = valuesOf(one)
    const least = Number((2 * values['size.radius']).toPrecision(12))
    if (values['size.height'] < least) setValue(one, 'size.height', least)
  }
}
// Another model for a main object, or none. Its references change with it.
// A primitive has sizes and a color, and a file has a scale, so values that the new one doesn't have go. Variables stay.
function giveModel(main, asset) {
  Object.assign(main, { file: asset?.file, shape: asset?.shape || emptyShape })
  const start = startingValues(main.file)
  for (const key of Object.keys(start)) start[key] = main.values[key] ?? start[key]
  for (const key of Object.keys(main.values).filter(isVariable)) start[key] = main.values[key]
  main.values = start
  for (const { values } of referencesTo(main)) {
    for (const key of Object.keys(values)) if (!key.startsWith('position.') && !isVariable(key) && !Object.hasOwn(start, key)) delete values[key]
  }
}

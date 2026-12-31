// A reference names its main object and keeps only the values that are its own.
// Any value it doesn't have comes from the main object, so changing that changes every reference.
function mainOf(item) {
  return projectItems.find(other => other.id && other.id === item.main)
}
function valuesOf(item) {
  return { ...mainOf(item)?.values, ...item.values }
}
function referencesTo(main) {
  return projectItems.flatMap(item => item.actors || []).filter(actor => actor.main === main.id)
}
// Only a value that isn't the source's is kept. One that matches it again follows it again.
function setValue(item, key, value) {
  if (matchesSource(item, key, value)) delete item.values[key]
  else item.values[key] = value
}
function matchesSource(item, key, value) {
  const source = mainOf(item)?.values
  return !!source && Object.hasOwn(source, key) && source[key] === value
}
function differsFromSource(item, key) {
  const source = mainOf(item)?.values
  return !!source && Object.hasOwn(source, key) && Object.hasOwn(item.values, key) && item.values[key] !== source[key]
}
// After a main object's value changes, references that already had the new value follow it from now on.
function followWhereEqual(main, key) {
  for (const reference of referencesTo(main)) {
    if (matchesSource(reference, key, reference.values[key])) delete reference.values[key]
  }
}
// What rendering reads, and what collision will read: one complete plane, whoever owns each value.
function planeFrom(item) {
  const { X = 0, Y = 0, Z = 0, Width, Height, Color } = valuesOf(item)
  return { name: item.name, x: X, y: Y, z: Z, width: Width, height: Height, color: Color }
}

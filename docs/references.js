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
// The references that would change if this value of the main object changed.
function followersOf(main, key) {
  return referencesTo(main).filter(actor => !Object.hasOwn(actor.values, key))
}
// What rendering reads, and what collision will read: one complete plane, whoever owns each value.
function planeFrom(item) {
  const { X = 0, Y = 0, Z = 0, Width, Height, Color } = valuesOf(item)
  return { name: item.name, x: X, y: Y, z: Z, width: Width, height: Height, color: Color }
}

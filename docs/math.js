// Small calculations in a block's value, such as Floor.size.width / 2. They are data that this file reads and works out itself,
// so nothing an author types ever runs as code. It doesn't know what a path means.
//
// A calculation is the list of what was typed: numbers, paths, and the signs + - * / ( ). One number or one path alone is that
// number or path, without a list. Functions such as min would be one more kind of thing in the list, read where a value can start.
const mathSigns = '+-*/()'
const typedSigns = { '×': '*', '÷': '/', '−': '-' }
const isMath = value => Array.isArray(value)
const partsOfMath = value => isMath(value) ? value : [value]
const pathsIn = value => partsOfMath(value).filter(isPath)

// Splits what was typed into { part, start, end }. PathAt(start) returns the path that is written there, as { path, end }, or
// fails with what is wrong.
function readParts(text, pathAt) {
  const parts = []
  let start = 0
  while (start < text.length) {
    const letter = typedSigns[text[start]] || text[start]
    const number = /^(\d+\.?\d*|\.\d+)(e[-+]?\d+)?(?![\p{L}\p{N}_.])/iu.exec(text.slice(start))
    let part
    let end = start + 1
    if (/\s/.test(letter)) {
      start = end
      continue
    }
    if (mathSigns.includes(letter)) part = letter
    else if (number) {
      part = Number(number[0])
      end = start + number[0].length
    } else if (/[\d.]/.test(letter) && !/^[\d.]*[\p{L}_]/u.test(text.slice(start))) throw new Error(`${/^[\d.]+/.exec(text.slice(start))[0]} is no number.`)
    else ({ path: part, end } = pathAt(start))
    parts.push({ part, start, end })
    start = end
  }
  return parts
}

// What to work out, and in which order: a number, a path, or { sign, of } with one or two of these. Fails when it isn't whole.
const mathTrees = new WeakMap() // A calculation never changes in place.
function mathTree(parts) {
  if (mathTrees.has(parts)) return mathTrees.get(parts)
  let at = 0
  const isSign = part => typeof part === 'string'
  function one() {
    const part = parts[at++]
    if (part === '-' || part === '+') return { sign: part, of: [one()] }
    if (part === '(') {
      const inside = sum()
      if (parts[at++] !== ')') throw new Error('A ( has no ).')
      return inside
    }
    if (part === undefined || isSign(part)) throw new Error(at > 1 ? `Something is missing after ${parts[at - 2]}.` : `Something is missing before ${part}.`)
    return part
  }
  function chain(signs, next) {
    let left = next()
    while (signs.includes(parts[at]) && isSign(parts[at])) left = { sign: parts[at++], of: [left, next()] }
    return left
  }
  const product = () => chain(['*', '/'], one)
  const sum = () => chain(['+', '-'], product)
  const tree = sum()
  if (parts[at] === ')') throw new Error('A ) has no (.')
  if (at < parts.length) throw new Error('There is no + - * or / between two values.')
  mathTrees.set(parts, tree)
  return tree
}

// What was typed as a value to keep. Fails with what is wrong.
function readMath(text, pathAt) {
  const parts = readParts(text, pathAt).map(({ part }) => part)
  if (!parts.length) throw new Error('A value is missing.')
  const tree = mathTree(parts)
  if (parts.length === 1) return parts[0]
  // A number with its sign is a number.
  return parts.length === 2 && typeof tree.of[0] === 'number' ? tree.sign === '-' ? -tree.of[0] : tree.of[0] : parts
}

// The result, or nothing when a path has no value or something is divided by zero, which wrong is told about.
function workOut(value, readPath, wrong) {
  function run(tree) {
    if (typeof tree === 'number') return tree
    if (!tree.sign) return readPath(tree)
    const [a, b] = tree.of.map(run)
    if (a === undefined || tree.of.length > 1 && b === undefined) return undefined
    if (tree.of.length === 1) return tree.sign === '-' ? -a : a
    if (tree.sign === '/' && b === 0) return void wrong('It divides by 0.')
    return { '+': a + b, '-': a - b, '*': a * b, '/': a / b }[tree.sign]
  }
  return run(mathTree(value))
}

// As it was typed, with the same spaces everywhere, in pieces: { part, text }. Text has the spaces beside a sign.
function sayParts(value, sayPath) {
  return partsOfMath(value).map((part, i, parts) => {
    if (typeof part === 'number') return { part, text: String(part) }
    if (isPath(part)) return { part, text: sayPath(part) }
    const between = !'()'.includes(part) && i > 0 && (typeof parts[i - 1] !== 'string' || parts[i - 1] === ')')
    return { part, text: between ? ` ${part} ` : part }
  })
}
const sayMath = (value, sayPath) => sayParts(value, sayPath).map(({ text }) => text).join('')

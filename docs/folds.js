// The one way to fold a list in Project: a heading with an arrow, and what is under it.
const keptFolds = rememberedByProject('granular-folds')
let folded = new Set() // A scene, or the name of a heading, such as Actors/Lights.
let folds = new Map()

const foldName = key => key.actors ? `Scenes/${key.fileName}` : key

function loadFolds({ savedId, items }) {
  const kept = keptFolds.of(savedId)
  const names = new Set(Array.isArray(kept) ? kept.filter(name => typeof name === 'string') : [])
  folds = new Map()
  folded = new Set([...names].filter(name => !name.startsWith('Scenes/')))
  for (const item of items) if (item.actors && names.has(foldName(item))) folded.add(item)
}

function writeFolds() {
  if (!project?.savedId) return
  const names = [...folded].filter(key => !key.actors || projectItems.includes(key)).map(foldName)
  keptFolds.keep(project.savedId, names)
}

function setFolded(key, on) {
  if (folded.has(key) === on) return
  if (on) folded.add(key)
  else folded.delete(key)
  folds.get(key)?.show()
  writeFolds()
}

// The title is text, or a button that does something else. Then only the arrow folds.
function createFold(key, title) {
  const root = element('div', '')
  const head = element('div', '')
  const body = element('div', '')
  const arrow = element('button', '')
  head.className = 'fold-head'
  arrow.className = 'fold-arrow'
  arrow.innerHTML = '<svg aria-hidden="true" viewBox="0 0 24 24"><path d="m6 9 6 6 6-6"/></svg>'
  head.append(arrow)
  if (typeof title === 'string') arrow.append(title)
  else head.append(title)
  root.append(head, body)

  function show() {
    body.hidden = folded.has(key)
    arrow.setAttribute('aria-expanded', !body.hidden)
  }
  arrow.onclick = () => setFolded(key, !folded.has(key))
  head.addEventListener('keydown', event => {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return
    event.preventDefault()
    setFolded(key, event.key === 'ArrowLeft')
  })
  const fold = { root, body, arrow, show }
  folds.set(key, fold)
  show()
  return fold
}

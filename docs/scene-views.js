// Where the author last looked at each scene from. It isn't part of the project, so looking around is nothing to save.
// This browser remembers it for saved projects, and the page for the others until they are saved.
const sceneViewsKey = 'granular-views'
let sceneViews = new Map()
let viewsWaiting = null

function readSceneViews() {
  try {
    return JSON.parse(localStorage.getItem(sceneViewsKey)) || {}
  } catch {
    return {} // Some browsers block storage.
  }
}

function keepSceneViews(change) {
  const all = readSceneViews()
  change(all)
  try {
    localStorage.setItem(sceneViewsKey, JSON.stringify(all))
  } catch {}
}

function loadSceneViews({ savedId, items }) {
  const kept = savedId && readSceneViews()[savedId] || {}
  const isView = view => view && [view.depth, view.yaw, view.pitch, view.zoom, ...[0, 1, 2].map(i => view.look?.[i])].every(Number.isFinite) && view.zoom > 0
  sceneViews = new Map(items.filter(item => item.actors && isView(kept[item.fileName])).map(scene => [scene, kept[scene.fileName]]))
}

// Only scenes that the project still has are written, so deleted ones go.
function writeSceneViews() {
  clearTimeout(viewsWaiting)
  viewsWaiting = null
  if (!project?.savedId) return
  const views = projectItems.filter(item => sceneViews.has(item)).map(scene => [scene.fileName, sceneViews.get(scene)])
  keepSceneViews(all => { all[project.savedId] = Object.fromEntries(views) })
}

// A view changes many times a second while it moves, and writing once after that is enough.
function rememberSceneView(scene, view) {
  sceneViews.set(scene, view)
  clearTimeout(viewsWaiting)
  viewsWaiting = setTimeout(writeSceneViews, 300)
}
window.addEventListener('pagehide', () => { if (viewsWaiting) writeSceneViews() })

function forgetSceneViews(id) {
  keepSceneViews(all => { delete all[id] })
}

// Models shows every model of the project in a box. Opening one shows its model alone, to look around.
// Browsers limit how many WebGL pictures can exist at once, so one hidden picture draws every box in turn.
function createAssetsView({ choose, changed, depthChanged }) {
  const root = document.createElement('div')
  root.className = 'assets'
  const shelf = document.createElement('div')
  shelf.className = 'assets-cards'
  const stand = { actors: [] } // The open model, on its own. Empty while the boxes show.
  const stage = createSceneView(stand, { select() {}, changed() {}, depthChanged, depth: 1, lit: true })
  const back = document.createElement('button')
  back.textContent = '← Models'
  back.onclick = () => {
    const [model] = stand.actors
    open(null)
    cards.get(model)?.card.focus()
  }
  const wireframe = document.createElement('button')
  wireframe.textContent = 'Wireframe'
  wireframe.setAttribute('aria-pressed', false)
  wireframe.onclick = () => {
    const on = wireframe.getAttribute('aria-pressed') !== 'true'
    wireframe.setAttribute('aria-pressed', on)
    stage.setWireframe(on)
  }
  const tools = document.createElement('div')
  tools.className = 'assets-tools'
  tools.append(back, wireframe)
  stage.root.append(tools)
  root.append(shelf, stage.root)

  const painter = document.createElement('canvas')
  painter.hidden = true
  root.append(painter)
  const draw = createRenderer(painter)

  const wholeTurn = 24000 // Milliseconds.
  const onScreen = new Set()
  let frame = 0
  let drawnAt = 0

  // Fits the cylinder that the model sweeps as it turns, so it stays inside its box and doesn't pulse.
  function fitTurning({ shape, matrix, corners }, aspect) {
    const [x, y, z] = [0, 1, 2].map(axis => corners.map(corner => corner[axis]))
    const [middleX, middleZ] = [x, z].map(values => (Math.min(...values) + Math.max(...values)) / 2)
    let reach = 0
    for (const { positions } of shape.parts) {
      for (let index = 0; index < positions.length; index += 3) {
        const point = shapePoint(matrix, positions[index], positions[index + 1], positions[index + 2])
        reach = Math.max(reach, Math.hypot(point[0] - middleX, point[2] - middleZ))
      }
    }
    const ring = Array.from({ length: 24 }, (_, index) => {
      const angle = index * Math.PI / 12
      return [middleX + reach * Math.cos(angle), middleZ + reach * Math.sin(angle)]
    })
    const swept = ring.flatMap(([across, deep]) => [Math.min(...y), Math.max(...y)].map(height => [across, height, deep]))
    return fitView({ depth: 1, pitch: .25, yaw: 0 }, aspect, [{ corners: swept }])
  }

  function turnBoxes(time) {
    frame = 0
    if (!onScreen.size) return
    frame = requestAnimationFrame(turnBoxes)
    if (time - drawnAt < 30) return
    drawnAt = time
    for (const drawCard of onScreen) drawCard()
  }

  function startTurning() {
    if (!frame) frame = requestAnimationFrame(turnBoxes)
  }

  // Boxes scrolled away, behind another tab or behind an open model aren't on screen, so nothing draws them.
  const watcher = new IntersectionObserver(entries => {
    for (const { target, isIntersecting } of entries) {
      const drawCard = drawers.get(target)
      if (isIntersecting && target.isConnected) onScreen.add(drawCard)
      else onScreen.delete(drawCard)
    }
    startTurning()
  })

  const cards = new Map()
  const drawers = new WeakMap()

  function addCard(model) {
    const card = document.createElement('button')
    card.innerHTML = '<canvas></canvas><strong></strong><span></span>'
    card.onclick = () => {
      choose(model)
      open(model)
      back.focus()
    }
    shelf.append(card)
    const canvas = card.querySelector('canvas')
    const picture = canvas.getContext('2d')
    let placement = null
    let fit = null
    let fitted = ''

    function prepare() {
      const { clientWidth: width, clientHeight: height } = canvas
      if (!draw || !width || !height) return
      const now = `${width} ${height}`
      if (now === fitted) return
      fitted = now
      placement = placementFrom(model)
      fit = fitTurning(placement, width / height)
      drawCard()
    }

    function drawCard() {
      const { clientWidth: width, clientHeight: height } = canvas
      if (!fit || !width || !height) return
      const yaw = performance.now() % wholeTurn / wholeTurn * 2 * Math.PI
      draw([placement], { depth: 1, pitch: .25, yaw, ...fit }, null, { bounds: { width, height }, lit: true })
      if (canvas.width !== painter.width) canvas.width = painter.width
      if (canvas.height !== painter.height) canvas.height = painter.height
      picture.drawImage(painter, 0, 0)
    }
    new ResizeObserver(prepare).observe(canvas)
    drawers.set(canvas, drawCard)
    watcher.observe(canvas)
    cards.set(model, { card, canvas, prepare, drawCard })
  }

  function removeCard(model) {
    const { card, canvas, drawCard } = cards.get(model)
    watcher.unobserve(canvas)
    onScreen.delete(drawCard)
    card.remove()
    cards.delete(model)
  }

  // One box for each model of the project, in the same order.
  function matchCards() {
    const models = projectItems.filter(isAsset)
    for (const model of [...cards.keys()]) if (!models.includes(model)) removeCard(model)
    for (const [index, model] of models.entries()) {
      if (!cards.has(model)) addCard(model)
      const { card } = cards.get(model)
      if (shelf.children[index] !== card) shelf.insertBefore(card, shelf.children[index])
    }
    if (stand.actors.length && !cards.has(stand.actors[0])) {
      show()
      depthChanged()
    }
  }

  function show(model) {
    if (model === stand.actors[0]) return
    stand.actors = model ? [model] : []
    stage.startOver()
  }

  // Without a model, all the boxes show again.
  function open(model) {
    show(model || undefined)
    changed()
  }

  // While a model is open, choosing another one shows that one. Anything else leaves it there.
  function refresh(selected) {
    matchCards()
    if (stand.actors.length && cards.has(selected)) show(selected)
    const isOpen = stand.actors.length > 0
    shelf.hidden = isOpen
    stage.root.hidden = !isOpen
    stage.refresh(null)
    for (const [model, { card, prepare }] of cards) {
      card.setAttribute('aria-pressed', model === selected)
      card.querySelector('strong').textContent = model.name
      const total = projectItems.filter(item => item.id && item.file === model.file).length
      const count = card.querySelector('span')
      count.innerHTML = '<svg aria-hidden="true"><use href="#shared"/></svg>'
      count.append(total)
      count.title = total === 1 ? 'Used by 1 Actor' : `Used by ${total} Actors`
      count.setAttribute('aria-label', count.title)
      prepare()
    }
  }
  return {
    root, refresh, open,
    shown: () => stand.actors[0],
    title: () => ['Models', ...stand.actors.map(asset => asset.name)].join(' / '),
    showAll: () => stand.actors.length && stage.showAll(),
    resetView: () => stand.actors.length && stage.resetView(),
    isLost: () => stage.isLost() || !!draw?.isLost(),
    setDepth: stage.setDepth,
    getDepth: () => stand.actors.length ? stage.getDepth() : null
  }
}

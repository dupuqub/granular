// The Gallery shows every main object in a box. Opening one shows its model alone, to look around.
// Browsers limit how many WebGL pictures can exist at once, so one hidden picture draws every box in turn.
function createGalleryView(mains, { choose, changed, depthChanged }) {
  const root = document.createElement('div')
  root.className = 'gallery'
  const shelf = document.createElement('div')
  shelf.className = 'gallery-cards'
  const stand = { actors: [] } // The open main object, on its own. Empty while the boxes show.
  const model = createSceneView(stand, { select() {}, changed() {}, depthChanged, depth: 1, lit: true })
  const back = document.createElement('button')
  back.textContent = '← Gallery'
  back.onclick = () => {
    const [main] = stand.actors
    open(null)
    cards.find(card => card.main === main).card.focus()
  }
  const wireframe = document.createElement('button')
  wireframe.textContent = 'Wireframe'
  wireframe.setAttribute('aria-pressed', false)
  wireframe.onclick = () => {
    const on = wireframe.getAttribute('aria-pressed') !== 'true'
    wireframe.setAttribute('aria-pressed', on)
    model.setWireframe(on)
  }
  const tools = document.createElement('div')
  tools.className = 'gallery-tools'
  tools.append(back, wireframe)
  model.root.append(tools)
  root.append(shelf, model.root)

  const painter = document.createElement('canvas')
  painter.hidden = true
  root.append(painter)
  const draw = createRenderer(painter)

  const wholeTurn = 24000 // Milliseconds.
  const still = matchMedia('(prefers-reduced-motion: reduce)')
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
    if (still.matches || !onScreen.size) return
    frame = requestAnimationFrame(turnBoxes)
    if (time - drawnAt < 30) return
    drawnAt = time
    for (const drawCard of onScreen) drawCard()
  }

  function startTurning() {
    if (!frame) frame = requestAnimationFrame(turnBoxes)
  }
  still.addEventListener('change', () => {
    for (const drawCard of onScreen) drawCard()
    startTurning()
  })

  // Boxes scrolled away, behind another tab or behind an open model aren't on screen, so nothing draws them.
  const watcher = new IntersectionObserver(entries => {
    for (const { target, isIntersecting } of entries) {
      const { drawCard } = cards.find(({ canvas }) => canvas === target)
      if (isIntersecting) onScreen.add(drawCard)
      else onScreen.delete(drawCard)
    }
    startTurning()
  })

  const cards = mains.map(main => {
    const card = document.createElement('button')
    card.innerHTML = '<canvas></canvas><strong></strong><span></span>'
    card.onclick = () => {
      choose(main)
      open(main)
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
      const now = JSON.stringify([main.values, width, height])
      if (now === fitted) return
      fitted = now
      placement = placementFrom(main)
      fit = fitTurning(placement, width / height)
      drawCard()
    }

    function drawCard() {
      const { clientWidth: width, clientHeight: height } = canvas
      if (!fit || !width || !height) return
      const yaw = still.matches ? -.6 : performance.now() % wholeTurn / wholeTurn * 2 * Math.PI
      draw([placement], { depth: 1, pitch: .25, yaw, ...fit }, null, { bounds: { width, height }, lit: true })
      if (canvas.width !== painter.width) canvas.width = painter.width
      if (canvas.height !== painter.height) canvas.height = painter.height
      picture.drawImage(painter, 0, 0)
    }
    new ResizeObserver(prepare).observe(canvas)
    return { main, card, canvas, prepare, drawCard }
  })
  for (const { canvas } of cards) watcher.observe(canvas)

  function show(main) {
    if (main === stand.actors[0]) return
    stand.actors = main ? [main] : []
    model.startOver()
  }

  // Without a main object, all the boxes show again.
  function open(main) {
    show(main || undefined)
    changed()
  }

  // While a model is open, choosing another main object shows that one. Anything else leaves it there.
  function refresh(selected) {
    if (stand.actors.length && mains.includes(selected)) show(selected)
    const isOpen = stand.actors.length > 0
    shelf.hidden = isOpen
    model.root.hidden = !isOpen
    model.refresh(null)
    for (const { main, card, prepare } of cards) {
      card.setAttribute('aria-pressed', main === selected)
      card.querySelector('strong').textContent = main.name
      const total = referencesTo(main).length
      const count = card.querySelector('span')
      count.innerHTML = '<svg aria-hidden="true"><use href="#shared"/></svg>'
      count.append(total)
      count.title = total + ' references'
      count.setAttribute('aria-label', count.title)
      prepare()
    }
  }
  return {
    root, refresh, open,
    title: () => ['Gallery', ...stand.actors.map(main => main.name)].join(' / '),
    showAll: () => stand.actors.length && model.showAll(),
    setDepth: model.setDepth,
    getDepth: () => stand.actors.length ? model.getDepth() : null
  }
}

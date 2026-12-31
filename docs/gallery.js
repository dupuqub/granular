// The Gallery shows every main object in a box. Opening one shows its model alone, to look around.
// Each card has its own small WebGL picture. Browsers limit how many can exist at once,
// so a gallery with many objects will need to share one.
function createGalleryView(mains, { choose, changed, depthChanged }) {
  const root = document.createElement('div')
  root.className = 'gallery'
  const shelf = document.createElement('div')
  shelf.className = 'gallery-cards'
  const stand = { actors: [] } // The open main object, on its own. Empty while the boxes show.
  const model = createSceneView(stand, { select() {}, changed() {}, depthChanged, depth: 1 })
  const back = document.createElement('button')
  back.className = 'gallery-back'
  back.textContent = '← Gallery'
  back.onclick = () => {
    const [main] = stand.actors
    open(null)
    cards.find(card => card.main === main).card.focus()
  }
  model.root.append(back)
  root.append(shelf, model.root)

  // Cards share one scale, so sizes compare. Something far too big or small for it fills its card instead.
  function cardView(placement, canvas) {
    const front = { depth: 0, yaw: 0, pitch: 0 }
    const { look, zoom } = fitView(front, canvas.clientWidth / canvas.clientHeight, [placement])
    return { ...front, look, zoom: zoom < 1 || zoom > 2 ? zoom : 1 }
  }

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
    const draw = createRenderer(canvas)
    function drawCard() {
      if (!draw || !canvas.clientWidth) return
      const placement = placementFrom(main)
      draw([placement], cardView(placement, canvas), null)
    }
    new ResizeObserver(drawCard).observe(canvas)
    return { main, card, drawCard }
  })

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
    for (const { main, card, drawCard } of cards) {
      card.setAttribute('aria-pressed', main === selected)
      card.querySelector('strong').textContent = main.name
      const total = referencesTo(main).length
      const count = card.querySelector('span')
      count.innerHTML = '<svg aria-hidden="true"><use href="#shared"/></svg>'
      count.append(total)
      count.title = total + ' references'
      count.setAttribute('aria-label', count.title)
      drawCard()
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

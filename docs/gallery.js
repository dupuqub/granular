// The Gallery shows every main object as a card, and the chosen one's model to look around.
// Each card has its own small WebGL picture. Browsers limit how many can exist at once,
// so a gallery with many objects will need to share one.
function createGalleryView(mains, { choose, depthChanged }) {
  const root = document.createElement('div')
  root.className = 'gallery'
  const shelf = document.createElement('div')
  shelf.className = 'gallery-cards'
  const stand = { actors: [] } // The chosen main object, on its own.
  const model = createSceneView(stand, { select() {}, changed() {}, depthChanged, depth: 1 })
  root.append(model.root, shelf)

  // Cards share one scale, so sizes compare. Something far too big or small for it fills its card instead.
  function cardView(placement, canvas) {
    const front = { depth: 0, yaw: 0, pitch: 0 }
    const { look, zoom } = fitView(front, canvas.clientWidth / canvas.clientHeight, [placement])
    return { ...front, look, zoom: zoom < 1 || zoom > 2 ? zoom : 1 }
  }

  const cards = mains.map(main => {
    const card = document.createElement('button')
    card.innerHTML = '<canvas></canvas><strong></strong><span></span>'
    card.onclick = () => choose(main)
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

  // Choosing something outside the Gallery leaves the last model on show.
  function refresh(selected) {
    const chosen = mains.includes(selected) ? selected : stand.actors[0] || mains[0]
    if (chosen && chosen !== stand.actors[0]) {
      stand.actors = [chosen]
      model.startOver()
    }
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
  return { ...model, root, refresh }
}

// The same small mark shows, everywhere, that a value or an object is shared by references.
function sharedMark(meaning) {
  const mark = document.createElement('span')
  mark.className = 'shared'
  mark.title = meaning
  mark.setAttribute('role', 'img')
  mark.setAttribute('aria-label', meaning)
  mark.innerHTML = '<svg aria-hidden="true"><use href="#shared"/></svg>'
  return mark
}
// The Gallery shows every main object, drawn by the same renderer as the scenes.
// Each card has its own small WebGL picture. Browsers limit how many can exist at once,
// so a gallery with many objects will need to share one.
function createGalleryView(mains, choose) {
  const root = document.createElement('div')
  root.className = 'gallery'
  const cards = mains.map(main => {
    const card = document.createElement('button')
    card.innerHTML = '<canvas></canvas><strong></strong><span></span>'
    card.onclick = () => choose(main)
    root.append(card)
    const canvas = card.querySelector('canvas')
    const draw = createRenderer(canvas)
    function drawCard() {
      if (draw && canvas.clientWidth) draw([planeFrom(main)], { depth: 0, yaw: 0, pitch: 0 }, null)
    }
    new ResizeObserver(drawCard).observe(canvas)
    return { main, card, drawCard }
  })
  function refresh(selected) {
    for (const { main, card, drawCard } of cards) {
      card.setAttribute('aria-pressed', main === selected)
      card.querySelector('strong').textContent = main.name
      const total = referencesTo(main).length
      card.querySelector('span').replaceChildren(...(total ? [sharedMark(`${total} references`), total] : []))
      drawCard()
    }
  }
  return { root, refresh }
}

// Shows a scene's actors in Stage. This is the only place where render and collision meet:
// both receive the same planes, and neither sees the other's answer.
function createSceneView(scene) {
  const root = document.createElement('div')
  root.className = 'scene'
  root.innerHTML = `
    <div class="scene-bar">
      <button data-depth="0">Flat 2D</button>
      <button data-depth="1">Perspective</button>
      <span></span>
    </div>
    <div class="scene-picture"><canvas tabindex="0" aria-label="Planes in this scene"></canvas></div>
    <div class="scene-contact"><strong></strong><ul></ul></div>`
  const picture = root.querySelector('.scene-picture')
  const canvas = root.querySelector('canvas')
  const draw = createRenderer(canvas)
  if (!draw) picture.textContent = 'This browser has no WebGL 2, so the planes can’t be drawn.'

  const view = { depth: 0, yaw: -.6, pitch: .35 }
  let targetDepth = 0
  let queued = false
  let planes = []
  let outlined = null
  const labels = scene.actors.map(() => {
    const label = document.createElement('span')
    if (draw) picture.append(label)
    return label
  })

  function drawFrame() {
    queued = false
    if (!canvas.clientWidth) return
    const gap = targetDepth - view.depth
    view.depth = Math.abs(gap) < .005 ? targetDepth : view.depth + gap * .14
    const matrix = draw(planes, view, outlined)
    planes.forEach((plane, i) => {
      const corner = projectToCanvas(matrix, plane.x - plane.width / 2, plane.y + plane.height / 2, plane.z)
      labels[i].textContent = plane.name + ' · z ' + plane.z
      labels[i].hidden = !corner.visible
      labels[i].style.left = corner.left * 100 + '%'
      labels[i].style.top = corner.top * 100 + '%'
    })
    if (view.depth !== targetDepth) queueDraw()
  }
  function queueDraw() {
    if (!draw || queued) return
    queued = true
    requestAnimationFrame(drawFrame)
  }

  function showContact() {
    const pairs = checkAllPairs(planes)
    // Seen flat, z is invisible, so meeting in x and y is enough to look like contact.
    const looksLike = pairs.filter(pair => pair.x && pair.y)
    const contacts = pairs.filter(pair => pair.contact)
    root.querySelector('strong').textContent =
      `Pairs that look like contact in 2D: ${looksLike.length}. Pairs in contact: ${contacts.length}.`
    root.querySelector('ul').replaceChildren(...looksLike.map(({ a, b, contact }) => {
      const line = document.createElement('li')
      line.textContent = `${a.name} + ${b.name}: ` +
        (contact ? `contact, both at z ${a.z}` : `no contact, z ${a.z} and z ${b.z}`)
      line.classList.toggle('contact', contact)
      return line
    }))
  }

  const buttons = [...root.querySelectorAll('button')]
  function setDepth(depth) {
    targetDepth = depth
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) view.depth = depth
    for (const button of buttons) button.setAttribute('aria-pressed', Number(button.dataset.depth) === depth)
    root.querySelector('.scene-bar span').textContent = depth ? 'Drag or use arrow keys to look around' : 'Looking straight along z'
    queueDraw()
  }
  for (const button of buttons) button.onclick = () => setDepth(Number(button.dataset.depth))

  // The camera stays in front of the planes, so farthest-first drawing remains right.
  function turn(yaw, pitch) {
    if (!targetDepth) return
    const limit = angle => Math.max(-1.1, Math.min(1.1, angle))
    view.yaw = limit(view.yaw + yaw)
    view.pitch = limit(view.pitch + pitch)
    queueDraw()
  }
  canvas.onpointerdown = event => canvas.setPointerCapture(event.pointerId)
  canvas.onpointermove = event => {
    if (event.buttons) turn(event.movementX * .006, event.movementY * .006)
  }
  canvas.onkeydown = event => {
    const angles = { ArrowLeft: [-.1, 0], ArrowRight: [.1, 0], ArrowUp: [0, -.1], ArrowDown: [0, .1] }[event.key]
    if (!angles || !targetDepth) return
    event.preventDefault()
    turn(...angles)
  }
  new ResizeObserver(queueDraw).observe(picture)
  setDepth(0)

  // Call after an actor changes or another one is selected.
  function refresh(selected) {
    planes = scene.actors.map(({ name, values }) => (
      { name, x: values.X, y: values.Y, z: values.Z, width: values.Width, height: values.Height }
    ))
    outlined = planes[scene.actors.indexOf(selected)] || null
    showContact()
    queueDraw()
  }
  return { root, refresh }
}

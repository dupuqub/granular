// Shows a scene's actors in Stage, flat or in perspective.
function createSceneView(scene) {
  const root = document.createElement('div')
  root.className = 'scene'
  root.innerHTML = `
    <div class="scene-bar">
      <button data-depth="0">Flat 2D</button>
      <button data-depth="1" title="Drag the scene, or use the arrow keys on it, to look around">Perspective</button>
    </div>
    <div class="scene-picture"><canvas tabindex="0" aria-label="Scene view"></canvas></div>`
  const picture = root.querySelector('.scene-picture')
  const canvas = root.querySelector('canvas')
  const draw = createRenderer(canvas)
  if (!draw) picture.textContent = 'This browser has no WebGL 2, so the scene can’t be drawn.'

  const view = { depth: 0, yaw: -.6, pitch: .35 }
  let targetDepth = 0
  let queued = false
  let planes = []
  let outlined = null

  function drawFrame() {
    queued = false
    if (!canvas.clientWidth) return
    const gap = targetDepth - view.depth
    view.depth = Math.abs(gap) < .005 ? targetDepth : view.depth + gap * .14
    draw(planes, view, outlined)
    if (view.depth !== targetDepth) queueDraw()
  }
  function queueDraw() {
    if (!draw || queued) return
    queued = true
    requestAnimationFrame(drawFrame)
  }

  const buttons = [...root.querySelectorAll('button')]
  function setDepth(depth) {
    targetDepth = depth
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) view.depth = depth
    for (const button of buttons) button.setAttribute('aria-pressed', Number(button.dataset.depth) === depth)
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
    planes = scene.actors.map(planeFrom)
    outlined = planes[scene.actors.indexOf(selected)] || null
    queueDraw()
  }
  return { root, refresh }
}

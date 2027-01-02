// Shows a scene's actors in Stage. setDepth(0) is flat and setDepth(1) has perspective.
function createSceneView(scene, { select, changed, finished, remove, depthChanged, depth: firstDepth = 0, lit = false, lastView = null, viewChanged, leftCamera }) {
  const root = document.createElement('div')
  root.className = 'scene'
  root.innerHTML = `
    <div class="scene-picture">
      <canvas tabindex="0" aria-label="Scene view"></canvas>
      <canvas class="scene-arrows" aria-hidden="true"></canvas>
      <button class="scene-home" aria-label="Reset the view" title="Reset the view (Home)"><svg aria-hidden="true"><use href="#home"/></svg></button>
    </div>`
  const picture = root.querySelector('.scene-picture')
  const canvas = picture.querySelector('canvas')
  const overlay = picture.querySelector('.scene-arrows')
  const context = overlay.getContext('2d')
  const draw = createRenderer(canvas)
  const axes = createAxes({ turn, lookFrom })
  axes.root.classList.add('scene-axes')
  picture.append(axes.root)

  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)')
  const defaultTilt = { yaw: -.6, pitch: .35 }
  const view = { depth: firstDepth, ...defaultTilt, look: [0, 0, 0], zoom: 1, ...lastView }
  const quarterTurn = Math.PI / 2
  const directions = {
    front: { yaw: 0, pitch: 0, opposite: 'back' },
    back: { yaw: Math.PI, pitch: 0, opposite: 'front' },
    up: { yaw: 0, pitch: quarterTurn, opposite: 'down' },
    down: { yaw: 0, pitch: -quarterTurn, opposite: 'up' },
    right: { yaw: -quarterTurn, pitch: 0, opposite: 'left' }, // Where x grows.
    left: { yaw: quarterTurn, pitch: 0, opposite: 'right' }
  }

  let targetDepth = view.depth
  let glide = null
  let queued = false
  let placements = []
  let outlined = null
  let pointing = false
  let guest = null // An Actor on its way in, shown where it would land.
  let wireframe = false
  const little = document.createElement('canvas') // What the selected camera sees.
  let littleFor = '' // The size of the picture it was made for, until something in the scene changes.
  let through = null // The placed camera that this looks through. The view itself stays where it was.
  let inGame = false // A game has nothing to select.
  let frame = null
  let hot = null
  let drag = null
  let placed = !!lastView // Otherwise the first picture shows the whole scene.
  let told = '' // The view that viewChanged last heard about.
  let strayed = false // After moving, the next turn goes around what is now in the middle.
  let travel = null
  let zooming = null
  let pinch = null
  let lastClick = null
  const touches = new Map()

  function wrap(angle) {
    return Math.atan2(Math.sin(angle), Math.cos(angle))
  }

  function approach(value, target) {
    const gap = target - value
    if (reducedMotion.matches || Math.abs(gap) < .004) return target
    return value + gap * .16
  }

  function advanceView() {
    view.depth = approach(view.depth, targetDepth)
    // What is left from a camera.
    view.lens = approach(view.lens ?? 1, 1)
    view.roll = approach(view.roll ?? 0, 0)
    if (glide) {
      view.yaw = approach(view.yaw, glide.yaw)
      view.pitch = approach(view.pitch, glide.pitch)
      if (view.yaw === glide.yaw && view.pitch === glide.pitch) glide = null
    }
    if (travel) {
      const share = reducedMotion.matches ? 1 : .16
      view.look = view.look.map((value, axis) => value + (travel.look[axis] - value) * share)
      view.zoom *= (travel.zoom / view.zoom) ** share
      travel.steps -= 1
      if (share === 1 || !travel.steps) {
        view.look = travel.look
        view.zoom = travel.zoom
        travel = null
      }
    }
    if (zooming) {
      const step = reducedMotion.matches || Math.abs(zooming.left) < .002 ? zooming.left : zooming.left * .35
      zoomAt(zooming.point, Math.exp(step))
      zooming.left -= step
      if (!zooming.left) zooming = null
    }
    // During a depth transition the camera uses only part of the angle.
    // Wrapping it in the middle of the transition would jump across the picture.
    if (!glide && view.depth === 1) view.yaw = wrap(view.yaw)
  }

  function fitOverlay(width, height) {
    if (overlay.width !== canvas.width) overlay.width = canvas.width
    if (overlay.height !== canvas.height) overlay.height = canvas.height
    context.setTransform(overlay.width / width, 0, 0, overlay.height / height, 0, 0)
    context.clearRect(0, 0, width, height)
  }

  function drawFrame() {
    queued = false
    const { width, height } = canvas.getBoundingClientRect()
    if (!width || !height) return
    if (!placed && !through) {
      placed = true
      Object.assign(view, fitView(view, width / height, placements))
      told = JSON.stringify(view) // Nobody chose this one.
    }
    if (!through) advanceView()

    // Lights shine already while they are on their way in. Only their signs show where they are.
    const shown = guest ? [...placements, guest] : placements
    const solid = shown.filter(placement => !hasSign(placement) && (!inGame || placement.shape.parts.length))
    const marked = isThrough(outlined) ? null : outlined
    fitOverlay(width, height)
    // What a selected camera sees comes first, and its picture is kept before the next one takes its place.
    const looking = marked?.lens && showsSigns() && !pointing && solid.length
    const size = `${width} ${height} ${devicePixelRatio}`
    if (looking && (guest || littleFor !== size)) {
      draw(solid, cameraView(marked, width / height, placements), null, { lit, lighting: lightingFrom(shown) })
      keepLittle(little, canvas, width)
      littleFor = guest ? '' : size
    }
    const { camera } = draw(solid, seenView(), marked, { wireframe, lit, lighting: lightingFrom(shown), ...through ? {} : gridsFor(view.depth) })
    const parts = marked && !pointing && !marked.actor.locked ? arrowParts(marked, camera, hot) : []
    frame = { camera, outlined: marked, parts }

    drawArrows(context, parts) // Under the signs, so they never hide the icon of what they move.
    if (showsSigns()) {
      drawCameras(context, camera, shown, outlined, hot)
      drawLights(context, camera, shown, outlined, hot)
    }
    if (looking) drawLittle(context, little, width, height)
    axes.draw(camera)

    if (through) return
    if (view.depth !== targetDepth || view.lens !== 1 || view.roll || glide || travel || zooming) return queueDraw()
    const now = JSON.stringify(view)
    if (now === told) return
    told = now
    viewChanged?.(JSON.parse(now))
  }

  function queueDraw() {
    if (!draw || queued) return
    queued = true
    requestAnimationFrame(drawFrame)
  }

  // Through a camera the picture is what the game would show, without the editor's signs and grid.
  // The editor's view has them during a game too, so a camera or a light can be seen moving.
  const showsSigns = () => !through
  // While a game shows through its camera, the pointer, the wheel and the keys are the game's. Nothing here moves the view.
  const isGames = () => inGame && !!through
  const isThrough = placement => !!through && placement?.actor === through.actor
  const aspect = () => (canvas.clientWidth || 1) / (canvas.clientHeight || 1)
  const seenView = () => through ? cameraView(through, aspect(), placements) : view

  // The editor's view goes on from what the camera sees. The camera stays where it is.
  function leaveCamera() {
    if (!through) return
    const seen = seenView()
    const flat = !seen.lens && !seen.roll && facing(directions.front, seen)
    targetDepth = flat ? 0 : 1
    Object.assign(view, seen)
    if (flat) Object.assign(view, { depth: 0, lens: 1, zoom: seen.zoom * baseZoom(seen, aspect()) / baseZoom({ depth: 0 }, aspect()) })
    through = null
    placed = strayed = true
    glide = travel = zooming = null
    turnAroundMiddle()
    leftCamera?.()
  }

  function currentCamera() {
    return createCamera(seenView(), canvas.clientWidth || 1, canvas.clientHeight || 1)
  }

  function under(camera, point, among = placements) {
    const sign = frame && showsSigns() && signAt(among, camera, point)
    if (sign) return { placement: sign, forward: camera.forwardOf(sign.position), normal: null }
    return solidUnder(camera, point, among)
  }

  // What the pointer can take hold of. It goes through locked Actors, as if they weren't there.
  function freeUnder(camera, point) {
    return under(camera, point, placements.filter(({ actor }) => !actor.locked))
  }

  // Lights and cameras have nothing to touch, so only their signs count.
  function solidUnder(camera, point, among = placements) {
    return placementAt(camera, frame ? among.filter(placement => !hasSign(placement)) : [], point)
  }

  function turnAroundMiddle() {
    if (!strayed) return
    strayed = false
    const camera = currentCamera()
    const middle = { x: camera.width / 2, y: camera.height / 2 }
    lookAtDistance(view, camera, under(camera, middle).forward)
  }

  function panBy(across, down, forward) {
    panView(view, currentCamera(), across, down, forward)
    travel = null
    strayed = true
    queueDraw()
  }

  function zoomAt(point, factor) {
    const camera = currentCamera()
    const [least, most] = zoomLimits(view, camera.width / camera.height, placements)
    // Never jump back when something else, such as a turn, left the zoom outside the limits.
    const zoom = Math.max(Math.min(least, view.zoom), Math.min(Math.max(most, view.zoom), view.zoom * factor))
    if (zoom === view.zoom) return
    zoomView(view, camera, point, under(camera, point).forward, zoom / view.zoom)
    travel = null
    strayed = true
    queueDraw()
  }

  function showAll() {
    if (isGames() || drag || pinch) return
    leaveCamera()
    const direction = { depth: targetDepth, yaw: glide?.yaw ?? view.yaw, pitch: glide?.pitch ?? view.pitch }
    travel = { ...fitView(direction, canvas.clientWidth / canvas.clientHeight, placements), steps: 32 }
    zooming = null
    strayed = false
    queueDraw()
  }

  // Back to how a scene opens, without leaving 2D or 3D. In 2D the saved 3D angle stays.
  function resetView() {
    if (isGames() || drag || pinch) return
    leaveCamera()
    if (targetDepth) {
      glide = { yaw: view.yaw + wrap(defaultTilt.yaw - view.yaw), pitch: defaultTilt.pitch }
      hot = null
    }
    showAll()
  }

  function changeDepth(depth) {
    if (targetDepth === depth) return
    turnAroundMiddle()
    targetDepth = depth
    depthChanged()
    queueDraw()
  }

  function facing(direction, from = view) {
    if (Math.abs(from.pitch - direction.pitch) > .000001) return false
    if (Math.abs(direction.pitch) === quarterTurn) return true
    return Math.abs(wrap(from.yaw - direction.yaw)) < .000001
  }

  function setDepth(depth) {
    if (isGames()) return
    leaveCamera()
    glide = null
    if (depth && facing(directions.front)) {
      view.yaw = defaultTilt.yaw
      view.pitch = defaultTilt.pitch
    }
    changeDepth(depth)
    queueDraw()
  }

  // A turn begun in 2D starts at the front, regardless of the saved 3D angle.
  function leaveFlatView() {
    if (targetDepth) return
    glide = null
    view.depth = 0
    view.yaw = 0
    view.pitch = 0
    changeDepth(1)
  }

  function lookFrom(side) {
    leaveCamera()
    if (!targetDepth && side === 'front') return
    let direction = directions[side]
    if (targetDepth && view.depth === 1 && !glide && facing(direction)) {
      direction = directions[direction.opposite]
    }

    leaveFlatView()
    turnAroundMiddle()
    glide = {
      yaw: view.yaw + wrap(direction.yaw - view.yaw),
      pitch: direction.pitch
    }
    hot = null
    queueDraw()
  }

  function turn(yaw, pitch) {
    leaveCamera()
    leaveFlatView()
    turnAroundMiddle()
    glide = null
    view.yaw += yaw
    if (view.depth === 1) view.yaw = wrap(view.yaw)
    view.pitch = Math.max(-quarterTurn, Math.min(quarterTurn, view.pitch + pitch))
    hot = null
    queueDraw()
  }

  function pointerPosition(event) {
    const bounds = canvas.getBoundingClientRect()
    return {
      x: event.clientX - bounds.left,
      y: event.clientY - bounds.top
    }
  }

  function handleAt(point, touch) {
    if (!frame.outlined || frame.outlined.actor !== outlined?.actor || outlined.actor.locked) return null
    const lever = showsSigns() && leverHandle(frame.outlined, frame.camera)
    if (lever && Math.hypot(lever.point.x - point.x, lever.point.y - point.y) <= (touch ? 24 : 15)) return lever
    const arrow = pickArrow(frame.parts, point, touch)
    if (arrow) return arrow

    // Only the selected Actor can be dragged by itself. Over anything else a drag turns the view.
    const { placement, forward, normal } = freeUnder(frame.camera, point)
    if (placement?.actor !== outlined.actor) return null
    return grabShape(frame.camera, forward, normal, point)
  }

  function showHover(handle) {
    canvas.style.cursor = handle?.cursor || (targetDepth ? 'grab' : 'default')
    const property = handle?.property || null
    if (hot === property) return
    hot = property
    queueDraw()
  }

  function startPan(event) {
    leaveCamera()
    glide = null
    zooming = null
    const point = pointerPosition(event)
    drag = {
      pointer: event.pointerId,
      last: point,
      pan: true,
      forward: under(currentCamera(), point).forward
    }
    hot = null
    canvas.style.cursor = 'grabbing'
    queueDraw()
  }

  // Two fingers replace whatever one finger was doing.
  function startPinch() {
    cancelDrag()
    leaveCamera()
    glide = null
    zooming = null
    for (const pointer of touches.keys()) canvas.setPointerCapture(pointer)
    pinch = pinchShape()
  }

  function pinchShape() {
    const [first, second] = [...touches.values()]
    return {
      x: (first.x + second.x) / 2,
      y: (first.y + second.y) / 2,
      distance: Math.max(1, Math.hypot(first.x - second.x, first.y - second.y))
    }
  }

  function movePinch() {
    const next = pinchShape()
    panBy(next.x - pinch.x, next.y - pinch.y, under(currentCamera(), pinch).forward)
    zoomAt(next, next.distance / pinch.distance)
    pinch = next
  }

  function startDrag(event) {
    if (!frame) return
    if (isGames()) return canvas.focus({ preventScroll: true })
    if (event.pointerType === 'touch') {
      touches.set(event.pointerId, pointerPosition(event))
      if (touches.size === 2) return startPinch()
      if (touches.size > 2 || pinch) return
    }
    if (drag || (event.button !== 0 && event.button !== 1)) return
    canvas.focus({ preventScroll: true })
    canvas.setPointerCapture(event.pointerId)
    if (event.button === 1) return startPan(event)
    zooming = null
    const point = pointerPosition(event)
    const handle = handleAt(point, event.pointerType === 'touch')
    drag = {
      pointer: event.pointerId,
      start: point,
      last: point,
      moved: false,
      handle: handle && (handle.slide || handle.lever ? handle : grabArrow(frame.camera, frame.outlined, handle, point)),
      actor: handle ? frame.outlined.actor : freeUnder(frame.camera, point).placement?.actor,
      camera: frame.camera,
      placement: frame.outlined
    }

    if (handle) drag.original = { ...drag.actor.values }
    if (handle?.lever) drag.swing = leverSwing(drag.placement, drag.camera, handle)
    showHover(handle)
  }

  function moveHandle(across, down, step) {
    const { camera, placement, handle, actor, start } = drag
    const values = valuesOf(actor)
    const next = {}
    if (handle.lever) {
      const pixels = Math.hypot(start.x + across - drag.last.x, start.y + down - drag.last.y)
      Object.assign(next, pullLever(placement, drag.swing(across, down), pixels, values['rotation.y']))
    } else if (handle.slide) {
      const position = slidePosition(camera, placement, handle, { x: start.x + across, y: start.y + down }, step)
      if (!position) return
      for (const [i, axis] of axisNames.entries()) {
        if (i !== handle.fixed) next[`position.${axis}`] = position[i]
      }
    } else {
      next[handle.property] = arrowValue(camera, placement, handle, across, down, step)
    }

    const keys = Object.keys(next).filter(key => values[key] !== next[key])
    if (!keys.length) return
    for (const key of keys) setValue(actor, key, next[key])
    changed(actor)
  }

  // Ctrl does the opposite of Snap while it is held.
  function moveDrag(point, { ctrlKey }) {
    if (drag.pan) {
      panBy(point.x - drag.last.x, point.y - drag.last.y, drag.forward)
      drag.last = point
      return
    }
    const across = point.x - drag.start.x
    const down = point.y - drag.start.y
    if (!drag.moved && Math.hypot(across, down) < (drag.handle?.lever ? 1 : 4)) return
    drag.moved = true
    glide = null

    if (drag.handle) {
      moveHandle(across, down, snapStep(ctrlKey))
    } else if (targetDepth) {
      const yaw = (point.x - drag.last.x) * .006
      const pitch = (point.y - drag.last.y) * .006
      turn(yaw, pitch)
      canvas.style.cursor = 'grabbing'
    }
    drag.last = point
  }

  function movePointer(event) {
    if (!frame || isGames()) return
    const point = pointerPosition(event)
    if (touches.has(event.pointerId)) touches.set(event.pointerId, point)
    if (pinch) {
      if (touches.size >= 2 && touches.has(event.pointerId)) movePinch()
      return
    }
    if (!drag) {
      if (event.pointerType !== 'touch') showHover(handleAt(point, false))
      return
    }
    if (event.pointerId === drag.pointer) moveDrag(point, event)
  }

  function releaseDrag() {
    const pointer = drag.pointer
    drag = null
    if (canvas.hasPointerCapture(pointer)) canvas.releasePointerCapture(pointer)
    showHover(null)
  }

  // The finger left after a pinch does nothing until it lifts too.
  function forgetTouch(event) {
    if (!touches.delete(event.pointerId) || !pinch) return
    pinch = touches.size >= 2 ? pinchShape() : touches.size ? pinch : null
  }

  // Two quick clicks in the same place show the whole scene, by mouse or touch.
  function countClick(event, point) {
    const second = lastClick && event.timeStamp - lastClick.time < 350 &&
      Math.hypot(point.x - lastClick.x, point.y - lastClick.y) < 24
    lastClick = second ? null : { ...point, time: event.timeStamp }
    if (second && !through) showAll()
  }

  function finishDrag(event) {
    forgetTouch(event)
    if (!drag || event.pointerId !== drag.pointer) return
    const point = pointerPosition(event)
    moveDrag(point, event)
    const { pan, moved, handle, actor } = drag
    releaseDrag()
    if (moved && handle?.lever) {
      // Finer than a degree only on the way, so the turn is smooth and the numbers stay short.
      const values = valuesOf(actor)
      for (const axis of axisNames) setValue(actor, `rotation.${axis}`, Math.round(values[`rotation.${axis}`]) + 0)
    }
    if (moved && handle) finished?.(actor)
    if (pan || moved) return
    if (!inGame && (!handle || handle.slide)) select(actor || scene)
    countClick(event, point)
  }

  function cancelDrag() {
    if (!drag) return
    const { actor, handle, original, moved } = drag
    releaseDrag()
    if (!handle || !moved) return

    // Only its own values come back, so the rest follows its main object again.
    actor.values = original
    changed(actor)
  }

  function cancelPointer(event) {
    forgetTouch(event)
    if (drag && event.pointerId === drag.pointer) cancelDrag()
  }

  // Browsers send wheel steps in pixels, lines or pages. A pinch on a trackpad arrives with ctrlKey.
  function wheel(event) {
    event.preventDefault()
    if (!frame || isGames() || drag || pinch) return
    leaveCamera()
    const pixels = event.deltaY * [1, 33, 400][event.deltaMode]
    const amount = Math.max(-240, Math.min(240, pixels)) * (event.ctrlKey ? .01 : .0016)
    zooming = { point: pointerPosition(event), left: (zooming?.left || 0) - amount }
    queueDraw()
  }

  picture.addEventListener('wheel', wheel, { passive: false })
  canvas.onmousedown = event => {
    if (event.button === 1) event.preventDefault() // Stop the browser's own middle-click scrolling.
  }
  canvas.onpointerdown = startDrag
  canvas.onpointermove = movePointer
  canvas.onpointerup = finishDrag
  canvas.onpointercancel = cancelPointer
  canvas.onlostpointercapture = cancelPointer
  canvas.onpointerleave = () => {
    if (!drag) showHover(null)
  }

  root.querySelector('.scene-home').onclick = () => {
    resetView()
    canvas.focus({ preventScroll: true })
  }

  canvas.onkeyup = event => {
    if (event.key === 'Control' && drag?.handle && drag.moved) moveDrag(drag.last, event)
  }

  canvas.onkeydown = event => {
    if (isGames()) return
    if (event.key === 'Control' && !event.repeat && drag?.handle && drag.moved) return moveDrag(drag.last, event)
    if (event.key === 'Escape' && drag) {
      event.preventDefault()
      cancelDrag()
      return
    }

    if (isDelete(event) && !drag && outlined) return remove?.(outlined.actor)

    const angles = {
      ArrowLeft: [-.1, 0],
      ArrowRight: [.1, 0],
      ArrowUp: [0, -.1],
      ArrowDown: [0, .1]
    }[event.key]
    if (!angles || !targetDepth) return
    event.preventDefault()
    turn(...angles)
  }

  new ResizeObserver(queueDraw).observe(picture)

  // Keep the actor beside its placement, so picking and arrows know whose it is.
  // A game has Actors of its own. It shows the hidden ones too, because hiding is for editing.
  // An Actor that is only pointed at has no arrows.
  // Camera is the Actor to look through, if any. It may be one that the editor hides.
  function refresh(selected, game = null, onlyPointed = false, camera = null) {
    if (game && drag && (drag.handle || camera)) cancelDrag()
    inGame = !!game
    pointing = onlyPointed
    placements = (game || scene.actors.filter(actor => !actor.hidden)).map(actor => ({ ...placementFrom(actor), actor }))
    through = camera && { ...placementFrom(camera), actor: camera }
    root.classList.toggle('games', isGames())
    if (isGames()) {
      pinch = null
      canvas.style.cursor = ''
    }
    outlined = placements.find(placement => placement.actor === selected) || null
    if (!drag) hot = null
    littleFor = ''
    queueDraw()
  }

  // The next picture shows everything again, from the same direction and without a trip there.
  function startOver() {
    placed = false
    strayed = false
    travel = null
    zooming = null
    queueDraw()
  }

  // Shows something that isn't in the scene yet where it would land, and returns its position.
  function showGuest(item, event) {
    if (!draw) return null
    if (!frame) drawFrame()
    if (!frame) return null
    const camera = currentCamera()
    const point = pointerPosition(event)
    const { placement: under, ...hit } = solidUnder(camera, point)
    const position = restingPosition(camera, placementFrom(item), { under, ...hit }, point, snapStep(event.ctrlKey))
    axisNames.forEach((axis, i) => { item.values[`position.${axis}`] = position[i] })
    guest = placementFrom(item)
    queueDraw()
    return position
  }

  function hideGuest() {
    guest = null
    littleFor = ''
    queueDraw()
  }

  // Before this picture goes, tells where the view is heading, in case it is still on its way there.
  function keepView() {
    if (placed) viewChanged?.(getView())
  }

  // The editor's view, to come back to. Without one it shows everything.
  function getView() {
    return placed ? { ...view, ...glide, look: [...(travel?.look || view.look)], zoom: travel?.zoom || view.zoom, depth: targetDepth } : null
  }
  function setView(next) {
    glide = travel = zooming = null
    if (!next) return startOver()
    Object.assign(view, { lens: 1, roll: 0 }, next)
    targetDepth = next.depth
    placed = strayed = true
    queueDraw()
  }

  function setWireframe(on) {
    wireframe = on
    queueDraw()
  }

  // What a click there would select.
  function actorAt(event) {
    return frame && !inGame && !drag ? freeUnder(frame.camera, pointerPosition(event)).placement?.actor : null
  }

  return { root, actorAt, showGuest, hideGuest, focus: () => canvas.focus({ preventScroll: true }), setWireframe, refresh, showAll, resetView, startOver, keepView, getView, setView, setDepth, getDepth: () => targetDepth, isLost: () => !!draw?.isLost(), isDragging: () => !!drag }
}

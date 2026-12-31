// Shows a scene's actors in Stage. setDepth(0) is flat and setDepth(1) has perspective.
function createSceneView(scene, { select, changed, depthChanged }) {
  const root = document.createElement('div')
  root.className = 'scene'
  root.innerHTML = `
    <div class="scene-picture">
      <canvas tabindex="0" aria-label="Scene view"></canvas>
      <canvas class="scene-arrows" aria-hidden="true"></canvas>
    </div>`
  const picture = root.querySelector('.scene-picture')
  const canvas = picture.querySelector('canvas')
  const overlay = picture.querySelector('.scene-arrows')
  const context = overlay.getContext('2d')
  const draw = createRenderer(canvas)
  const bird = createBird({ turn, lookFrom })
  bird.root.classList.add('scene-bird')
  picture.append(bird.root)

  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)')
  const defaultTilt = { yaw: -.6, pitch: .35 }
  const view = { depth: 0, ...defaultTilt }
  const quarterTurn = Math.PI / 2
  const directions = {
    front: { yaw: 0, pitch: 0, opposite: 'back' },
    back: { yaw: Math.PI, pitch: 0, opposite: 'front' },
    up: { yaw: 0, pitch: quarterTurn, opposite: 'down' },
    down: { yaw: 0, pitch: -quarterTurn, opposite: 'up' },
    left: { yaw: -quarterTurn, pitch: 0, opposite: 'right' },
    right: { yaw: quarterTurn, pitch: 0, opposite: 'left' }
  }

  let targetDepth = 0
  let glide = null
  let queued = false
  let planes = []
  let outlined = null
  let frame = null
  let hot = null
  let drag = null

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
    if (glide) {
      view.yaw = approach(view.yaw, glide.yaw)
      view.pitch = approach(view.pitch, glide.pitch)
      if (view.yaw === glide.yaw && view.pitch === glide.pitch) glide = null
    }
    // During a depth transition the camera uses only part of the angle.
    // Wrapping it in the middle of the transition would jump across the picture.
    if (!glide && view.depth === 1) view.yaw = wrap(view.yaw)
  }

  function drawFrame() {
    queued = false
    const { width, height } = canvas.getBoundingClientRect()
    if (!width || !height) return
    advanceView()

    const { camera, ordered } = draw(planes, view, outlined)
    const parts = outlined ? arrowParts(outlined, camera, hot) : []
    frame = { camera, ordered, outlined, parts }

    if (overlay.width !== canvas.width) overlay.width = canvas.width
    if (overlay.height !== canvas.height) overlay.height = canvas.height
    context.setTransform(overlay.width / width, 0, 0, overlay.height / height, 0, 0)
    context.clearRect(0, 0, width, height)
    drawArrows(context, parts)
    bird.draw(camera)

    if (view.depth !== targetDepth || glide) queueDraw()
  }

  function queueDraw() {
    if (!draw || queued) return
    queued = true
    requestAnimationFrame(drawFrame)
  }

  function changeDepth(depth) {
    if (targetDepth === depth) return
    targetDepth = depth
    depthChanged()
    queueDraw()
  }

  function facing(direction) {
    if (Math.abs(view.pitch - direction.pitch) > .000001) return false
    if (Math.abs(direction.pitch) === quarterTurn) return true
    return Math.abs(wrap(view.yaw - direction.yaw)) < .000001
  }

  function setDepth(depth) {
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
    if (!targetDepth && side === 'front') return
    let direction = directions[side]
    if (targetDepth && view.depth === 1 && !glide && facing(direction)) {
      direction = directions[direction.opposite]
    }

    leaveFlatView()
    glide = {
      yaw: view.yaw + wrap(direction.yaw - view.yaw),
      pitch: direction.pitch
    }
    hot = null
    queueDraw()
  }

  function turn(yaw, pitch) {
    leaveFlatView()
    glide = null
    view.yaw += yaw
    if (view.depth === 1) view.yaw = wrap(view.yaw)
    view.pitch = Math.max(-quarterTurn, Math.min(quarterTurn, view.pitch + pitch))
    hot = null
    queueDraw()
  }

  function planeCorners(plane, camera) {
    const left = plane.x - plane.width / 2
    const right = plane.x + plane.width / 2
    const bottom = plane.y - plane.height / 2
    const top = plane.y + plane.height / 2
    return [
      camera.project([left, bottom, plane.z]),
      camera.project([right, bottom, plane.z]),
      camera.project([right, top, plane.z]),
      camera.project([left, top, plane.z])
    ]
  }

  function actorAt(point) {
    for (const plane of [...frame.ordered].reverse()) {
      const corners = planeCorners(plane, frame.camera)
      if (corners.every(corner => corner.w <= 0)) continue
      if (distanceToPolygon(point, corners) < 5) return plane.actor
    }
    return null
  }

  function pointerPosition(event) {
    const bounds = canvas.getBoundingClientRect()
    return {
      x: event.clientX - bounds.left,
      y: event.clientY - bounds.top
    }
  }

  function handleAt(point, touch) {
    if (!frame.outlined || frame.outlined.actor !== outlined?.actor) return null
    return pickArrow(frame.parts, point, touch)
  }

  function showHover(handle) {
    canvas.style.cursor = handle?.cursor || (targetDepth ? 'grab' : 'default')
    const property = handle?.property || null
    if (hot === property) return
    hot = property
    queueDraw()
  }

  function startDrag(event) {
    if (!frame || drag || event.button !== 0) return
    canvas.focus({ preventScroll: true })
    canvas.setPointerCapture(event.pointerId)
    const point = pointerPosition(event)
    const handle = handleAt(point, event.pointerType === 'touch')
    drag = {
      pointer: event.pointerId,
      start: point,
      last: point,
      moved: false,
      handle,
      actor: handle ? frame.outlined.actor : actorAt(point),
      camera: frame.camera,
      plane: frame.outlined
    }

    if (handle) {
      const keys = { x: 'X', y: 'Y', z: 'Z', width: 'Width', height: 'Height' }
      drag.key = keys[handle.property]
      drag.owned = Object.hasOwn(drag.actor.values, drag.key)
      drag.original = drag.actor.values[drag.key]
    }
    showHover(handle)
  }

  function moveHandle(across, down) {
    const { camera, plane, handle, actor, key } = drag
    const value = arrowValue(camera, plane, handle, across, down)
    if (Object.hasOwn(actor.values, key) && actor.values[key] === value) return
    actor.values[key] = value
    changed(actor)
  }

  function moveDrag(point) {
    const across = point.x - drag.start.x
    const down = point.y - drag.start.y
    if (!drag.moved && Math.hypot(across, down) < 4) return
    drag.moved = true
    glide = null

    if (drag.handle) {
      moveHandle(across, down)
    } else if (targetDepth) {
      const yaw = (point.x - drag.last.x) * .006
      const pitch = (point.y - drag.last.y) * .006
      turn(yaw, pitch)
      canvas.style.cursor = 'grabbing'
    }
    drag.last = point
  }

  function movePointer(event) {
    if (!frame) return
    const point = pointerPosition(event)
    if (!drag) {
      if (event.pointerType !== 'touch') showHover(handleAt(point, false))
      return
    }
    if (event.pointerId === drag.pointer) moveDrag(point)
  }

  function releaseDrag() {
    const pointer = drag.pointer
    drag = null
    if (canvas.hasPointerCapture(pointer)) canvas.releasePointerCapture(pointer)
    showHover(null)
  }

  function finishDrag(event) {
    if (!drag || event.pointerId !== drag.pointer) return
    moveDrag(pointerPosition(event))
    const { moved, handle, actor } = drag
    releaseDrag()
    if (!moved && !handle) select(actor || scene)
  }

  function cancelDrag() {
    if (!drag) return
    const { actor, handle, key, owned, original, moved } = drag
    releaseDrag()
    if (!handle || !moved) return

    // Deleting a new key lets the actor follow its main object again.
    if (owned) actor.values[key] = original
    else delete actor.values[key]
    changed(actor)
  }

  function cancelPointer(event) {
    if (drag && event.pointerId === drag.pointer) cancelDrag()
  }

  canvas.onpointerdown = startDrag
  canvas.onpointermove = movePointer
  canvas.onpointerup = finishDrag
  canvas.onpointercancel = cancelPointer
  canvas.onlostpointercapture = cancelPointer
  canvas.onpointerleave = () => {
    if (!drag) showHover(null)
  }

  canvas.onkeydown = event => {
    if (event.key === 'Escape' && drag) {
      event.preventDefault()
      cancelDrag()
      return
    }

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

  // Keep the actor beside its plane so picking can use the exact drawing order.
  function refresh(selected) {
    planes = scene.actors.map(actor => ({ ...planeFrom(actor), actor }))
    outlined = planes.find(plane => plane.actor === selected) || null
    if (!drag) hot = null
    queueDraw()
  }

  return { root, refresh, setDepth, getDepth: () => targetDepth }
}

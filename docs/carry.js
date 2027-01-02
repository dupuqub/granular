// Carrying an Actor or a model from Project to Stage or SCENE, or a box to a Step.
let carried = null

function letCarry(item, button) {
  button.onpointerdown = event => startCarrying(item, event)
  // A finger that carries must not scroll the list too. The browser decides who gets a swipe when the finger lands, so this has
  // to be here already by then.
  button.addEventListener('touchmove', event => { if (carried?.tag) event.preventDefault() }, { passive: false })
}

function startCarrying(item, event) {
  if (loading || carried || event.button || !(item.id || isAsset(item) || item.box)) return
  const carry = carried = {}

  const inside = ({ left, right, top, bottom }, at) => at.clientX >= left && at.clientX < right && at.clientY >= top && at.clientY < bottom
  const scenePart = find('#scene')

  function pickUp(at) {
    if (!item.box) holdActor()
    carry.tag = element('div', carry.main?.name || item.name)
    carry.tag.className = 'carried'
    document.body.append(carry.tag)
    document.body.classList.add('carrying')
    if (event.pointerType === 'touch') showZone('stage')
    move(at)
  }

  function holdActor() {
    const main = item.id ? item : mainFor(item)
    Object.assign(carry, { main, actor: { main: main.id, values: {}, shape: main.shape } })
    // Until the main Actor is in the project, the one on its way holds its values.
    if (!projectItems.includes(main)) carry.actor.values = { ...main.values }
  }

  // A box has one place to go: the Step of the scene in front.
  function moveBox(at) {
    if (!carry.logic && inside(find('#stage').getBoundingClientRect(), at)) {
      const scene = sceneAtHand()
      if (scene) carry.logic = bringLogic(scene)
    }
    carry.landing = !!carry.logic?.showBox(item.box, at)
  }

  function move(at) {
    if (item.box) moveBox(at)
    else moveActor(at)
    carry.tag.hidden = item.box ? carry.landing : !!carry.position && !carry.listed
    carry.tag.style.transform = `translate(${at.clientX + 12}px, ${at.clientY + 12}px)`
  }

  // Over SCENE it goes to the middle of the picture, or to what the scene was last looked at from, when its logic is in front.
  function moveActor(at) {
    const bounds = find('#editor').getBoundingClientRect()
    const stage = find('#stage').getBoundingClientRect()
    carry.listed = inside(scenePart.getBoundingClientRect(), at)
    if (inside(stage, at) || carry.listed && !openScene()) bringScene()
    carry.scene = openScene()
    scenePart.classList.toggle('receiving', carry.listed && !!carry.scene)
    const view = active?.actors && (carry.listed || inside(find('#editor').hidden ? stage : bounds, at)) ? pieces.get(active).view : null
    if (carry.view && carry.view !== view) carry.view.hideGuest()
    carry.view = view
    const middle = () => {
      const { left, top, width, height } = view.root.querySelector('canvas').getBoundingClientRect()
      return { clientX: left + width / 2, clientY: top + height / 2, ctrlKey: at.ctrlKey }
    }
    carry.position = view?.showGuest(carry.actor, carry.listed ? middle() : at)
    if (!view && carry.listed && carry.scene) carry.position = (sceneViews.get(carry.scene)?.look || [0, 0, 0]).map(value => Number(value.toFixed(2)))
  }

  function end(drop) {
    carried = null
    if (!carry.tag) return
    carry.tag.remove()
    document.body.classList.remove('carrying')
    carry.view?.hideGuest()
    scenePart.classList.remove('receiving')
    carry.logic?.dropBox(drop && carry.landing)
    if (!drop || !carry.position) return
    const { main, position } = carry
    if (!projectItems.includes(main)) projectItems.splice(projectItems.findLastIndex(other => other.id || isAsset(other)) + 1, 0, main)
    const values = Object.fromEntries(axisNames.map((axis, i) => [`position.${axis}`, position[i]]))
    if (isCamera(main)) Object.assign(values, firstAim(carry.scene, main, position))
    addActor(carry.scene, { main: main.id, values })
    carry.view?.focus()
  }

  startDragging(event.currentTarget, event, { far: at => Math.hypot(at.clientX - event.clientX, at.clientY - event.clientY), pickUp, move, end })
}

// Something carried over Stage needs a scene there: the one in front, the last one open, or the project's first.
function bringScene() {
  if (active?.actors) return
  openItem(opened.findLast(item => item.actors) || firstSceneOf(project))
}

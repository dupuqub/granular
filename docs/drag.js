// Picking something up by its name and letting it go elsewhere, for tabs and for what Project lists.
// A mouse starts by moving and a finger by staying still, because a finger that moves scrolls the list.
//
// far(at)     how far the pointer went from where it was pressed, in pixels
// pickUp(at)  answers false when there is nothing to do after all
// move(at)    after that, for each move and when it is let go
// end(drop)   always, once. Drop is true when it was let go, and nothing when it was cancelled or never picked up
function startDragging(handle, event, { far, pickUp, move, end }) {
  const touch = event.pointerType === 'touch'
  const stop = new AbortController()
  const listen = (type, work, options) => window.addEventListener(type, work, { signal: stop.signal, ...options })
  const mine = work => at => { if (at.pointerId === event.pointerId) work(at) }
  let on = false
  let last = event

  function begin() {
    on = pickUp(last) !== false
    if (!on) finish(false)
  }
  const waiting = touch && setTimeout(begin, 350)

  function finish(drop) {
    clearTimeout(waiting)
    stop.abort()
    end(on && drop)
  }

  handle.setPointerCapture(event.pointerId)
  listen('pointermove', mine(at => {
    last = at
    if (on) move(at)
    else if (far(at) > 5) touch ? finish(false) : begin()
  }))
  listen('pointerup', mine(at => {
    if (on) {
      move(at)
      // The browser still sends a click to the name where this began.
      const swallow = click => { click.stopPropagation(); click.preventDefault() }
      window.addEventListener('click', swallow, { capture: true, once: true })
      setTimeout(() => window.removeEventListener('click', swallow, true))
    }
    finish(true)
  }))
  listen('pointercancel', mine(() => finish(false)))
  listen('blur', () => finish(false))
  listen('contextmenu', at => at.preventDefault())
  // Nothing else may change the project or its tabs meanwhile.
  listen('keydown', key => {
    if (!on) return
    key.preventDefault()
    key.stopImmediatePropagation()
    if (key.key === 'Escape') finish(false)
  }, { capture: true })
}

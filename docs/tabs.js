// Lets a tab be dragged along its strip by its name. The others make room as it passes their middle.
// On a touch screen it starts by holding, because moving right away scrolls the strip.
function makeDraggable(tab, handle, { allowed, done }) {
  let on = false
  // The browser decides who gets a swipe when the finger lands, so this has to be here already by then.
  handle.addEventListener('touchmove', event => { if (on) event.preventDefault() }, { passive: false })

  handle.onpointerdown = event => {
    if (event.button || !allowed()) return
    const strip = tab.parentNode
    const before = [...strip.children]
    const touch = event.pointerType === 'touch'
    const start = event.clientX
    const stop = new AbortController()
    const listen = (target, type, work, options) => target.addEventListener(type, work, { signal: stop.signal, ...options })
    const waiting = touch && setTimeout(pickUp, 350)
    let x = start
    let grab = 0
    let frame = 0

    function pickUp() {
      if (strip.children.length < 2) return finish()
      on = true
      grab = start - tab.getBoundingClientRect().left
      tab.classList.add('dragged')
      document.body.classList.add('carrying')
      follow()
    }

    // Runs while dragging, so holding the tab at an end of a full strip keeps scrolling it.
    function follow() {
      const { left, right } = strip.getBoundingClientRect()
      if (x < left + 24) strip.scrollLeft -= 6
      if (x > right - 24) strip.scrollLeft += 6
      place()
      frame = requestAnimationFrame(follow)
    }

    // Only the others move in the page. Moving the dragged one would let go of the pointer.
    function place() {
      const box = node => node.getBoundingClientRect()
      const first = box(strip).left - strip.scrollLeft
      const width = box(tab).width
      const last = first + before.reduce((sum, node) => sum + box(node).width, 0) - width
      const wanted = Math.max(first, Math.min(last, x - grab))
      const middle = node => box(node).left + box(node).width / 2
      while (tab.previousElementSibling && wanted < middle(tab.previousElementSibling)) tab.after(tab.previousElementSibling)
      while (tab.nextElementSibling && wanted + width > middle(tab.nextElementSibling)) tab.before(tab.nextElementSibling)
      const home = tab.previousElementSibling ? box(tab.previousElementSibling).right : first
      tab.style.transform = `translateX(${wanted - home}px)`
    }

    function finish(keep = false) {
      clearTimeout(waiting)
      cancelAnimationFrame(frame)
      stop.abort()
      if (!on) return
      on = false
      tab.style.transform = ''
      tab.classList.remove('dragged')
      document.body.classList.remove('carrying')
      if (keep) done([...strip.children])
      else strip.append(...before)
    }

    handle.setPointerCapture(event.pointerId)
    listen(window, 'pointermove', at => {
      if (at.pointerId !== event.pointerId) return
      x = at.clientX
      if (on || Math.abs(x - start) <= 5) return
      if (touch) finish()
      else pickUp()
    })
    listen(window, 'pointerup', at => {
      if (at.pointerId !== event.pointerId) return
      if (on) {
        x = at.clientX
        place()
        // The browser still sends a click to the name where this began.
        const swallow = click => { click.stopPropagation(); click.preventDefault() }
        window.addEventListener('click', swallow, { capture: true, once: true })
        setTimeout(() => window.removeEventListener('click', swallow, true))
      }
      finish(true)
    })
    listen(window, 'pointercancel', at => { if (at.pointerId === event.pointerId) finish() })
    listen(window, 'blur', () => finish())
    listen(window, 'contextmenu', at => at.preventDefault())
    // Nothing else may open or close a tab meanwhile.
    listen(window, 'keydown', key => {
      if (!on) return
      key.preventDefault()
      key.stopImmediatePropagation()
      if (key.key === 'Escape') finish()
    }, { capture: true })
  }
}

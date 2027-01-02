// Lets a tab be dragged along its strip by its name. The others make room as it passes their middle.
function makeDraggable(tab, handle, { allowed, done }) {
  let on = false
  // The browser decides who gets a swipe when the finger lands, so this has to be here already by then.
  handle.addEventListener('touchmove', event => { if (on) event.preventDefault() }, { passive: false })

  handle.onpointerdown = event => {
    if (event.button || !allowed()) return
    const strip = tab.parentNode
    const before = [...strip.children]
    let x = event.clientX
    let grab = 0
    let frame = 0

    function pickUp() {
      if (strip.children.length < 2) return false
      on = true
      grab = event.clientX - tab.getBoundingClientRect().left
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

    startDragging(handle, event, {
      far: at => Math.abs(at.clientX - event.clientX),
      pickUp,
      move(at) {
        x = at.clientX
        place()
      },
      end(drop) {
        cancelAnimationFrame(frame)
        if (!on) return
        on = false
        tab.style.transform = ''
        tab.classList.remove('dragged')
        document.body.classList.remove('carrying')
        if (drop) done([...strip.children])
        else strip.append(...before)
      }
    })
  }
}

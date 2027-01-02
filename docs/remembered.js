// What this browser remembers about each saved project, without it being part of the project.
function rememberedByProject(key) {
  function read() {
    try {
      return JSON.parse(localStorage.getItem(key)) || {}
    } catch {
      return {} // Some browsers block storage.
    }
  }

  function change(work) {
    const all = read()
    work(all)
    try {
      localStorage.setItem(key, JSON.stringify(all))
    } catch {}
  }

  return {
    of: id => id ? read()[id] : undefined,
    keep: (id, value) => change(all => { all[id] = value }),
    forget: id => change(all => { delete all[id] })
  }
}

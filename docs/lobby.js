const find = selector => document.querySelector(selector)
const projectDialog = find('#open-project')
const projectList = projectDialog.querySelector('fieldset')
const projectError = projectDialog.querySelector('[role=alert]')
// Counts openings, so a slow load from an earlier opening can't replace the project.
let dialogSession = 0

function closeMenus(except) {
  for (const menu of document.querySelectorAll('.menus details[open]')) {
    if (menu === except) continue
    if (menu.contains(document.activeElement)) menu.querySelector('summary').focus()
    menu.open = false
  }
}

function openProjectDialog() {
  closeMenus()
  dialogSession++
  projectError.textContent = ''
  projectList.disabled = false
  projectDialog.showModal()
}

for (const button of document.querySelectorAll('[data-open-project]')) {
  button.onclick = openProjectDialog
}

for (const button of projectList.querySelectorAll('[data-project]')) {
  button.onclick = async () => {
    const session = dialogSession
    projectList.disabled = true
    projectError.textContent = ''
    try {
      const project = await loadProject(webFolder(button.dataset.project))
      if (!projectDialog.open || session !== dialogSession) return
      showProject(project)
      projectDialog.close()
    } catch (error) {
      if (!projectDialog.open || session !== dialogSession) return
      projectError.textContent = error.message
      projectList.disabled = false
      button.focus()
    }
  }
}

document.addEventListener('click', event => closeMenus(event.target.closest('details')))
document.addEventListener('focusin', event => closeMenus(event.target.closest('details')))
document.addEventListener('keydown', event => {
  if (event.key === 'Escape') closeMenus()
  const key = event.key.toLowerCase()
  if ((key !== '?' && key !== 'f') || event.ctrlKey || event.altKey || event.metaKey || event.repeat) return
  if (event.target.matches?.('input, textarea, select') || event.target.isContentEditable || find('dialog[open]')) return
  if (key === 'f') return showWholeScene()
  closeMenus()
  find('#shortcuts').showModal()
})

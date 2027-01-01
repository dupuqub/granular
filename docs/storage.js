// Projects saved in this browser. Each one is kept as the same files its folder would have.
// A save writes all of them or none, so a failed one never leaves a mix of old and new.
async function useStorage(mode, work) {
  const storage = await new Promise((resolve, reject) => {
    const request = indexedDB.open('granular', 1)
    request.onupgradeneeded = () => {
      request.result.createObjectStore('projects', { keyPath: 'id' }) // What a list shows.
      request.result.createObjectStore('files') // Each project's files, by the same id.
    }
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
  try {
    return await new Promise((resolve, reject) => {
      const transaction = storage.transaction(['projects', 'files'], mode)
      transaction.onabort = () => reject(transaction.error)
      try {
        const request = work(transaction.objectStore('projects'), transaction.objectStore('files'))
        transaction.oncomplete = () => resolve(request.result)
      } catch (error) {
        reject(error)
        transaction.abort() // Otherwise what was already written would stay.
      }
    })
  } finally {
    storage.close()
  }
}

// The newest first.
async function savedProjects() {
  const list = await useStorage('readonly', projects => projects.getAll())
  return list.sort((a, b) => b.saved - a.saved)
}

async function saveFiles(id, name, files) {
  try {
    await useStorage('readwrite', (projects, allFiles) => {
      allFiles.put(files, id)
      return projects.put({ id, name, saved: new Date() })
    })
  } catch (error) {
    throw new Error(error?.name === 'QuotaExceededError'
      ? 'This browser has no room left for the project.'
      : `This browser did not keep the project. ${error?.message || ''}`.trim())
  }
}

function deleteFiles(id) {
  return useStorage('readwrite', (projects, allFiles) => {
    allFiles.delete(id)
    return projects.delete(id)
  })
}

// Reads like webFolder, for loadProject.
function savedFolder(id) {
  let files = null
  return async function read(path, arrived) {
    files ||= await useStorage('readonly', (_, allFiles) => allFiles.get(id))
    if (!files?.[path]) throw new Error(`Could not find ${path} in the saved project.`)
    arrived(1)
    return files[path]
  }
}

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

// Every save has its own time, so a time that isn't the expected one means that another tab saved since.
// Returns the time of this save, or null when there is a newer one, which stays as it is.
async function saveFiles(id, name, files, expected) {
  let saved = null
  try {
    await useStorage('readwrite', (projects, allFiles) => {
      const look = projects.get(id)
      look.onsuccess = () => {
        const last = look.result?.saved.getTime()
        if (last && last !== expected?.getTime()) return
        saved = new Date(Math.max(Date.now(), (last || 0) + 1))
        allFiles.put(files, id)
        projects.put({ id, name, saved })
      }
      return look
    })
    return saved
  } catch (error) {
    throw new Error(error?.name === 'QuotaExceededError'
      ? 'This browser has no room left for the project.'
      : `This browser did not keep the project. ${error?.message || ''}`.trim())
  }
}

// Returns null when it is deleted, or the time of a newer save, which stays as it is.
async function deleteFiles(id, expected) {
  let newer = null
  await useStorage('readwrite', (projects, allFiles) => {
    const look = projects.get(id)
    look.onsuccess = () => {
      const last = look.result?.saved
      if (last && last.getTime() !== expected.getTime()) return newer = last
      allFiles.delete(id)
      projects.delete(id)
    }
    return look
  })
  return newer
}

// Reads like webFolder, for loadProject. Its savedAt is the time of the save that was read.
function savedFolder(id) {
  let folder = null
  return async function read(path, arrived) {
    if (!folder) {
      let record
      const files = await useStorage('readonly', (projects, allFiles) => {
        record = projects.get(id)
        return allFiles.get(id)
      })
      read.savedAt = record.result?.saved
      folder = folderOf(files)
    }
    return folder(path, arrived)
  }
}

// The same, for files that are already here.
function folderOf(files) {
  return async function read(path, arrived) {
    if (!files?.[path]) throw new Error(`Could not find ${path} in the saved project.`)
    arrived(1)
    return files[path]
  }
}

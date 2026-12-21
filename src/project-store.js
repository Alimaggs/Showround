// Where the tour being edited is kept between visits: IndexedDB, in the
// browser the author is using. Nothing here leaves their machine.
//
// Two stores, because the two halves change at very different rates:
//
//   project  one record, the tour's details as a JSON string. Small, and
//            rewritten whenever anything is edited.
//   media    one record per scene, keyed by scene id, holding the photo or
//            video file. Large, and written once when the scene is added.
//
// Writers put media first and the project record last, so a project record
// never names a scene whose file has not been stored yet.

const DB_NAME = 'showround'
const DB_VERSION = 1
const PROJECT_KEY = 'current'

let opening = null

function openDb() {
  opening ||= new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION)
    request.onupgradeneeded = () => {
      const db = request.result
      if (!db.objectStoreNames.contains('project')) db.createObjectStore('project')
      if (!db.objectStoreNames.contains('media')) db.createObjectStore('media')
    }
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
    request.onblocked = () => reject(new Error('Storage is in use by another tab'))
  })
  // A failed open is not remembered, so the next save tries again.
  opening.catch(() => { opening = null })
  return opening
}

// Runs work against one store and settles when the transaction has committed,
// which is the point the data is actually on disk.
async function transact(storeName, mode, work) {
  const db = await openDb()
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(storeName, mode)
    const result = work(transaction.objectStore(storeName))
    transaction.oncomplete = () => resolve(result)
    transaction.onerror = () => reject(transaction.error)
    transaction.onabort = () => reject(transaction.error || new Error('Storage write was abandoned'))
  })
}

// Returns null when nothing has been saved, otherwise the JSON string given to
// saveProject and a Map of scene id to file.
export async function loadProject() {
  const read = await transact('project', 'readonly', (store) => store.get(PROJECT_KEY))
  if (typeof read.result !== 'string') return null
  const { keys, values } = await transact('media', 'readonly', (store) => ({
    keys: store.getAllKeys(),
    values: store.getAll(),
  }))
  const media = new Map(keys.result.map((key, index) => [key, values.result[index]]))
  return { project: read.result, media }
}

export function saveProject(json) {
  return transact('project', 'readwrite', (store) => { store.put(json, PROJECT_KEY) })
}

export function putMedia(id, file) {
  return transact('media', 'readwrite', (store) => { store.put(file, id) })
}

export function deleteMedia(ids) {
  return transact('media', 'readwrite', (store) => { ids.forEach((id) => store.delete(id)) })
}

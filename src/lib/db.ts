import type { Pad } from './types'

const DB_NAME = 'soundboard'
const STORE = 'pads'

let dbPromise: Promise<IDBDatabase> | null = null

function open() {
  dbPromise ??= new Promise<IDBDatabase>((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1)
    req.onupgradeneeded = () => {
      req.result.createObjectStore(STORE, { keyPath: 'id' })
    }
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
  return dbPromise
}

async function run<T>(mode: IDBTransactionMode, fn: (store: IDBObjectStore) => IDBRequest<T>) {
  const db = await open()
  return new Promise<T>((resolve, reject) => {
    const tx = db.transaction(STORE, mode)
    const req = fn(tx.objectStore(STORE))
    tx.oncomplete = () => resolve(req.result)
    tx.onerror = () => reject(tx.error)
    tx.onabort = () => reject(tx.error)
  })
}

export async function loadPads() {
  const pads = await run('readonly', (s) => s.getAll() as IDBRequest<Pad[]>)
  return pads.sort((a, b) => a.order - b.order)
}

export function savePad(pad: Pad) {
  return run('readwrite', (s) => s.put(pad))
}

export function deletePad(id: string) {
  return run('readwrite', (s) => s.delete(id))
}

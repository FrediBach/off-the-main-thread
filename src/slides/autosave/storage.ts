import type { Note, Shape } from './drawing'

const KEY = 'demo-whiteboard'
const STORE = 'shapes'

/** Saves the whole drawing in one string. Returns its length. */
export function saveEverything(shapes: Shape[]): number {
  const json = JSON.stringify(shapes)
  localStorage.setItem(KEY, json)
  return json.length
}

/** Keeps each shape in its own IndexedDB record. */
export class ShapeStore {
  private constructor(private readonly db: IDBDatabase) {}

  static open(): Promise<ShapeStore> {
    return new Promise((resolve, reject) => {
      const request = indexedDB.open(KEY, 1)
      request.onupgradeneeded = () => request.result.createObjectStore(STORE, { keyPath: 'id' })
      request.onsuccess = () => {
        const db = request.result
        // Lets removeDemoData() delete the database while a page still has it open.
        db.onversionchange = () => db.close()
        resolve(new ShapeStore(db))
      }
      request.onerror = () => reject(request.error)
    })
  }

  save(shape: Shape): Promise<void> {
    return new Promise((resolve, reject) => {
      const transaction = this.db.transaction(STORE, 'readwrite')
      transaction.objectStore(STORE).put(shape)
      transaction.oncomplete = () => resolve()
      transaction.onabort = () => reject(transaction.error ?? new Error('Saving failed. The transaction was aborted.'))
    })
  }

  close() {
    this.db.close()
  }
}

/** The demo leaves nothing behind in the browser. */
export function removeDemoData() {
  localStorage.removeItem(KEY)
  indexedDB.deleteDatabase(KEY)
}

/** Each edit gets its own snapshot, even when the board mutates the same note. */
export class PendingNote {
  private revision?: Note

  edit(note: Note) {
    this.revision = { ...note }
  }

  async save(write: (edit: Note) => Promise<void>) {
    const edit = this.revision
    if (!edit) return
    await write(edit)
    if (this.revision === edit) this.revision = undefined
  }
}

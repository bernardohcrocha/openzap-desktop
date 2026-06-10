import { PGlite } from "@electric-sql/pglite"
import path from "path"
import os from "os"
import fs from "fs"

const dataDir = process.env.OPENZAP_DATA_DIR
  || path.join(os.homedir(), ".openzap-desktop")

fs.mkdirSync(dataDir, { recursive: true })

const dbPath = path.join(dataDir, "openzap.db")

// Singleton pglite instance
let _db: PGlite | null = null

export function getDb(): PGlite {
  if (!_db) {
    _db = new PGlite(`file:${dbPath}`)
  }
  return _db
}

// pg-compatible API so all existing route files work without changes
const pool = {
  async query(text: string, params?: unknown[]) {
    return getDb().query(text, params as unknown[])
  },

  // For routes that use pool.connect() + BEGIN/COMMIT/ROLLBACK
  async connect() {
    const db = getDb()
    return {
      query: async (text: string, params?: unknown[]) =>
        db.query(text, params as unknown[]),
      release: () => {},
    }
  },
}

export default pool

export async function query(text: string, params?: unknown[]) {
  return getDb().query(text, params as unknown[])
}

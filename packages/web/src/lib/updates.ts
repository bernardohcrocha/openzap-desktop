const CONTROL_PLANE_URL = process.env.OPENZAP_CONTROL_PLANE_URL?.replace(/\/$/, "")
const INSTANCE_TOKEN = process.env.OPENZAP_INSTANCE_TOKEN

export function isManagedInstance(): boolean {
  return Boolean(CONTROL_PLANE_URL && INSTANCE_TOKEN)
}

export interface UpdateStatus {
  available: boolean
  latestVersion: string | null
  currentVersion: string | null
}

export async function checkForUpdate(): Promise<UpdateStatus> {
  if (!CONTROL_PLANE_URL || !INSTANCE_TOKEN) {
    return { available: false, latestVersion: null, currentVersion: null }
  }
  const res = await fetch(`${CONTROL_PLANE_URL}/instances/updates/check`, {
    headers: { Authorization: `Bearer ${INSTANCE_TOKEN}` },
    signal: AbortSignal.timeout(8000),
  })
  if (!res.ok) return { available: false, latestVersion: null, currentVersion: null }
  return res.json() as Promise<UpdateStatus>
}

export async function applyUpdate(): Promise<{ ok: boolean }> {
  if (!CONTROL_PLANE_URL || !INSTANCE_TOKEN) {
    return { ok: false }
  }
  const res = await fetch(`${CONTROL_PLANE_URL}/instances/updates/apply`, {
    method: "POST",
    headers: { Authorization: `Bearer ${INSTANCE_TOKEN}` },
    signal: AbortSignal.timeout(15000),
  })
  return { ok: res.ok }
}

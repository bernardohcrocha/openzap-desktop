const { app, BrowserWindow, shell } = require("electron")
const { spawn } = require("child_process")
const path = require("path")
const http = require("http")

const WEB_PORT = 3000
const ENGINE_PORT = 2880

let win = null
let webProc = null
let engineProc = null

// --- Start Next.js server ---
function startWeb() {
  const cwd = path.join(__dirname, "..", "packages", "web")
  // dev mode: `next dev`, production: `next start`
  const isDev = !app.isPackaged
  const args = isDev ? ["next", "dev", "--port", String(WEB_PORT)] : ["next", "start", "--port", String(WEB_PORT)]

  webProc = spawn("npx", args, {
    cwd,
    shell: true,
    env: {
      ...process.env,
      OPENZAP_DATA_DIR: path.join(app.getPath("userData"), "data"),
      OPENZAP_ENGINE_URL: `http://localhost:${ENGINE_PORT}`,
    },
  })

  webProc.stdout?.on("data", (d) => process.stdout.write(`[web] ${d}`))
  webProc.stderr?.on("data", (d) => process.stderr.write(`[web] ${d}`))
}

// --- Start WhatsApp engine ---
function startEngine() {
  const engineEntry = path.join(__dirname, "..", "packages", "engine", "src", "index.ts")
  engineProc = spawn("npx", ["tsx", engineEntry], {
    shell: true,
    env: {
      ...process.env,
      PORT: String(ENGINE_PORT),
      SESSIONS_PATH: path.join(app.getPath("userData"), "sessions"),
    },
  })

  engineProc.stdout?.on("data", (d) => process.stdout.write(`[engine] ${d}`))
  engineProc.stderr?.on("data", (d) => process.stderr.write(`[engine] ${d}`))
}

// --- Wait for Next.js to be ready ---
function waitForPort(port, retries = 60) {
  return new Promise((resolve, reject) => {
    let attempts = 0
    const check = () => {
      const req = http.get(`http://localhost:${port}`, (res) => {
        if (res.statusCode < 500) resolve()
        else retry()
      })
      req.on("error", retry)
      req.end()
    }
    const retry = () => {
      if (++attempts >= retries) return reject(new Error(`Port ${port} not ready`))
      setTimeout(check, 1000)
    }
    check()
  })
}

// --- Create window ---
async function createWindow() {
  win = new BrowserWindow({
    width: 1280,
    height: 800,
    minWidth: 900,
    minHeight: 600,
    titleBarStyle: process.platform === "darwin" ? "hiddenInset" : "default",
    backgroundColor: "#f9fafb",
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
    },
  })

  // Show loading screen while Next.js boots
  win.loadURL(`data:text/html,<html style="background:#f9fafb;display:flex;align-items:center;justify-content:center;height:100vh;font-family:sans-serif;color:#9ca3af"><p>Iniciando OpenZap...</p></html>`)

  try {
    await waitForPort(WEB_PORT)
    win.loadURL(`http://localhost:${WEB_PORT}`)
  } catch (err) {
    win.loadURL(`data:text/html,<html style="background:#fef2f2;display:flex;align-items:center;justify-content:center;height:100vh;font-family:sans-serif;color:#dc2626"><p>Falha ao iniciar o servidor. Verifique o terminal.</p></html>`)
  }

  // Open external links in the system browser
  win.webContents.setWindowOpenHandler(({ url }) => {
    shell.openExternal(url)
    return { action: "deny" }
  })
}

// --- App lifecycle ---
app.whenReady().then(() => {
  startEngine()
  startWeb()
  createWindow()
})

app.on("window-all-closed", () => {
  webProc?.kill()
  engineProc?.kill()
  if (process.platform !== "darwin") app.quit()
})

app.on("activate", () => {
  if (BrowserWindow.getAllWindows().length === 0) createWindow()
})

app.on("before-quit", () => {
  webProc?.kill()
  engineProc?.kill()
})

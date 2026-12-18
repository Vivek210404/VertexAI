import "dotenv/config"
import express from "express"
import http from "node:http"
import { randomUUID } from "node:crypto"
import { execFile } from "node:child_process"
import { Server } from "socket.io"
import pty from "node-pty"
import redis from "../../shared/redis/redis.js"
import { consumeTicket, syncProject } from "./workspace.js"

const port = process.env.PORT || 8005
const origin = new URL(process.env.FRONTEND_URL || "http://localhost:5173").origin
const image = process.env.TERMINAL_SANDBOX_IMAGE
const local = !image && process.env.NODE_ENV !== "production" && !process.env.RENDER &&
  ["localhost", "127.0.0.1", "[::1]"].includes(new URL(origin).hostname)
const app = express()
export const server = http.createServer(app)
const io = new Server(server, {
  cors: { origin },
  allowRequest: (req, callback) => callback(null, req.headers.origin === origin)
})

function dimension(value, fallback, min, max) {
  return Number.isFinite(value) ? Math.min(max, Math.max(min, Math.floor(value))) : fallback
}

function startShell(root, cols, rows) {
  // A remote project must never run directly on the service host.
  const env = { TERM: "xterm-256color", FORCE_COLOR: "1" }
  for (const key of ["PATH", "HOME", "USERPROFILE", "SystemRoot", "TEMP", "TMP", "LANG", "PSModulePath"]) {
    if (process.env[key]) env[key] = process.env[key]
  }
  const options = { cwd: root, name: "xterm-256color", cols, rows, env }
  if (local) {
    const windows = process.platform === "win32"
    const shell = pty.spawn(windows ? "powershell.exe" : "bash", windows ? ["-NoProfile"] : ["--noprofile", "--norc"], options)
    return { shell, stop: () => shell.kill() }
  }
  if (!image || !process.getuid?.()) throw new Error("An isolated non-root terminal runner is required")
  const name = `vertex-${randomUUID()}`
  const shell = pty.spawn("docker", [
    "run", "--name", name, "--rm", "-it", "--init", "--network=none", "--cap-drop=ALL",
    "--security-opt=no-new-privileges", "--pids-limit=128", "--memory=512m", "--cpus=1",
    "--user", `${process.getuid()}:${process.getgid()}`, "-e", "HOME=/tmp",
    "--mount", `type=bind,source=${root},target=/workspace`, "-w", "/workspace",
    image, "bash"
  ], options)
  return { shell, stop: () => {
    execFile("docker", ["stop", "-t", "1", name], { timeout: 5000 }, () => {})
    shell.kill()
  } }
}

io.use(async (socket, next) => {
  if (!local && (!image || !process.getuid?.())) return next(new Error("Isolated terminal unavailable"))
  try {
    socket.data.grant = await consumeTicket(redis, socket.handshake.auth?.ticket)
    next()
  } catch {
    next(new Error("Terminal session unavailable. Reopen the terminal to retry."))
  }
})

io.on("connection", socket => {
  const grant = socket.data.grant
  let running
  let busy = false
  let pending = false
  const send = data => socket.emit("terminal:data", data)
  const fail = () => {
    send("\r\nTerminal session ended. Reopen the terminal to retry.\r\n")
    socket.disconnect(true)
  }
  const checkSession = setInterval(async () => {
    try {
      if (!await redis.exists(`session-${grant.sessionId}`)) fail()
    } catch {
      fail()
    }
  }, 30000)
  socket.once("disconnect", () => {
    clearInterval(checkSession)
    try { running?.stop() } catch { /* Already exited. */ }
    running = null
  })

  socket.once("terminal:init", async dimensions => {
    try {
      const cols = dimension(dimensions?.cols, 80, 20, 500)
      const rows = dimension(dimensions?.rows, 30, 5, 200)
      const root = await syncProject(grant)
      if (!socket.connected) return
      running = startShell(root, cols, rows)
      running.shell.onData(send)
      running.shell.onExit(({ exitCode }) => {
        running = null
        send(`\r\n[shell exited: ${exitCode}]\r\n`)
        socket.disconnect(true)
      })
      socket.emit("terminal:ready", { cols, rows })
      if (pending) await sync()
    } catch {
      fail()
    }
  })

  async function sync() {
    if (!running || busy) {
      pending = true
      return
    }
    busy = true
    try {
      do {
        pending = false
        await syncProject(grant)
      } while (pending && socket.connected)
      socket.emit("terminal:synced")
    } catch {
      send("\r\nProject sync failed. Check access, file names and local changes.\r\n")
    } finally {
      busy = false
    }
  }
  socket.on("terminal:sync", sync)
  socket.on("terminal:write", data => {
    if (typeof data !== "string") return
    try { running?.shell.write(data) } catch { fail() }
  })
  socket.on("terminal:resize", size => {
    try {
      running?.shell.resize(dimension(size?.cols, 80, 20, 500), dimension(size?.rows, 30, 5, 200))
    } catch { fail() }
  })
})

app.get("/health", (req, res) => res.json({ service: "terminal", enabled: local || Boolean(image && process.getuid?.()) }))
if (process.env.NODE_ENV !== "test") {
  server.listen(port, local ? "127.0.0.1" : "0.0.0.0", () => console.log(`Terminal listening on ${port}`))
}

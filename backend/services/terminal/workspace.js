import fs from "node:fs/promises"
import os from "node:os"
import path from "node:path"
import { createHash, randomUUID } from "node:crypto"
import { internalHeaders } from "../../shared/internal.js"

const fileService = process.env.FILE_SERVICE || "http://localhost:8003"
const workspaces = path.resolve(process.env.WORKSPACE_ROOT || path.join(os.tmpdir(), "vertex-ai"))
const pending = new Map()
const validId = id => typeof id === "string" && /^[a-f\d]{24}$/i.test(id)

export async function consumeTicket(redis, ticket) {
  if (typeof ticket !== "string" || !/^[a-f\d-]{36}$/i.test(ticket)) throw new Error("Invalid ticket")
  const grant = JSON.parse(await redis.getdel(`terminal-ticket-${ticket}`))
  if (!validId(grant?.projectId) || !validId(grant?.userId) || !grant.sessionId) {
    throw new Error("Invalid ticket")
  }
  const user = JSON.parse(await redis.get(`session-${grant.sessionId}`))
  if (user?._id !== grant.userId) throw new Error("Session expired")
  return grant
}

async function ensureDirectory(directory) {
  try {
    await fs.mkdir(directory, { mode: 0o700 })
  } catch (error) {
    if (error.code !== "EEXIST") throw error
    const stat = await fs.lstat(directory)
    if (!stat.isDirectory() || stat.isSymbolicLink()) throw new Error("Unsafe directory")
  }
}

function childPath(directory, name) {
  if (typeof name !== "string" || !name || name === "." || name === ".." ||
      /[\\/\x00-\x1f]/.test(name) || (process.platform === "win32" && /:|[. ]$/.test(name))) {
    throw new Error("Invalid file name")
  }
  return path.join(directory, name)
}

const digest = bytes => createHash("sha256").update(bytes).digest("hex")

async function statEntry(target) {
  const stat = await fs.lstat(target).catch(error => {
    if (error.code !== "ENOENT") throw error
  })
  if (stat?.isSymbolicLink()) throw new Error("Cannot sync through a link")
  return stat
}

async function replaceFile(target, content) {
  const temporary = path.join(path.dirname(target), `.sync-${randomUUID()}`)
  await fs.writeFile(temporary, content, { flag: "wx" })
  try {
    await fs.rename(temporary, target)
  } catch (error) {
    await fs.unlink(temporary).catch(() => {})
    throw error
  }
}

// Only prune files previously copied by the IDE and still identical to that
// copy. Leave shell-created files and local modifications alone.
async function removeMirror(target, entry) {
  const stat = await statEntry(target)
  if (!stat) return
  if (entry.children && stat.isDirectory()) {
    for (const child of entry.children) await removeMirror(childPath(target, child.name), child)
    await fs.rmdir(target).catch(error => {
      if (error.code !== "ENOTEMPTY") throw error
    })
  } else if (stat.isFile() && entry.hash === digest(await fs.readFile(target))) {
    await fs.unlink(target)
  }
}

export async function writeNodes(nodes, directory, previous = []) {
  const old = new Map(previous.map(entry => [entry.name, entry]))
  const names = new Set(nodes.map(node => node.name))
  for (const entry of previous) {
    if (!names.has(entry.name)) await removeMirror(childPath(directory, entry.name), entry)
  }

  const entries = []
  for (const node of nodes) {
    const { name } = node
    const target = childPath(directory, name)
    const last = old.get(name)
    if (last && last.type !== node.type) await removeMirror(target, last)
    if (node.type === "folder") {
      await ensureDirectory(target)
      const children = await writeNodes(node.children || [], target, last?.children)
      entries.push({ name, type: node.type, children })
    } else if (node.type === "file") {
      const content = node.content ?? ""
      const hash = digest(content)
      const stat = await statEntry(target)
      if (stat && !stat.isFile()) throw new Error("Workspace path conflict")
      if (!stat) {
        await replaceFile(target, content)
      } else if (last?.hash !== hash) {
        const current = digest(await fs.readFile(target))
        if (current !== hash && current !== last?.hash) throw new Error("Workspace file changed locally")
        if (current !== hash) await replaceFile(target, content)
      }
      entries.push({ name, type: node.type, hash })
    }
  }
  return entries
}

export function syncProject({ projectId, userId }) {
  if (!validId(projectId) || !validId(userId)) throw new Error("Invalid workspace")
  const root = path.join(workspaces, userId, projectId)
  // Serialize overlapping syncs from multiple tabs of the same project.
  const previous = pending.get(root) || Promise.resolve()
  const task = previous.catch(() => {}).then(async () => {
    const response = await fetch(`${fileService}/tree/${projectId}`, {
      headers: { ...internalHeaders(), "x-user-id": userId },
      redirect: "error",
      signal: AbortSignal.timeout(30000)
    })
    if (!response.ok) throw new Error("Project unavailable")
    const tree = await response.json()
    if (!Array.isArray(tree) || tree.length !== 1 || tree[0].type !== "folder" ||
        tree[0].owner !== userId || tree[0].projectId !== projectId) {
      throw new Error("Invalid project root")
    }
    await fs.mkdir(workspaces, { recursive: true, mode: 0o700 })
    await ensureDirectory(path.dirname(root))
    await ensureDirectory(root)
    const manifest = root + ".json"
    const previous = await statEntry(manifest) ? JSON.parse(await fs.readFile(manifest, "utf8")) : []
    const next = await writeNodes(tree[0].children, root, previous)
    await replaceFile(manifest, JSON.stringify(next))
    return root
  }).finally(() => {
    if (pending.get(root) === task) pending.delete(root)
  })
  pending.set(root, task)
  return task
}

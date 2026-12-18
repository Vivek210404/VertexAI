// Opt in with RUN_LOCAL_MONGO_TESTS=1 and mongod on PATH. This starts its own
// disposable database, never using the project's configured MongoDB or Redis.
import test from "node:test"
import assert from "node:assert/strict"
import { spawn } from "node:child_process"
import { once } from "node:events"
import { mkdtemp, rm } from "node:fs/promises"
import { createServer } from "node:net"
import { tmpdir } from "node:os"
import { basename, dirname, join, resolve } from "node:path"
import express from "express"
import File from "../models/file.model.js"
import files from "../routes/file.route.js"

async function temporaryMongo(t) {
  const path = await mkdtemp(join(tmpdir(), "vertex-files-test-"))
  const socket = createServer().listen(0, "127.0.0.1")
  await once(socket, "listening")
  const { port } = socket.address()
  await new Promise(resolve => socket.close(resolve))

  const mongo = spawn("mongod", [
    "--dbpath", path, "--bind_ip", "127.0.0.1", "--port", String(port),
    "--wiredTigerCacheSizeGB", "0.25"
  ], { windowsHide: true })
  t.after(async () => {
    if (mongo.exitCode === null && mongo.signalCode === null && mongo.pid) {
      const exited = once(mongo, "exit")
      mongo.kill()
      await exited
    }
    if (dirname(resolve(path)) === resolve(tmpdir()) && basename(path).startsWith("vertex-files-test-")) {
      await rm(path, { recursive: true, force: true, maxRetries: 5 })
    }
  })
  await new Promise((resolve, reject) => {
    mongo.once("error", reject)
    mongo.once("exit", code => reject(new Error("mongod stopped: " + code)))
    mongo.stdout.on("data", chunk => {
      if (chunk.toString().includes("Waiting for connections")) resolve()
    })
  })
  return `mongodb://127.0.0.1:${port}`
}

test("project and file lifecycle across separate MongoDB databases", {
  skip: process.env.RUN_LOCAL_MONGO_TESTS !== "1", timeout: 60000
}, async t => {
  const { default: projects } = await import("../../project/routes/project.route.js")
  const { default: Project } = await import("../../project/models/project.model.js")
  // node:test runs after hooks in declaration order. Disconnect the ODM
  // before the temporary database is stopped to avoid driver retry delays.
  t.after(async () => Promise.all([File.db.close(), Project.db.close()]))
  const uri = await temporaryMongo(t)
  await Promise.all([File.db.openUri(uri + "/files"), Project.db.openUri(uri + "/projects")])
  await Promise.all([File.init(), Project.init()])

  const app = express()
  app.use(express.json())
  app.use("/project", projects)
  app.use("/file", files)
  const server = app.listen(0, "127.0.0.1")
  await once(server, "listening")
  const base = "http://127.0.0.1:" + server.address().port
  const previous = process.env.PROJECT_SERVICE
  process.env.PROJECT_SERVICE = base + "/project"
  t.after(() => {
    if (previous === undefined) delete process.env.PROJECT_SERVICE
    else process.env.PROJECT_SERVICE = previous
    server.close()
  })
  const owner = "a".repeat(24)
  const request = async (method, path, body, user = owner) => {
    const result = await fetch(base + path, {
      method, body: JSON.stringify(body),
      headers: { "x-user-id": user, "content-type": "application/json" }
    })
    return { status: result.status, data: await result.json() }
  }
  const create = await request("POST", "/project", { name: "Demo" })
  const projectId = create.data.project._id
  const project = "/project/" + projectId
  await Promise.all([request("PATCH", project + "/star"), request("PATCH", project + "/star")])
  assert.equal((await request("GET", project)).data.project.starred, false)
  assert.equal((await request("PATCH", project + "/star")).data.project.starred, true)
  assert.equal((await request("GET", "/project/starred")).data.projects.length, 1)

  const root = () => request("POST", "/file/create-root-folder", { projectId })
  const [one, two] = await Promise.all([root(), root()])
  assert.equal(one.data._id, two.data._id)
  assert.equal(one.data.name, "Demo")
  const folder = await request("POST", "/file/create-folder", {
    parentId: one.data._id, projectId, name: "styles"
  })
  const params = { parentId: folder.data._id, projectId, name: "style.css", content: "initial" }
  const add = () => request("POST", "/file/create-file", params)
  const duplicates = await Promise.all([add(), add()])
  assert.deepEqual(duplicates.map(r => r.status).sort(), [201, 409])
  const file = duplicates.find(r => r.status === 201).data
  const update = "/file/update/" + file._id
  // Mongo timestamps have millisecond precision.
  await new Promise(resolve => setTimeout(resolve, 5))
  const saved = await request("POST", update, { content: "changed", expectedUpdatedAt: file.updatedAt })
  assert.equal(saved.data.content, "changed")
  assert.equal((await request("POST", update, {
    content: "stale", expectedUpdatedAt: file.updatedAt
  })).status, 409)
  const renamed = await request("POST", update, { name: "theme.css" })
  assert.equal(renamed.data.content, "changed")
  const tree = "/file/tree/" + projectId
  assert.equal((await request("GET", tree)).data[0].children[0].children[0].name, "theme.css")
  assert.equal((await request("GET", tree, undefined, "b".repeat(24))).status, 404)
  assert.equal((await request("GET", "/file/" + file._id + "?projectId=" + "c".repeat(24))).status, 404)
  assert.equal((await request("DELETE", "/file/" + folder.data._id)).status, 200)
  assert.equal((await request("GET", "/file/" + file._id)).status, 404)
  assert.equal((await request("DELETE", project)).status, 200)
  assert.equal((await request("GET", tree)).status, 404)
})

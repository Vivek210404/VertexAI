import test from "node:test"
import assert from "node:assert/strict"
import { once } from "node:events"
import express from "express"
import File from "../models/file.model.js"
import router from "../routes/file.route.js"

const owner = "1".repeat(24)
const projectId = "2".repeat(24)
const folderId = "3".repeat(24)
const fileId = "4".repeat(24)
const project = { _id: projectId, name: "Demo" }
const folder = { _id: folderId, owner, projectId, type: "folder", parentId: null }
const file = { ...folder, _id: fileId, type: "file", name: "a.txt", parentId: folderId }
const scope = { projectId, owner, isDeleted: false }

async function setup(t) {
  const app = express()
  app.use(express.json(), router)
  const server = app.listen(0, "127.0.0.1")
  await once(server, "listening")
  t.after(() => server.close())
  const localFetch = globalThis.fetch
  const lookup = t.mock.method(globalThis, "fetch", async () => Response.json({ project }))
  const request = (path, body, method = body ? "POST" : "GET") =>
    localFetch(`http://127.0.0.1:${server.address().port}${path}`, {
      method, headers: { "content-type": "application/json", "x-user-id": owner },
      body: JSON.stringify(body)
    })
  return { request, lookup }
}

test("root retries return the same root and deleted projects are inaccessible", async t => {
  const { request, lookup } = await setup(t)
  t.mock.method(File, "findOne", async () => folder)
  const existing = await request("/create-root-folder", { projectId })
  assert.deepEqual(await existing.json(), folder)
  lookup.mock.mockImplementation(async () => Response.json({}, { status: 404 }))
  assert.equal((await request("/" + folderId)).status, 404)
})

test("file creation requires a valid single name and owned parent in the same project", async t => {
  const { request } = await setup(t)
  const exists = t.mock.method(File, "exists", async () => null)
  const parent = { projectId, parentId: folderId }
  assert.equal((await request("/create-file", { ...parent, name: "folder/a" })).status, 400)
  assert.equal((await request("/create-file", { ...parent, name: "a" })).status, 404)
  assert.deepEqual(exists.mock.calls[0].arguments[0], { ...scope, _id: folderId, type: "folder" })
})

test("rename preserves contents, stale saves conflict, empty contents can be saved", async t => {
  const { request } = await setup(t)
  t.mock.method(File, "findOne", async () => file)
  t.mock.method(File, "exists", async () => null)
  const save = t.mock.method(File, "findOneAndUpdate", async () => file)
  assert.equal((await request("/update/" + fileId, { name: "b.css" })).status, 200)
  assert.deepEqual(save.mock.calls[0].arguments[1].$set, {
    name: "b.css", extension: "css", language: "css"
  })
  const expectedUpdatedAt = "2026-01-01T00:00:00.000Z"
  save.mock.mockImplementation(async () => null)
  assert.equal((await request("/update/" + fileId, { content: "", expectedUpdatedAt })).status, 409)
  const [filter, changes] = save.mock.calls[1].arguments
  assert.deepEqual(filter, { ...scope, _id: fileId, updatedAt: new Date(expectedUpdatedAt) })
  assert.deepEqual(changes.$set, { content: "", size: 0 })
})

test("delete protects root and soft-deletes only the selected subtree", async t => {
  const { request } = await setup(t)
  const select = t.mock.method(File, "findOne", async () => ({ ...folder }))
  const remove = id => request("/" + id, undefined, "DELETE")
  assert.equal((await remove(folderId)).status, 400)
  const childId = "5".repeat(24)
  select.mock.mockImplementation(async () => ({ ...folder, _id: childId, parentId: folderId }))
  t.mock.method(File, "find", async () => [folder, { ...file, parentId: childId }])
  const update = t.mock.method(File, "updateMany", async () => ({ matchedCount: 2 }))
  assert.equal((await remove(childId)).status, 200)
  assert.deepEqual(update.mock.calls[0].arguments, [
    { ...scope, _id: { $in: [childId, fileId] } }, { $set: { isDeleted: true } }
  ])
})

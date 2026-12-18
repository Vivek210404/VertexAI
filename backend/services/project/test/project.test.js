import test from "node:test"
import assert from "node:assert/strict"
import { once } from "node:events"
import express from "express"
import Project from "../models/project.model.js"
import router from "../routes/project.route.js"

test("project routes validate IDs and scope lookups and toggles to the owner", async t => {
  const owner = "1".repeat(24)
  const id = "2".repeat(24)
  const app = express()
  app.use(express.json(), router)
  const server = app.listen(0, "127.0.0.1")
  await once(server, "listening")
  t.after(() => server.close())
  const base = `http://127.0.0.1:${server.address().port}`
  const headers = { "x-user-id": owner, "content-type": "application/json" }
  const find = t.mock.method(Project, "findOne", async () => null)
  const toggle = t.mock.method(Project, "findOneAndUpdate", async () => ({ _id: id, starred: true }))

  assert.equal((await fetch(base + "/")).status, 401)
  assert.equal((await fetch(base + "/invalid", { headers })).status, 400)
  assert.equal((await fetch(base + "/", {
    headers, method: "POST", body: JSON.stringify({ name: " " })
  })).status, 400)

  assert.equal((await fetch(base + "/" + id + "/access", { headers })).status, 404)
  assert.deepEqual(find.mock.calls[0].arguments[0], { _id: id, owner })
  assert.equal(toggle.mock.callCount(), 0)
  const result = await fetch(base + "/" + id + "/star", { headers, method: "PATCH" })
  assert.equal((await result.json()).project.starred, true)
  assert.deepEqual(toggle.mock.calls[0].arguments[0], { _id: id, owner })
})

import test from "node:test"
import assert from "node:assert/strict"
import { mkdtemp, readFile, writeFile, rm, readdir } from "node:fs/promises"
import path from "node:path"
import os from "node:os"

test("sync scopes each project, handles renames and preserves shell edits", async t => {
  const root = await mkdtemp(path.join(os.tmpdir(), "vertex-sync-test-"))
  process.env.WORKSPACE_ROOT = root
  t.after(async () => {
    if (path.dirname(root) === path.resolve(os.tmpdir()) && path.basename(root).startsWith("vertex-sync-test-")) {
      await rm(root, { recursive: true, force: true })
    }
  })
  const { syncProject } = await import("../workspace.js")
  const grant = { projectId: "a".repeat(24), userId: "b".repeat(24) }
  const file = (name, content) => ({ type: "file", name, content })
  const folder = children => ({ type: "folder", name: "src", children })
  let children = [file("old.txt", "one"), folder([file("a.txt", "a")])]
  const lookup = t.mock.method(globalThis, "fetch", async () => Response.json([{
    owner: grant.userId, projectId: grant.projectId, type: "folder", children
  }]))
  assert.throws(() => syncProject({ ...grant, projectId: ".." }))
  lookup.mock.mockImplementationOnce(async () => Response.json([]))
  await assert.rejects(syncProject(grant))
  assert.deepEqual(await readdir(root), [])

  const dir = await syncProject(grant)
  const read = name => readFile(path.join(dir, name), "utf8")
  await writeFile(path.join(dir, "local.txt"), "unmanaged")
  await writeFile(path.join(dir, "src", "a.txt"), "edited")
  children = [file("new.txt", "one"), folder([file("a.txt", "a")])]
  await syncProject(grant)
  assert.equal(await read("new.txt"), "one")
  await assert.rejects(read("old.txt"), { code: "ENOENT" })
  assert.equal(await read("src/a.txt"), "edited")
  children = [file("new.txt", "two")]
  await syncProject(grant)
  assert.equal(await read("src/a.txt"), "edited")
  assert.equal(await read("local.txt"), "unmanaged")
  assert.equal(await read("new.txt"), "two")
  children = [file("new.txt", "two"), file("../other", "no")]
  await assert.rejects(syncProject(grant))
})

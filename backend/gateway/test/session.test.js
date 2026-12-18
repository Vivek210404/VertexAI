import test from "node:test"
import assert from "node:assert/strict"
import { once } from "node:events"
import express from "express"
import redis from "../../shared/redis/redis.js"
import { requireInternal } from "../../shared/internal.js"
import { consumeTicket } from "../../services/terminal/workspace.js"

async function start(t, app) {
    const server = app.listen(0, "127.0.0.1")
    await once(server, "listening")
    t.after(() => server.close())
    return `http://127.0.0.1:${server.address().port}`
}

test("gateway enforces sessions, internal credentials, CORS and one-use terminal tickets", async t => {
    process.env.NODE_ENV = "test"
    const origin = "https://workspace.example"
    process.env.FRONTEND_URL = origin + "/"
    process.env.INTERNAL_SERVICE_TOKEN = "test-only"
    const userId = "1".repeat(24)
    const projectId = "2".repeat(24)
    const keys = new Map([["session-example", JSON.stringify({ _id: userId })]])
    t.mock.method(redis, "get", async key => keys.get(key) ?? null)
    t.mock.method(redis, "set", async (key, value, mode, expiry) => {
        assert.equal(mode, "EX")
        assert.equal(expiry, 30)
        keys.set(key, value)
    })
    t.mock.method(redis, "del", async key => keys.delete(key))
    t.mock.method(redis, "getdel", async key => {
        const data = keys.get(key)
        keys.delete(key)
        return data ?? null
    })

    const upstream = express()
    upstream.use(requireInternal, express.json({ limit: "4mb" }))
    upstream.post("/login", (req, res) => res.cookie("session", "example", { httpOnly: true }).json({ _id: userId }))
    upstream.get("/user/me", (req, res) => res.json({ _id: req.headers["x-user-id"], cookie: req.headers.cookie }))
    upstream.post("/update/example", (req, res) => res.json({ length: req.body.content.length }))
    const service = await start(t, upstream)
    process.env.AUTH_SERVICE = process.env.FILE_SERVICE = service
    const { app } = await import("../index.js")
    const base = await start(t, app)
    const headers = { origin, cookie: "session=example", "x-user-id": "spoofed", "x-internal-token": "spoofed" }
    assert.equal((await fetch(service + "/user/me", { headers })).status, 403)
    assert.equal((await fetch(base + "/api/me")).status, 401)
    assert.equal(await (await fetch(base + "/api/me?optional=1")).json(), null)
    assert.equal((await fetch(base + "/api/auth/user/add-credits", { method: "POST", headers })).status, 404)
    assert.equal((await fetch(base + "/api/auth/logout", { method: "POST", headers: { origin: "https://other.example" } })).status, 403)
    const login = await fetch(base + "/api/auth/login", { method: "POST", headers: { origin } })
    assert.match(login.headers.get("set-cookie"), /session=example.*HttpOnly/)
    assert.equal(login.headers.get("access-control-allow-origin"), origin)
    assert.equal(login.headers.get("access-control-allow-credentials"), "true")
    const session = await fetch(base + "/api/me", { headers })
    assert.deepEqual(await session.json(), { _id: userId })
    const large = await fetch(base + "/api/file/update/example", {
        method: "POST", headers: { ...headers, "content-type": "application/json" },
        body: JSON.stringify({ content: "x".repeat(1200000) })
    })
    assert.deepEqual(await large.json(), { length: 1200000 })

    const ticketUrl = base + "/api/terminal/ticket/" + projectId
    assert.equal((await fetch(ticketUrl, { method: "POST" })).status, 401)
    const issue = async () => (await (await fetch(ticketUrl, { method: "POST", headers })).json()).ticket
    const ticket = await issue()
    const grant = await consumeTicket(redis, ticket)
    assert.equal(grant.projectId, projectId)
    assert.equal(grant.userId, userId)
    await assert.rejects(consumeTicket(redis, ticket))
    const stale = await issue()
    assert.equal((await fetch(base + "/api/auth/logout", { method: "POST", headers })).status, 200)
    await assert.rejects(consumeTicket(redis, stale))
    assert.equal((await fetch(base + "/api/me", { headers })).status, 401)
})

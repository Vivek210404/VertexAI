import assert from "node:assert/strict"
import { EventEmitter } from "node:events"
import test from "node:test"
import axios from "axios"
import { AIMessage, HumanMessage, ToolMessage } from "@langchain/core/messages"

process.env.AUTH_SERVICE = "http://auth.invalid"
process.env.FILE_SERVICE = "http://files.invalid"
process.env.OPENROUTER_API_KEY = "test"
process.env.INTERNAL_SERVICE_TOKEN = "test-token"

const { chat } = await import("../controllers/ai.controller.js")
const { default: llm } = await import("../utils/llm.js")
const { fileTools } = await import("../graph/tools.js")
const userId = "000000000000000000000001"
const projectId = "000000000000000000000002"
const fileId = "000000000000000000000003"

function setup(t) {
    const req = { headers: { "x-user-id": userId }, body: { projectId, message: "Generate a site" } }
    const events = []
    const res = Object.assign(new EventEmitter(), {
        statusCode: 200,
        status(code) { this.statusCode = code; return this },
        json(body) { this.body = body },
        setHeader() {},
        flushHeaders() { this.headersSent = true },
        write(data) {
            const [name, payload] = data.trim().split("\n")
            events.push({ type: name.slice(6), ...JSON.parse(payload.slice(5)) })
        },
        end() { this.writableEnded = true }
    })
    t.mock.method(axios, "request", async () => ({ data: [{ _id: "root", type: "folder", children: [] }] }))
    t.mock.method(axios, "post", async url => ({
        data: { _id: userId, credits: url.endsWith("deduct-credits") ? 90 : 100 }
    }))
    const model = { invoke: t.mock.fn(async () => new AIMessage("Done")) }
    t.mock.method(llm, "bindTools", () => model)
    return { req, res, events, model }
}

test("an inaccessible project or insufficient balance cannot start generation", async t => {
    const { req, res, model } = setup(t)
    axios.request.mock.mockImplementationOnce(async () => ({ data: [] }))
    await chat(req, res)
    assert.equal(res.statusCode, 404)
    assert.equal(axios.post.mock.callCount(), 0)
    axios.post.mock.mockImplementationOnce(async () => { throw { response: { status: 402 } } })
    await chat(req, res)
    assert.equal(res.statusCode, 402)
    assert.equal(axios.post.mock.callCount(), 1)
    assert.equal(model.invoke.mock.callCount(), 0)
    assert.equal(res.headersSent, undefined)
})

test("provider failure before output refunds the same request and closes the stream", async t => {
    const { req, res, events, model } = setup(t)
    model.invoke.mock.mockImplementation(async () => { throw new Error("provider error") })
    await chat(req, res)
    assert.deepEqual(events.map(e => e.type), ["start", "credits", "credits", "error"])
    assert.equal(events[2].user.credits, 100)
    assert.ok(res.writableEnded)
    const [charge, refund] = axios.post.mock.calls.map(call => call.arguments)
    assert.equal(charge[1].amount, 10)
    assert.equal(charge[2].headers["x-internal-token"], "test-token")
    assert.equal(refund[0], "http://auth.invalid/user/refund-credits")
    assert.deepEqual(refund[1], { userId, requestId: charge[1].requestId })
})

test("long generations keep each tool message together with its matching call", async t => {
    const { req, res, events, model } = setup(t)
    req.body.history = [{ role: "user", content: "old conversation" }]
    let count = 0
    let orphan = false
    let lostPrompt = false
    model.invoke.mock.mockImplementation(async messages => {
        const ids = new Set()
        for (const message of messages) {
            for (const call of message.tool_calls ?? []) ids.add(call.id)
            if (ToolMessage.isInstance(message) && !ids.has(message.tool_call_id)) orphan = true
        }
        if (!messages.some(m => HumanMessage.isInstance(m) && m.content === req.body.message)) lostPrompt = true
        if (++count > 7) return new AIMessage("Done")
        const calls = [1, 2].map(n => ({ id: `call-${count}-${n}`, name: "get_tree", args: {} }))
        return new AIMessage({ content: "", tool_calls: calls })
    })
    await chat(req, res)
    assert.equal(count, 8)
    assert.equal(orphan, false)
    assert.equal(lostPrompt, false)
    assert.equal(events.at(-1).type, "done")
    assert.equal(axios.post.mock.callCount(), 1)
    assert.ok(res.writableEnded)
})

test("a file update is scoped to this project and the revision just read", async t => {
    setup(t)
    const file = { _id: fileId, type: "file", name: "a.js", updatedAt: "2026-01-01T00:00:00.000Z" }
    axios.request.mock.mockImplementation(async () => ({ data: file }))
    const tools = Object.fromEntries(fileTools({ projectId, userId }).map(item => [item.name, item]))
    const update = { fileId, name: "a.js", content: "" }
    await assert.rejects(tools.update_file.invoke(update), /get_file/)
    await tools.get_file.invoke({ fileId })
    await tools.update_file.invoke(update)
    await tools.delete_file.invoke({ fileId })
    for (const { arguments: [config] } of axios.request.mock.calls) {
        assert.equal(config.headers["x-user-id"], userId)
        assert.equal(config.headers["x-internal-token"], "test-token")
        assert.deepEqual(config.params, { projectId, type: "file" })
    }
    const body = axios.request.mock.calls[1].arguments[0].data
    assert.equal(body.expectedUpdatedAt, file.updatedAt)
    assert.equal(body.content, "")
})

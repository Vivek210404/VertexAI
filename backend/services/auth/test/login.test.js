import test from "node:test"
import assert from "node:assert/strict"
import { generateKeyPairSync } from "node:crypto"
import { getAuth } from "firebase-admin/auth"
import redis from "../../../shared/redis/redis.js"
import User from "../models/user.model.js"

test("Firebase login creates a session only for a verified identity and returns current balances", async t => {
    const { privateKey } = generateKeyPairSync("rsa", { modulusLength: 2048 })
    process.env.FIREBASE_SERVICE_ACCOUNT_JSON = JSON.stringify({
        project_id: "test-only",
        client_email: "test@example.org",
        private_key: privateKey.export({ type: "pkcs8", format: "pem" })
    })
    process.env.NODE_ENV = "production"
    const { app } = await import("../config/firebase.js")
    const { login, getCurrentUser } = await import("../controllers/auth.controller.js")
    const verify = t.mock.method(getAuth(app), "verifyIdToken", async () => {
        throw new Error("Rejected")
    })
    const identity = { uid: "user", email: "person@example.org", email_verified: true }
    const account = { _id: "a".repeat(24), name: "person", email: identity.email, credits: 100 }
    t.mock.method(User, "findOneAndUpdate", async (filter, changes) => {
        assert.deepEqual(filter, { firebaseUid: identity.uid })
        assert.equal(changes.$set.name, account.name)
        return account
    })
    t.mock.method(User, "findById", async id => id === account._id && { ...account, credits: 90 })
    const sessions = new Map()
    t.mock.method(redis, "set", async (key, value, mode, seconds) => {
        assert.equal(mode, "EX")
        assert.equal(seconds, 604800)
        sessions.set(key, JSON.parse(value))
    })
    const res = () => ({
        statusCode: 200,
        status(code) { this.statusCode = code; return this },
        cookie(name, value, settings) { this.session = { name, value, settings } },
        json(data) { this.data = data; return this }
    })
    const req = { body: { token: "fake" } }
    assert.equal((await login({}, res())).statusCode, 400)
    assert.equal((await login(req, res())).statusCode, 401)
    verify.mock.mockImplementationOnce(async () => ({ ...identity, email_verified: false }))
    assert.equal((await login(req, res())).statusCode, 403)
    assert.equal(sessions.size, 0)
    verify.mock.mockImplementationOnce(async () => identity)
    const result = await login(req, res())
    assert.equal(result.statusCode, 200)
    const { name, value, settings } = result.session
    assert.equal(name, "session")
    assert.equal(settings.httpOnly, true)
    assert.equal(settings.secure, true)
    assert.equal(settings.sameSite, "none")
    assert.deepEqual(sessions.get("session-" + value), { _id: account._id })
    const current = await getCurrentUser({ headers: { "x-user-id": account._id } }, res())
    assert.equal(current.data.credits, 90)
})

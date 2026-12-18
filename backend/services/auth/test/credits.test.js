import assert from "node:assert/strict"
import { randomUUID } from "node:crypto"
import test from "node:test"
import { Types } from "mongoose"
import { addCredits, deductCredits, refundCredits } from "../controllers/credits.js"
import User from "../models/user.model.js"

const userId = "abcdef123456789012345678"

// Mock at the collection boundary so Mongoose still casts queries and updates.
function account(t, credits = 10) {
    const row = { _id: new Types.ObjectId(userId), credits, aiCharges: [], creditedOrderIds: [] }
    function matches(query) {
        if (!row._id.equals(query._id) || query.credits?.$gte > row.credits) return false
        return ["aiCharges", "creditedOrderIds"].every(field => {
            const filter = query[field]
            if (filter === undefined) return true
            return filter.$ne ? !row[field].includes(filter.$ne) : row[field].includes(filter)
        })
    }
    t.mock.method(User.collection, "findOne", async query => matches(query) ? { ...row } : null)
    t.mock.method(User.collection, "findOneAndUpdate", async (query, update, options) => {
        if (!matches(query)) return null
        assert.equal(options.returnDocument, "after")
        if (Array.isArray(update)) {
            const fields = update[0].$set
            const [condition, current, requested] = fields.plan.$cond
            assert.deepEqual(condition, { $eq: ["$plan", "team"] })
            row.credits += fields.credits.$add[1]
            row.plan = row.plan === condition.$eq[1] ? current : requested
            row.creditedOrderIds.push(...fields.creditedOrderIds.$concatArrays[1])
            return { ...row }
        }
        row.credits += update.$inc.credits
        if (update.$push) {
            const { $each, $slice } = update.$push.aiCharges
            row.aiCharges = [...row.aiCharges, ...$each].slice($slice)
        }
        if (update.$pull) row.aiCharges = row.aiCharges.filter(id => id !== update.$pull.aiCharges)
        return { ...row }
    })
    return row
}

function call(handler, data) {
    return handler({ body: { userId, ...data } }, {
        statusCode: 200,
        status(code) { this.statusCode = code; return this },
        json(body) { return { code: this.statusCode, body } }
    })
}

test("concurrent AI debits respect the balance and a refund applies once", async t => {
    const row = account(t)
    const charge = { requestId: randomUUID(), amount: 10 }
    const results = await Promise.all([call(deductCredits, charge), call(deductCredits, charge)])
    for (const result of results) {
        assert.equal(result.body.credits, 0)
        assert.equal(result.body.aiCharges, undefined)
    }
    assert.equal((await call(deductCredits, { ...charge, requestId: randomUUID() })).code, 402)
    assert.equal((await call(refundCredits, { requestId: randomUUID() })).body.credits, 0)
    await Promise.all([call(refundCredits, charge), call(refundCredits, charge)])
    assert.equal(row.credits, 10)
    assert.deepEqual(row.aiCharges, [])
})

test("duplicate payment callbacks cannot grant credits twice or downgrade a later plan", async t => {
    const row = account(t)
    const order = { plan: "pro", credits: 500, orderId: "order_first" }
    await Promise.all([call(addCredits, order), call(addCredits, order)])
    assert.equal(row.credits, 510)
    await call(addCredits, { plan: "team", credits: 2000, orderId: "order_second" })
    const result = await call(addCredits, order)
    assert.equal(result.body.credits, 2510)
    assert.equal(result.body.plan, "team")
    assert.equal(result.body.creditedOrderIds, undefined)
    const latePro = await call(addCredits, { ...order, orderId: "order_late" })
    assert.equal(latePro.body.credits, 3010)
    assert.equal(latePro.body.plan, "team")
})

test("invalid credit amounts are rejected before any database write", async t => {
    account(t)
    for (const amount of [-10, 0, 0.1, 11, "10", undefined]) {
        assert.equal((await call(deductCredits, { amount, requestId: randomUUID() })).code, 400)
    }
    assert.equal((await call(addCredits, { credits: 2000, plan: "pro", orderId: "order_123" })).code, 400)
    assert.equal(User.collection.findOneAndUpdate.mock.callCount(), 0)
})

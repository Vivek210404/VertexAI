import assert from "node:assert/strict"
import { createHmac } from "node:crypto"
import test from "node:test"
import axios from "axios"

process.env.RAZORPAY_KEY_ID = "test"
process.env.RAZORPAY_KEY_SECRET = "test-secret"
process.env.INTERNAL_SERVICE_TOKEN = "test-token"
process.env.AUTH_SERVICE = "http://auth.invalid"
const { default: Payment } = await import("../models/payment.model.js")
const { default: razorpay } = await import("../config/razorpay.js")
const { createOrder, verify } = await import("../controllers/payment.controllers.js")

const userId = "abcdef123456789012345678"
const orderId = "order_123"
const paymentId = "pay_456"
const signed = {
    razorpay_order_id: orderId,
    razorpay_payment_id: paymentId,
    razorpay_signature: createHmac("sha256", process.env.RAZORPAY_KEY_SECRET)
        .update(`${orderId}|${paymentId}`).digest("hex")
}

function call(handler, body) {
    return handler({ headers: { "x-user-id": userId }, body }, {
        status(code) { this.code = code; return this },
        json(data) { return { code: this.code, data } }
    })
}

function setup(t) {
    const order = { _id: "1", userId, razorpayOrderId: orderId, status: "created",
        amount: 29900, currency: "INR", plan: "pro", credits: 500 }
    const receipt = { id: paymentId, order_id: orderId, amount: 29900, currency: "INR", status: "captured" }
    t.mock.method(Payment, "findOne", async filter =>
        order.userId === filter.userId && order.razorpayOrderId === filter.razorpayOrderId ? { ...order } : null)
    t.mock.method(Payment, "updateOne", async (_, update) => Object.assign(order, update.$set))
    t.mock.method(razorpay.payments, "fetch", async () => receipt)
    t.mock.method(axios, "post", async () => ({ data: { _id: userId, credits: 500, plan: "pro" } }))
    return { order, receipt }
}

test("order creation uses server-side pricing and rejects inherited plan names", async t => {
    t.mock.method(razorpay.orders, "create", async order => ({ ...order, id: orderId }))
    t.mock.method(Payment, "create", async () => ({}))
    assert.equal((await call(createOrder, { plan: "constructor" })).code, 400)
    const result = await call(createOrder, { plan: "team", amount: 1, credits: 9999 })
    assert.equal(result.code, 201)
    assert.equal(result.data.order.amount, 79900)
    assert.equal(result.data.plan.credits, 2000)
    assert.equal(razorpay.orders.create.mock.callCount(), 1)
})

test("untrusted, uncaptured and mismatched callbacks leave the order retryable", async t => {
    const { order, receipt } = setup(t)
    assert.equal((await call(verify, { ...signed, razorpay_signature: "0".repeat(64) })).code, 400)
    assert.equal(razorpay.payments.fetch.mock.callCount(), 0)
    receipt.status = "authorized"
    assert.equal((await call(verify, signed)).code, 409)
    receipt.status = "captured"
    receipt.amount = 99
    assert.equal((await call(verify, signed)).code, 400)
    assert.equal(order.status, "created")
    assert.equal(axios.post.mock.callCount(), 0)
})

test("failed grant can retry with the same order ID and only then marks the order paid", async t => {
    const { order } = setup(t)
    axios.post.mock.mockImplementationOnce(async () => { throw new Error("timeout") })
    assert.equal((await call(verify, signed)).code, 503)
    assert.equal(order.status, "created")
    assert.equal((await call(verify, signed)).code, 200)
    assert.equal(order.status, "paid")
    assert.equal((await call(verify, signed)).code, 200)
    assert.equal(Payment.updateOne.mock.callCount(), 1)
    for (const { arguments: [url, body, opts] } of axios.post.mock.calls) {
        assert.equal(url, "http://auth.invalid/user/add-credits")
        assert.deepEqual(body, { userId, credits: 500, plan: "pro", orderId })
        assert.equal(opts.headers["x-internal-token"], "test-token")
    }
})

test("paid orders from before idempotent grants never mint new credits", async t => {
    const { order } = setup(t)
    order.status = "paid"
    order.razorpayPaymentId = paymentId
    assert.equal((await call(verify, signed)).code, 409)
    assert.equal(axios.post.mock.callCount(), 0)
})

import crypto from "node:crypto"
import razorpay from "../config/razorpay.js"
import Payment from "../models/payment.model.js"
import { addCredits } from "../utils/updateCredits.js"

const plans = {
    pro: { name: "Pro", amount: 29900, credits: 500 },
    team: { name: "Team", amount: 79900, credits: 2000 }
}

export const createOrder = async (req, res) => {
    const userId = req.headers["x-user-id"]
    if (!userId) return res.status(401).json({ message: "Sign in to create an order." })
    if (req.body?.userId !== undefined && req.body.userId !== userId) {
        return res.status(409).json({ message: "Your account changed. Refresh before checking out." })
    }

    const { plan } = req.body ?? {}
    if (typeof plan !== "string" || !Object.hasOwn(plans, plan)) {
        return res.status(400).json({ message: "Unknown plan." })
    }
    const selectedPlan = plans[plan]
    try {
        const order = await razorpay.orders.create({
            amount: selectedPlan.amount,
            currency: "INR",
            receipt: crypto.randomUUID(),
            notes: { userId, plan }
        })

        await Payment.create({
            userId,
            plan,
            credits: selectedPlan.credits,
            amount: selectedPlan.amount,
            razorpayOrderId: order.id,
            currency: "INR",
            status: "created"
        })

        return res.status(201).json({
            order: { id: order.id, amount: order.amount, currency: order.currency },
            plan: { name: selectedPlan.name, credits: selectedPlan.credits },
            key_id: process.env.RAZORPAY_KEY_ID
        })
    } catch {
        return res.status(503).json({ message: "Could not create the payment order." })
    }
}

export const verify = async (req, res) => {
    const userId = req.headers["x-user-id"]
    if (!userId) return res.status(401).json({ message: "Sign in to verify payment." })

    const {
        razorpay_order_id: orderId,
        razorpay_payment_id: paymentId,
        razorpay_signature: signature
    } = req.body ?? {}
    if (typeof orderId !== "string" || !/^order_[a-zA-Z0-9]+$/.test(orderId) ||
        typeof paymentId !== "string" || !/^pay_[a-zA-Z0-9]+$/.test(paymentId) ||
        typeof signature !== "string" || !/^[a-f0-9]{64}$/i.test(signature)) {
        return res.status(400).json({ message: "Invalid payment details." })
    }

    try {
        const payment = await Payment.findOne({ razorpayOrderId: orderId, userId })
        if (!payment) return res.status(404).json({ message: "Order not found." })

        const expected = crypto.createHmac("sha256", process.env.RAZORPAY_KEY_SECRET)
            .update(`${payment.razorpayOrderId}|${paymentId}`).digest()
        if (!crypto.timingSafeEqual(expected, Buffer.from(signature, "hex"))) {
            return res.status(400).json({ message: "Invalid payment signature." })
        }

        if (payment.status === "paid") {
            // Old paid orders predate idempotent grants and must never grant again.
            if (!payment.creditedAt || payment.razorpayPaymentId !== paymentId) {
                return res.status(409).json({ message: "Order already verified." })
            }
        } else {
            const receipt = await razorpay.payments.fetch(paymentId)
            if (receipt.id !== paymentId || receipt.order_id !== payment.razorpayOrderId ||
                receipt.amount !== payment.amount || receipt.currency !== payment.currency ||
                receipt.amount_refunded > 0) {
                return res.status(400).json({ message: "Payment does not match this order." })
            }
            if (receipt.status !== "captured") {
                return res.status(409).json({ message: "Payment has not been captured yet." })
            }
        }

        // Auth atomically grants credits once per order. If either service goes
        // down after that write, the same signed callback can safely be retried.
        const user = await addCredits({ userId, credits: payment.credits, plan: payment.plan, orderId })
        if (payment.status !== "paid") {
            await Payment.updateOne(
                { _id: payment._id, status: { $ne: "paid" } },
                { $set: { status: "paid", razorpayPaymentId: paymentId, creditedAt: new Date() } }
            )
        }
        return res.status(200).json({ message: "Payment verified.", user })
    } catch {
        return res.status(503).json({ message: "Could not confirm payment. Retry verification without paying again." })
    }
}

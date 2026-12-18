import User from "../models/user.model.js"

export const toSessionUser = ({ _id, name, email, avatar, credits, plan }) =>
    ({ _id, name, email, avatar, credits, plan: plan || "free" })

const validUser = id => typeof id === "string" && /^[a-f\d]{24}$/i.test(id)
const validRequest = id => typeof id === "string" && /^[a-f\d-]{36}$/i.test(id)
const cost = 10

export const deductCredits = async (req, res) => {
    const { userId, amount, requestId } = req.body || {}
    if (!validUser(userId) || amount !== cost || !validRequest(requestId)) {
        return res.status(400).json({ message: "Invalid credit request" })
    }
    // Only outstanding charges are refundable. Bound the retry history per user.
    const user = await User.findOneAndUpdate(
        { _id: userId, credits: { $gte: cost }, aiCharges: { $ne: requestId } },
        { $inc: { credits: -cost }, $push: { aiCharges: { $each: [requestId], $slice: -500 } } },
        { returnDocument: "after" }
    )
    if (!user) {
        const current = await User.findOne({ _id: userId, aiCharges: requestId })
        if (current) return res.json(toSessionUser(current))
        return res.status(402).json({ message: "Insufficient credits" })
    }
    return res.json(toSessionUser(user))
}

export const refundCredits = async (req, res) => {
    const { userId, requestId } = req.body || {}
    if (!validUser(userId) || !validRequest(requestId)) {
        return res.status(400).json({ message: "Invalid refund request" })
    }
    const user = await User.findOneAndUpdate(
        { _id: userId, aiCharges: requestId },
        { $inc: { credits: cost }, $pull: { aiCharges: requestId } },
        { returnDocument: "after" }
    ) || await User.findById(userId)
    if (!user) return res.status(404).json({ message: "User not found" })
    return res.json(toSessionUser(user))
}

export const addCredits = async (req, res) => {
    const { userId, credits, plan, orderId } = req.body || {}
    if (!validUser(userId) || typeof orderId !== "string" || !/^order_[a-z0-9_-]{1,100}$/i.test(orderId) ||
        !((plan === "pro" && credits === 500) || (plan === "team" && credits === 2000))) {
        return res.status(400).json({ message: "Invalid order" })
    }
    // A payment may be retried after a response was lost. Record the ID and
    // change the balance together, so a retry cannot apply the order twice.
    // A delayed Pro callback must still grant credits without downgrading Team.
    const user = await User.findOneAndUpdate(
        { _id: userId, creditedOrderIds: { $ne: orderId } },
        [{ $set: {
            credits: { $add: ["$credits", credits] },
            plan: { $cond: [{ $eq: ["$plan", "team"] }, "team", plan] },
            creditedOrderIds: { $concatArrays: [{ $ifNull: ["$creditedOrderIds", []] }, [orderId]] }
        } }],
        { returnDocument: "after", updatePipeline: true }
    ) || await User.findById(userId)
    if (!user) return res.status(404).json({ message: "User not found" })
    return res.json(toSessionUser(user))
}

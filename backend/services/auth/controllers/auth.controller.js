import { app } from "../config/firebase.js"
import { getAuth } from "firebase-admin/auth"
import User from "../models/user.model.js"
import { randomUUID } from "node:crypto"
import redis from "../../../shared/redis/redis.js"
import { toSessionUser } from "./credits.js"

export const login = async (req, res) => {
    const token = req.body?.token
    if (!token || typeof token !== "string") {
        return res.status(400).json({ message: "Missing sign-in token" })
    }

    let decoded
    try {
        decoded = await getAuth(app).verifyIdToken(token)
    } catch {
        return res.status(401).json({ message: "Invalid or expired sign-in token" })
    }
    if (!decoded.email || !decoded.email_verified) {
        return res.status(403).json({ message: "A verified email address is required" })
    }

    try {
        const user = await User.findOneAndUpdate(
            { firebaseUid: decoded.uid },
            { $set: {
                name: decoded.name?.trim() || decoded.email.split("@")[0],
                email: decoded.email,
                avatar: decoded.picture || ""
            } },
            { upsert: true, returnDocument: "after", runValidators: true }
        )
        const sessionId = randomUUID()
        const lifetime = 7 * 24 * 60 * 60
        await redis.set(`session-${sessionId}`, JSON.stringify({ _id: user._id }), "EX", lifetime)
        res.cookie("session", sessionId, {
            httpOnly: true,
            secure: process.env.NODE_ENV === "production",
            sameSite: process.env.NODE_ENV === "production" ? "none" : "strict",
            path: "/",
            maxAge: lifetime * 1000
        })
        return res.json(toSessionUser(user))
    } catch (error) {
        if (error.code === 11000) return res.status(409).json({ message: "Account already exists" })
        return res.status(503).json({ message: "Could not start your session. Please retry." })
    }
}

// Read the current balance for every session, including other devices.
export const getCurrentUser = async (req, res) => {
    const user = await User.findById(req.headers["x-user-id"])
    if (!user) return res.status(401).json({ message: "Account unavailable" })
    return res.json(toSessionUser(user))
}

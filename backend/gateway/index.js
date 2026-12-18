import "dotenv/config"
import express from "express"
import cors from "cors"
import cookieParser from "cookie-parser"
import morgan from "morgan"
import { randomUUID } from "node:crypto"
import { protect } from "./middleware/protect.js"
import { proxyWithHeader } from "./utils/proxyWithHeaders.js"
import redis from "../shared/redis/redis.js"

export const app = express()
const origin = new URL(process.env.FRONTEND_URL || "http://localhost:5173").origin

app.use(cors({ origin, credentials: true }))
app.use(cookieParser())
app.use(morgan("dev"))
app.use("/api", (req, res, next) => {
    res.set("Cache-Control", "no-store")
    if (req.headers.origin && req.headers.origin !== origin) {
        return res.status(403).json({ message: "Origin not allowed" })
    }
    next()
})

// Never proxy arbitrary paths into the private account and credits API.
app.post("/api/auth/login", proxyWithHeader(process.env.AUTH_SERVICE, "/login"))
app.post("/api/auth/logout", async (req, res) => {
    try {
        const sessionId = req.cookies?.session
        if (sessionId) await redis.del(`session-${sessionId}`)
        res.clearCookie("session", {
            httpOnly: true,
            secure: process.env.NODE_ENV === "production",
            sameSite: process.env.NODE_ENV === "production" ? "none" : "strict",
            path: "/"
        })
        return res.json({ message: "Logout successful" })
    } catch {
        return res.status(503).json({ message: "Logout failed" })
    }
})
app.get("/api/me", protect, proxyWithHeader(process.env.AUTH_SERVICE, "/user/me"))
app.post("/api/terminal/ticket/:projectId", protect, async (req, res) => {
    const { projectId } = req.params
    if (!/^[a-f\d]{24}$/i.test(projectId)) return res.status(400).json({ message: "Invalid project" })
    const ticket = randomUUID()
    try {
        await redis.set(`terminal-ticket-${ticket}`, JSON.stringify({
            projectId, userId: req.user._id, sessionId: req.cookies.session
        }), "EX", 30)
        return res.json({ ticket })
    } catch {
        return res.status(503).json({ message: "Terminal unavailable" })
    }
})
app.use("/api/project", protect, proxyWithHeader(process.env.PROJECT_SERVICE))
app.use("/api/file", protect, proxyWithHeader(process.env.FILE_SERVICE))
app.use("/api/ai", protect, proxyWithHeader(process.env.AI_SERVICE))
app.use("/api/payment", protect, proxyWithHeader(process.env.PAYMENT_SERVICE))
app.get("/", (req, res) => res.json({ message: "hello from gateway" }))
app.use((error, req, res, next) => {
    if (res.headersSent) return next(error)
    if (error.status === 413) return res.status(413).json({ message: "Request too large" })
    res.status(502).json({ message: "Upstream service unavailable" })
})

if (process.env.NODE_ENV !== "test") {
    const port = process.env.PORT || 8000
    app.listen(port, () => console.log(`gateway started at ${port}`))
}

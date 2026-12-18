import redis from "../../shared/redis/redis.js"

export const protect = async (req, res, next) => {
    const sessionId = req.cookies?.session
    const unauthorized = () => {
        if (req.path === "/api/me" && req.query.optional === "1") return res.json(null)
        return res.status(401).json({ message: "Unauthorized" })
    }
    if (!sessionId) return unauthorized()
    try {
        const result = await redis.get(`session-${sessionId}`)
        if (!result) return unauthorized()
        req.user = JSON.parse(result)
        if (!req.user?._id) return unauthorized()
        next()
    } catch {
        return res.status(503).json({ message: "Session service unavailable" })
    }
}

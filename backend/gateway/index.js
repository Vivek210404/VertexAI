import express from "express"
import dotenv from "dotenv"
dotenv.config()
import cors from "cors"
import cookieParser from "cookie-parser"
import morgan from "morgan"
import proxy from "express-http-proxy"
import { protect } from "./middleware/protect.js"
import { getCurrentUser } from "./controllers/user.controller.js"
import { proxyWithHeader } from "./utils/proxyWithHeaders.js"
import redis from "../shared/redis/redis.js"
const port=process.env.PORT || 8000

const app=express()
app.use(cors({
    origin: process.env.FRONTEND_URL,
    credentials: true
}))

app .use(cookieParser());
app.use(morgan("dev"))

app.get("/api/auth/logout", async (req, res) => {
    try {
        const sessionId = req.cookies?.session
        if (sessionId) await redis.del(`session-${sessionId}`)
        res.clearCookie("session", {
            httpOnly: true,
            secure: process.env.NODE_ENV === "production",
            sameSite: process.env.NODE_ENV === "production" ? "none" : "strict",
            path: "/"
        })
        return res.json({ message: "logout successfully" })
    } catch (error) {
        return res.status(500).json({ message: "Logout failed" })
    }
})
app.use("/api/auth",proxy(process.env.AUTH_SERVICE))
app.use("/api/project",protect,proxyWithHeader(process.env.PROJECT_SERVICE))
app.use("/api/file",protect,proxyWithHeader(process.env.FILE_SERVICE))
app.use("/api/ai", protect, proxyWithHeader(process.env.AI_SERVICE))
app.use("/api/payment", protect, proxyWithHeader(process.env.PAYMENT_SERVICE))
app.get("/api/me",protect,getCurrentUser)
app.get("/",(req,res)=>{
    res.json({"message":"hello from gateway"});
})

app.listen(port,()=>{
    console.log(`gateway started at ${port}`)
})

import "dotenv/config"
import express from "express"
import { mountService } from "../../shared/service.js"
import router from "./routes/ai.routes.js"

const app = express()
const port = process.env.PORT || 8004
mountService(app, "ai", router, express.json({ limit: "4mb" }))

app.listen(port, () => console.log(`ai listening on ${port}`))

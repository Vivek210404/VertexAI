import "dotenv/config"
import express from "express"
import { mountService } from "../../shared/service.js"
import { connectDb } from "./config/db.js"
import router from "./routes/auth.route.js"

const app = express()
const port = process.env.PORT || 8001
mountService(app, "auth", router, express.json())

await connectDb()
app.listen(port, () => console.log(`auth listening on ${port}`))

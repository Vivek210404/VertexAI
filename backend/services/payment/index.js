import "dotenv/config"
import express from "express"
import { mountService } from "../../shared/service.js"
import { connectDb } from "./config/db.js"
import router from "./routes/payment.route.js"

const app = express()
const port = process.env.PORT || 8006
mountService(app, "payment", router, express.json())

await connectDb()
app.listen(port, () => console.log(`payment listening on ${port}`))

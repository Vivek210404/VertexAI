import "dotenv/config"
import express from "express"
import { mountService } from "../../shared/service.js"
import { connectDb } from "./config/db.js"
import router from "./routes/file.route.js"
import File from "./models/file.model.js"

const app = express()
const port = process.env.PORT || 8003
mountService(app, "file", router, express.json({ limit: "4mb" }))

await connectDb()
await File.init()
app.listen(port, () => console.log(`file listening on ${port}`))

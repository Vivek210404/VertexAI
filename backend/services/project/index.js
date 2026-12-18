import "dotenv/config"
import express from "express"
import { mountService } from "../../shared/service.js"
import { connectDb } from "./config/db.js"
import router from "./routes/project.route.js"

const app = express()
const port = process.env.PORT || 8002
mountService(app, "project", router, express.json())

await connectDb()
app.listen(port, () => console.log(`project listening on ${port}`))

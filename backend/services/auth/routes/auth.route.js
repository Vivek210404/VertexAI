import express from "express"
import { login, getCurrentUser } from "../controllers/auth.controller.js"
import { addCredits, deductCredits, refundCredits } from "../controllers/credits.js"

const router = express.Router()
router.post("/login", login)
router.get("/user/me", getCurrentUser)
router.post("/user/deduct-credits", deductCredits)
router.post("/user/refund-credits", refundCredits)
router.post("/user/add-credits", addCredits)

export default router

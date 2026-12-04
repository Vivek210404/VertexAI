import { app } from "../config/firebase.js"
import { getAuth } from "firebase-admin/auth"
import User from "../models/user.model.js"
import crypto from "crypto"
import redis from "../../../shared/redis/redis.js"

const toSessionUser = (user) => ({
  _id: user._id,
  name: user.name,
  email: user.email,
  avatar: user.avatar,
  credits: user.credits,
  plan: user.plan || "free"
})

const refreshSessionUser = async (user) => {
  const sessionId = await redis.get(`user-session-${user._id}`)
  if (!sessionId) return

  await redis.set(
    `session-${sessionId}`,
    JSON.stringify(toSessionUser(user)),
    "EX",
    7 * 24 * 60 * 60
  )
}

export const login=async (req,res)=>{
    try {
        const { token } = req.body
        const decoded= await getAuth(app).verifyIdToken(token);
        let user = await User.findOne({
            firebaseUid: decoded.uid
        })

        if (!user) {
            user = await User.create({
                firebaseUid: decoded.uid,
                name: decoded.name,
                email: decoded.email,
                avatar: decoded.picture
            })
        }

        const sessionId = crypto.randomUUID()
        await Promise.all([
          redis.set(`user-session-${user._id}`, sessionId, "EX", 7 * 24 * 60 * 60),
          redis.set(`session-${sessionId}`, JSON.stringify(toSessionUser(user)), "EX", 7 * 24 * 60 * 60)
        ])

        res.cookie("session", sessionId, {
            httpOnly: true,
            secure: process.env.NODE_ENV==="production",
            sameSite: process.env.NODE_ENV==="production"?"none":"strict",
            maxAge: 7 * 24 * 60 * 60 * 1000
        })

        return res.status(200).json(toSessionUser(user))
    } catch (error) {
        return res.status(500).json({ message: `login error ${error}` })
    }
}


export const logout = async (req,res) => {
    try {
        const sessionId = req.cookies?.session
        await redis.del(`session-${sessionId}`)

        res.clearCookie("session")
        return res.status(200).json({ message: "logout successfully" })
    } catch (error) {
        return res.status(500).json({ message: `logout error ${error}` })
    }
}



export const deductCredits = async (req, res) => {
  try {
    const { userId, amount } = req.body
    if (!userId) {
      return res.status(401).json({ message: "userId not found" })
    }
    const user = await User.findOneAndUpdate(
      { _id: userId, credits: { $gte: amount } },
      {
        $inc: {
          credits: -amount
        }
      }, { returnDocument: "after" }).select("_id name email avatar credits plan")

    if (!user) {
      return res.status(401).json({ message: "insufficient credits" })
    }
    await refreshSessionUser(user)
    return res.status(200).json({ credits:user.credits })
  } catch (error) {
       return res.status(500).json({ message: `deduct credits ${error}` })
  }
}

export const addCredits = async (req, res) => {
  try {
    const { userId, credits, plan } = req.body
    if (!userId) {
      return res.status(401).json({ message: "userId not found" })
    }
   
    const update = { $inc: { credits: Number(credits) } }
    if (plan) update.$set = { plan }
    const user = await User.findByIdAndUpdate(userId, update, { new: true })
    if (!user) {
      return res.status(401).json({ message: "user not found" })
    }

    await refreshSessionUser(user)
    return res.status(200).json(toSessionUser(user))
  } catch (error) {
       return res.status(500).json({ message: `add credits ${error}` })
  }
}

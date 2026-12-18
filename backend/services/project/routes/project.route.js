import express from "express"
import mongoose from "mongoose"
import {
  checkProjectAccess, createProject, deleteProject, getProjectById,
  getProjects, getStarredProjects, toggleProjectStar
} from "../controllers/project.controller.js"

const router = express.Router()

router.use((req, res, next) => {
  if (!mongoose.isObjectIdOrHexString(req.headers["x-user-id"])) {
    return res.status(401).json({ success: false, message: "Valid user ID is required" })
  }
  next()
})

router.param("id", (req, res, next, id) => {
  if (!mongoose.isObjectIdOrHexString(id)) {
    return res.status(400).json({ success: false, message: "Invalid project ID" })
  }
  next()
})

router.post("/", createProject)
router.get("/", getProjects)
router.get("/starred", getStarredProjects)
router.get("/:id/access", checkProjectAccess)
router.get("/:id", getProjectById)
router.patch("/:id/star", toggleProjectStar)
router.delete("/:id", deleteProject)

router.use((error, req, res, next) => {
  if (res.headersSent) return next(error)
  console.error("Project operation failed", error.name, error.code)
  return res.status(500).json({ success: false, message: "Project operation failed" })
})

export default router

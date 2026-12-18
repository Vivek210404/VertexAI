import express from "express"
import mongoose from "mongoose"
import { internalHeaders } from "../../../shared/internal.js"
import File from "../models/file.model.js"
import {
  createFile, createFolder, createRootFolder, deleteFile, getFile, getTree, updateFile
} from "../controllers/file.controller.js"

const router = express.Router()
const isId = mongoose.isObjectIdOrHexString

// The gateway supplies the owner. Files are additionally scoped to the
// requesting AI tool's project and document type when those filters are given.
async function requireProject(req, res, next) {
  const owner = req.headers["x-user-id"]
  if (!isId(owner)) return res.status(401).json({ message: "Valid user ID is required" })

  let projectId = req.params.projectId ?? req.body?.projectId
  if (req.params.id) {
    const { type, projectId: scope } = req.query
    if (!isId(req.params.id) || (scope !== undefined && !isId(scope)) ||
        (type !== undefined && type !== "file" && type !== "folder")) {
      return res.status(400).json({ message: "Invalid file ID or scope" })
    }
    const filter = { _id: req.params.id, owner, isDeleted: false }
    if (scope) filter.projectId = scope
    if (type) filter.type = type
    req.file = await File.findOne(filter)
    if (!req.file) return res.status(404).json({ message: "File not found" })
    projectId = String(req.file.projectId)
  }
  if (!isId(projectId)) return res.status(400).json({ message: "Invalid project ID" })

  // Project and file services may use different databases. Never infer
  // that a project still exists solely from the presence of its files.
  const service = process.env.PROJECT_SERVICE || "http://localhost:8002"
  try {
    const response = await fetch(`${service.replace(/\/$/, "")}/${projectId}/access`, {
      headers: { ...internalHeaders(), "x-user-id": owner },
      signal: AbortSignal.timeout(10000),
      redirect: "error"
    })
    if (response.status === 404) return res.status(404).json({ message: "Project not found" })
    if (!response.ok) throw new Error("Project lookup failed")
    const { project } = await response.json()
    if (project?._id !== projectId.toLowerCase()) throw new Error("Invalid project response")
    req.project = project
  } catch {
    return res.status(503).json({ message: "Unable to verify project access" })
  }
  next()
}

router.post("/create-root-folder", requireProject, createRootFolder)
router.post("/create-folder", requireProject, createFolder)
router.post("/create-file", requireProject, createFile)
router.post("/update/:id", requireProject, updateFile)
router.delete("/:id", requireProject, deleteFile)
router.get("/:id", requireProject, getFile)
router.get("/tree/:projectId", requireProject, getTree)

router.use((error, req, res, next) => {
  if (res.headersSent) return next(error)
  if (error.code === 11000) {
    return res.status(409).json({ message: "Name already in use" })
  }
  console.error("File operation failed", error.name, error.code)
  return res.status(500).json({ message: "File operation failed" })
})

export default router

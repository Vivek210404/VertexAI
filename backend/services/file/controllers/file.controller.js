import mongoose from "mongoose"
import File from "../models/file.model.js"
import { buildTree } from "../utils/buildTree.js"

const scope = req => ({
  owner: req.headers["x-user-id"],
  projectId: req.project._id,
  isDeleted: false
})

function validName(value) {
  const name = typeof value === "string" ? value.trim() : ""
  if (!name || name === "." || name === ".." || /[/\\\x00-\x1f]/.test(name)) return null
  return name
}

const extensionOf = name => name.lastIndexOf(".") > 0 ? name.split(".").pop().toLowerCase() : ""
const nameConflict = res => res.status(409).json({ message: "Name already in use" })
const invalidName = res => res.status(400).json({ message: "Invalid file or folder name" })

export const createRootFolder = async (req, res) => {
  const filter = { ...scope(req), parentId: null, type: "folder" }
  // Recover interrupted project creation without replacing an existing root.
  const root = await File.findOne(filter)
  if (root) return res.json(root)
  try {
    const folder = await File.create({ ...filter, name: req.project.name })
    return res.status(201).json(folder)
  } catch (error) {
    if (error.code !== 11000) throw error
    const existing = await File.findOne(filter)
    if (!existing) throw error
    return res.json(existing)
  }
}

const createChild = type => async (req, res) => {
  const { parentId, content = "", language = "plaintext" } = req.body
  const name = validName(req.body.name)
  if (!name) return invalidName(res)
  if (!mongoose.isObjectIdOrHexString(parentId)) {
    return res.status(400).json({ message: "Invalid parent folder" })
  }
  if (typeof content !== "string" || typeof language !== "string") {
    return res.status(400).json({ message: "Content and language must be text" })
  }

  const project = scope(req)
  const parent = await File.exists({ ...project, _id: parentId, type: "folder" })
  if (!parent) return res.status(404).json({ message: "Parent folder not found" })
  if (await File.exists({ ...project, parentId, name })) return nameConflict(res)

  const node = { ...project, parentId, name, type }
  if (type === "file") {
    Object.assign(node, { content, language, extension: extensionOf(name), size: Buffer.byteLength(content) })
  }
  const created = await File.create(node)
  return res.status(201).json(created)
}

export const createFolder = createChild("folder")
export const createFile = createChild("file")

export const updateFile = async (req, res) => {
  const { name, content, expectedUpdatedAt } = req.body ?? {}
  const file = req.file
  const changes = {}
  if (name !== undefined) {
    const nextName = validName(name)
    if (!nextName) return invalidName(res)
    if (nextName !== file.name) {
      if (await File.exists({ ...scope(req), parentId: file.parentId, name: nextName })) {
        return nameConflict(res)
      }
      changes.name = nextName
      if (file.type === "file") {
        changes.extension = extensionOf(nextName)
        if (changes.extension !== file.extension) changes.language = changes.extension || "plaintext"
      }
    }
  }

  if (content !== undefined) {
    if (typeof content !== "string" || (file.type !== "file" && content !== "")) {
      return res.status(400).json({ message: "Only files can store text content" })
    }
    if (file.type === "file") {
      changes.content = content
      changes.size = Buffer.byteLength(content)
    }
  }
  if (name === undefined && content === undefined) {
    return res.status(400).json({ message: "A name or content is required" })
  }
  if (!Object.keys(changes).length) return res.json(file)

  // A rename never writes the old content. A save never writes a stale name.
  const filter = { ...scope(req), _id: file._id }
  if (expectedUpdatedAt !== undefined) {
    if (typeof expectedUpdatedAt !== "string" || !Number.isFinite(Date.parse(expectedUpdatedAt))) {
      return res.status(400).json({ message: "Invalid file version" })
    }
    filter.updatedAt = new Date(expectedUpdatedAt)
  }
  const saved = await File.findOneAndUpdate(
    filter, { $set: changes }, { returnDocument: "after", runValidators: true }
  )
  if (!saved) return res.status(409).json({ message: "File changed or was deleted. Refresh and retry." })
  return res.json(saved)
}

export const deleteFile = async (req, res) => {
  const file = req.file
  if (!file.parentId) return res.status(400).json({ message: "Cannot delete the project root" })

  const project = scope(req)
  const ids = [file._id]
  if (file.type === "folder") {
    // Read only links, not file contents. Traverse descendants without recursion.
    const links = await File.find(project, "_id parentId")
    const children = new Map()
    for (const node of links) {
      const parent = String(node.parentId)
      if (!children.has(parent)) children.set(parent, [])
      children.get(parent).push(node._id)
    }
    const seen = new Set()
    for (const id of ids) {
      const key = String(id)
      if (seen.has(key)) continue
      seen.add(key)
      for (const child of children.get(key) ?? []) ids.push(child)
    }
  }

  const result = await File.updateMany({ ...project, _id: { $in: ids } }, { $set: { isDeleted: true } })
  if (!result.matchedCount) return res.status(404).json({ message: "File not found" })
  file.isDeleted = true
  return res.json(file)
}

export const getFile = (req, res) => res.json(req.file)

export const getTree = async (req, res) => {
  const files = await File.find(scope(req)).sort({ name: 1, type: -1 })
  return res.json(buildTree(files))
}

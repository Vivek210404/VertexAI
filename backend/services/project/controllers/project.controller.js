import Project from "../models/project.model.js"

const projectFilter = req => ({ _id: req.params.id, owner: req.headers["x-user-id"] })
const notFound = res => res.status(404).json({ success: false, message: "Project not found" })

export const createProject = async (req, res) => {
  const { name, description } = req.body ?? {}
  if (typeof name !== "string" || !name.trim()) {
    return res.status(400).json({ success: false, message: "Project name is required" })
  }
  if (description !== undefined && typeof description !== "string") {
    return res.status(400).json({ success: false, message: "Description must be text" })
  }

  const project = await Project.create({
    owner: req.headers["x-user-id"],
    name: name.trim(),
    description
  })
  return res.status(201).json({ success: true, project })
}

// Query the indexed collection so that opening, starring or deleting a project
// is immediately reflected in both lists, even if Redis is unavailable.
export const getProjects = async (req, res) => {
  const projects = await Project.find({ owner: req.headers["x-user-id"] }).sort({ updatedAt: -1 })
  return res.json(projects)
}

export const getStarredProjects = async (req, res) => {
  const projects = await Project.find({ owner: req.headers["x-user-id"], starred: true })
    .sort({ updatedAt: -1 })
  return res.json({ success: true, projects })
}

// Internal ownership checks must not change the dashboard's last-opened order.
export const checkProjectAccess = async (req, res) => {
  const project = await Project.findOne(projectFilter(req), "_id name")
  if (!project) return notFound(res)
  return res.json({ success: true, project })
}

export const getProjectById = async (req, res) => {
  const project = await Project.findOneAndUpdate(
    projectFilter(req),
    { $set: { lastOpenedAt: new Date() } },
    { returnDocument: "after" }
  )
  if (!project) return notFound(res)
  return res.json({ success: true, project })
}

export const toggleProjectStar = async (req, res) => {
  // Invert atomically so simultaneous requests cannot lose one toggle.
  const project = await Project.findOneAndUpdate(
    projectFilter(req),
    [{ $set: { starred: { $not: ["$starred"] } } }],
    { updatePipeline: true, returnDocument: "after" }
  )
  if (!project) return notFound(res)
  return res.json({
    success: true,
    message: project.starred ? "Project starred successfully" : "Project unstarred successfully",
    project
  })
}

export const deleteProject = async (req, res) => {
  const project = await Project.findOneAndDelete(projectFilter(req))
  if (!project) return notFound(res)
  return res.json({ success: true, message: "Project deleted successfully", projectId: project._id })
}

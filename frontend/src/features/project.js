import api from "../utils/axios"

// Create Project
export const createProject = async ({name, description}) => {
    try {
        const {data}=await api.post("/api/project",{name,description})
        return data.project
    } catch (error) {
        console.log(error)
        return null
    }
}

// Get all projects
export const getProjects = async () => {
    try {
        const {data}=await api.get("/api/project")
        return data
    } catch (error) {
        console.log(error)
        return null;
    }
}


// Get project by id
export const getProjectById = async (id) => {
    try {
        const {data}=await api.get(`/api/project/${id}`)
        return data
    } catch (error) {
        console.log(error)
        return null;
    }
}


// Get starred projects
export const getStarredProjects = async () => {
    try {
        const {data}=await api.get("/api/project/starred")
        return Array.isArray(data) ? data : data.projects
    } catch (error) {
        console.log(error)
        return null;
    }
}


// toggle star
export const toggleProjectStar = async (id) => {
    try {
        const {data}=await api.patch(`/api/project/${id}/star`)
        return data
    } catch (error) {
        console.log(error)
        return null;
    }
}


// delete project
export const deleteProject = async (id) => {
    try {
        const {data}=await api.delete(`/api/project/${id}`)
        return data
    } catch (error) {
        console.log(error)
        return null;
    }
}
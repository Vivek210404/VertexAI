import api from "../utils/axios"

// Create Project
export const createProject = async (name, description) => {
    try {
        const {data}=await api.post("/api/project",{name,description})
        return data
    } catch (error) {
        console.log(error)
        return null
    }
}

// Get all projects
export const getProjects = async (name, description) => {
    try {
        const {data}=await api.post("/api/project",{name,description})
        return data
    } catch (error) {
        console.log(error)
        return null;
    }
}
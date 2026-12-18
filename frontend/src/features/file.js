import api from "../utils/axios"

// Keep the existing nullable result contract without logging tokens or file contents.
async function fileData(request, onConflict) {
    try {
        const { data } = await request
        return data
    } catch (error) {
        if (error.response?.status === 409) onConflict?.()
        return null
    }
}

export const createRootFolder = ({ projectId, projectName }) =>
    fileData(api.post("/api/file/create-root-folder", { projectId, projectName }))

export const createFolder = ({ projectId, name, parentId }) =>
    fileData(api.post("/api/file/create-folder", { projectId, name, parentId }))

export const createFile = ({ projectId, name, parentId, content = "", language = "plaintext" }) =>
    fileData(api.post("/api/file/create-file", { projectId, name, parentId, content, language }))

// Omit content on rename. An explicit empty string still clears the file.
export const updateFile = ({ id, name, content, expectedUpdatedAt }, onConflict) =>
    fileData(api.post(`/api/file/update/${id}`, { name, content, expectedUpdatedAt }), onConflict)

export const deleteFile = id => fileData(api.delete(`/api/file/${id}`))

export const getFile = id => fileData(api.get(`/api/file/${id}`))

export const getTree = projectId => fileData(api.get(`/api/file/tree/${projectId}`))

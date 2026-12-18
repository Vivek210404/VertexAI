import axios from "axios"
import "dotenv/config"
import { internalHeaders } from "../../../shared/internal.js"

async function request(userId, method, path, data, params) {
    try {
        const response = await axios.request({
            method, data, params,
            baseURL: process.env.FILE_SERVICE,
            url: path,
            headers: { ...internalHeaders(), "x-user-id": userId },
            timeout: 30000,
            maxRedirects: 0
        })
        return response.data
    } catch (error) {
        // Only expose actionable file errors to the model, never request headers.
        const status = error.response?.status
        const message = status >= 400 && status < 500 ? error.response?.data?.message : null
        throw new Error(message || "File service unavailable", { cause: error })
    }
}

export const createFolder = ({ projectId, parentId, name, userId }) =>
    request(userId, "post", "/create-folder", { projectId, parentId, name })

export const createFile = ({ projectId, name, parentId, content, language, userId }) =>
    request(userId, "post", "/create-file", { projectId, name, parentId, content, language })

export const getTree = ({ userId, projectId }) =>
    request(userId, "get", `/tree/${projectId}`)

export const updateFile = ({ name, content, userId, id, projectId, expectedUpdatedAt }) =>
    request(userId, "post", `/update/${id}`, { name, content, expectedUpdatedAt }, { projectId, type: "file" })

export const deleteFile = ({ userId, id, projectId }) =>
    request(userId, "delete", `/${id}`, undefined, { projectId, type: "file" })

export const getFile = ({ userId, id, projectId }) =>
    request(userId, "get", `/${id}`, undefined, { projectId, type: "file" })

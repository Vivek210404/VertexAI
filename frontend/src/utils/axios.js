import axios from "axios"

export const serverUrl = (import.meta.env.VITE_SERVER_URL || "").replace(/\/+$/, "")
const api = axios.create({ baseURL: serverUrl, withCredentials: true, timeout: 90000 })

export default api

import axios from "axios"
import { internalHeaders } from "../../../shared/internal.js"

export const addCredits = async ({ userId, credits, plan, orderId }) => {
    const baseUrl = process.env.AUTH_SERVICE || process.env.AUTH_SERVICE_URL
    const { data } = await axios.post(`${baseUrl}/user/add-credits`, {
        userId, credits, plan, orderId
    }, { headers: internalHeaders(), timeout: 30000, maxRedirects: 0 })

    if (data?._id !== userId) throw new Error("Invalid credit confirmation")
    return data
}

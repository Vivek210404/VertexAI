import axios from "axios"
import { internalHeaders } from "../../../shared/internal.js"

async function changeCredits(action, body) {
    const baseUrl = process.env.AUTH_SERVICE || process.env.AUTH_SERVICE_URL
    const { data } = await axios.post(`${baseUrl}/user/${action}`, body, {
        headers: internalHeaders(),
        timeout: 30000,
        maxRedirects: 0
    })
    if (data?._id !== body.userId || !Number.isFinite(data.credits)) {
        throw new Error("Invalid credit confirmation")
    }
    return data
}

export const deductCredits = ({ userId, requestId }) =>
    changeCredits("deduct-credits", { userId, requestId, amount: 10 })

export const refundCredits = ({ userId, requestId }) =>
    changeCredits("refund-credits", { userId, requestId })

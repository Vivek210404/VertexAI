import api from "../utils/axios"

export const getMe = async () => {
    const { data } = await api.get("/api/me", {
        params: { optional: 1 },
        validateStatus: status => status === 200 || status === 401
    })
    return data?._id ? data : null
}

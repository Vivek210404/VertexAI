import { signOut } from "firebase/auth"
import { auth } from "../../firebase"
import api from "../utils/axios"

export async function logout() {
    try {
        const { data } = await api.post("/api/auth/logout")
        await signOut(auth).catch(() => {})
        return data
    } catch {
        return null
    }
}

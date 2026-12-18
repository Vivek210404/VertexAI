import { getRedirectResult, signInWithRedirect } from "firebase/auth"
import { auth, googleProvider } from "../../firebase"
import api from "../utils/axios"
import { getMe } from "./me"

const redirectKey = "vertex-sign-in"

export async function login(result) {
    const token = await result.user.getIdToken()
    const { data } = await api.post("/api/auth/login", { token })
    const session = await getMe()
    if (!session?._id || session._id !== data?._id) {
        throw new Error("Session unavailable", { cause: "session" })
    }
    return session
}

export async function startRedirect() {
    sessionStorage.setItem(redirectKey, "pending")
    try {
        await signInWithRedirect(auth, googleProvider)
    } catch (error) {
        sessionStorage.removeItem(redirectKey)
        throw error
    }
}

export async function restoreSession() {
    let pending = false
    try {
        pending = sessionStorage.getItem(redirectKey) === "pending"
        sessionStorage.removeItem(redirectKey)
    } catch { /* Popup sign-in can still work without session storage. */ }
    if (!pending) return getMe()
    const result = await getRedirectResult(auth)
    if (!result) throw new Error("Sign-in not completed", { cause: "redirect" })
    return login(result)
}

export function signInMessage(error) {
    if (error.code === "auth/popup-blocked") {
        return "Your browser blocked the Google window. Try again or sign in here."
    }
    if (error.code === "auth/popup-closed-by-user") return "Sign-in canceled. You can try again."
    if (error.code === "auth/unauthorized-domain") return "This domain is not enabled for Google sign-in."
    if (error.cause === "session") return "Your browser didn't keep the session cookie. Allow cookies for this site and try again."
    if (error.cause === "redirect") return "Google sign-in didn't finish. Retry with a popup or check browser storage settings."
    return "Couldn't connect to the sign-in service. Please try again."
}

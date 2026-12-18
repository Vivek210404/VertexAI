import { cert, initializeApp } from "firebase-admin/app"
import { readFileSync } from "node:fs"

const serviceAccount = JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT_JSON ||
    readFileSync(new URL("../serviceAccountKey.json", import.meta.url), "utf8"))

export const app=initializeApp(
    {
        credential: cert(serviceAccount)
    }
)

import { initializeApp } from "firebase/app";
import { getAnalytics, isSupported } from "firebase/analytics";
import { getAuth, GoogleAuthProvider } from "firebase/auth"

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || "ai-ide-cf32c.firebaseapp.com",
  projectId: "ai-ide-cf32c",
  storageBucket: "ai-ide-cf32c.firebasestorage.app",
  messagingSenderId: "176285695352",
  appId: "1:176285695352:web:30a152711473fa17e91c8d",
  measurementId: "G-STECZQJRL0"
};

// Initialize Firebase
const app = initializeApp(firebaseConfig);
isSupported().then(supported => {
  if (supported) getAnalytics(app)
}).catch(() => {})
export const auth =getAuth(app)
export const googleProvider=new GoogleAuthProvider();

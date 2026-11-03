import { signInWithPopup } from "firebase/auth";
import React from "react";
import { FcGoogle } from "react-icons/fc";
import { auth, googleProvider } from "../../firebase";
import { login } from "../features/login";
import { useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { setUserdata } from "../redux/userSlice";
import NavBar from "../components/NavBar";
import SideBar from "../components/SideBar";

const Dashboard = () => {
  const [loading, setLoading] = useState(false);
  const [activeSession, setActiveSession] = useState("projects");
  const dispatch = useDispatch();
  const { userData } = useSelector((state) => state.user);

  const handleLogin = async () => {
    setLoading(true);
    const result = await signInWithPopup(auth, googleProvider);
    const token = await result.user.getIdToken();
    const data = await login(token);
    dispatch(setUserdata(data));
    setLoading(false);
  };

  if (!userData) {
    return (
      <div className="relative flex h-screen w-full flex-col items-center justify-center overflow-hidden bg-slate-50 transition-colors duration-300 dark:bg-[#07070c]">
        {/* Ambient glow */}
        <div className="pointer-events-none absolute -top-32 left-1/2 hidden h-[600px] w-[600px] -translate-x-1/2 rounded-full bg-white/[0.05] blur-[140px] dark:block" />
        <div className="relative w-full max-w-sm rounded-2xl border border-slate-200/70 bg-white/80 p-8 text-center shadow-xl shadow-slate-200/50 backdrop-blur-xl dark:border-white/[0.08] dark:bg-white/[0.03] dark:shadow-black/40">
          <div className="mx-auto mb-5 flex h-14 w-14 items-center justify-center rounded-xl border border-slate-200 bg-white shadow-lg shadow-black/5 dark:border-transparent">
            <span className="text-lg font-bold text-slate-900">AI</span>
          </div>
          <h2 className="mb-2 text-xl font-bold text-slate-900 dark:text-white">
            Welcome to AI-IDE
          </h2>
          <p className="mb-6 text-[13.5px] leading-relaxed text-slate-500 dark:text-slate-400">
            Sign in to access your projects and continue building.
          </p>
          <button
            onClick={handleLogin}
            disabled={loading}
            className="flex w-full items-center justify-center gap-3 rounded-lg border border-slate-200 transition-colors duration-150 dark:border-transparent bg-white py-2.5 text-[13.5px] font-medium hover:bg-slate-50 disabled:opacity-70 dark:bg-white text-slate-800 shadow-sm dark:hover:bg-slate-100"
          >
            <FcGoogle />
            {loading ? "Signing in..." : "Continue with Google"}
          </button>
          <p className="mt-5 text-[11px] text-slate-400 dark:text-slate-600">
            By continuing you agree to our Terms & Privacy Policy.
          </p>
        </div>
        <div></div>
      </div>
    );
  }

  return (
    <div className="relative flex h-screen w-full flex-col overflow-hidden bg-slate-50 transition-colors duration-300 dark:bg-[#07070c]">
      <div className="pointer-events-none absolute -top-40 left-1/3 hidden h-[700px] w-[700px] rounded-full bg-white/[0.04] blur-[140px] dark:block" />
      <div className="pointer-events-none absolute right-0 top-1/3 hidden h-[500px] w-[500px] rounded-full bg-white/[0.03] blur-[130px] dark:block" />
      <div className="relative flex min-h-0 flex-1 flex-col">
        <NavBar />
        <div className="flex min-h-0 flex-1">
          <SideBar
            activeSession={activeSession}
            setActiveSession={setActiveSession}
          />
          <div
            className="min-h-0 flex-1 overflow-y-auto px-4 py-5 sm:px-6 sm:py-6 lg:px-8 lg:py-8
 [scrollbar-width:thin] [scrollbar-color:rgba(100,116,139,0.35)_transparent] [&::-webkit-scrollbar]:w-2 [&::-webkit-scrollbar-track]:bg-transparent [&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-thumb]:bg-slate-300 [&::-webkit-scrollbar-thumb]:border-2 [&::-webkit-scrollbar-thumb]:border-solid [&::-webkit-scrollbar-thumb]:border-transparent [&::-webkit-scrollbar-thumb]:bg-clip-padding hover:[&::-webkit-scrollbar-thumb]:bg-slate-400 dark:[&::-webkit-scrollbar-thumb]:bg-white/10 dark:hover:[&::-webkit-scrollbar-thumb]:bg-white/20"
          >
            
          </div>
        </div>
      </div>
    </div>
  );
};

export default Dashboard;

import { useEffect, useState } from "react"
import { BrowserRouter, Navigate, Route, Routes, useParams } from "react-router-dom"
import { useDispatch, useSelector } from "react-redux"
import { restoreSession, signInMessage } from "./features/login"
import { setUserdata } from "./redux/userSlice"
import Dashboard from "./pages/Dashboard"
import ProjectPage from "./pages/ProjectPage"
import Plan from "./pages/Plan"

function Workspace() {
  const { id } = useParams()
  return <ProjectPage key={id} />
}

function App() {
  const dispatch = useDispatch()
  const userId = useSelector(state => state.user.userData?._id)
  const [checking, setChecking] = useState(true)
  const [error, setError] = useState("")

  useEffect(() => {
    let active = true
    restoreSession()
      .then(user => { if (active) dispatch(setUserdata(user)) })
      .catch(error => { if (active) setError(signInMessage(error)) })
      .finally(() => { if (active) setChecking(false) })
    return () => { active = false }
  }, [dispatch])

  if (checking) return (
    <div role="status" className="grid h-screen place-items-center bg-[#07070c] text-sm text-slate-300">
      Checking your session…
    </div>
  )

  return (
    <BrowserRouter>
      {userId ? (
        <Routes>
          <Route path="/" element={<Dashboard key={userId} />} />
          <Route path="/project/:id" element={<Workspace />} />
          <Route path="/plan" element={<Plan key={userId} />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      ) : <Dashboard initialError={error} />}
    </BrowserRouter>
  )
}

export default App

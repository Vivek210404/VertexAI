import React from 'react'
import { BrowserRouter, Route, Routes } from 'react-router-dom'
import Dashboard from './pages/Dashboard'
import { useEffect } from 'react'
import { useDispatch } from 'react-redux'
import { getMe } from './features/me'
import { setUserdata } from './redux/userSlice'
import ProjectPage from './pages/ProjectPage'
import Plan from './pages/Plan'

const App = () => {
  const dispatch=useDispatch()
  useEffect(()=>{
    const getUser=async () => {
      try {
        const data=await getMe()
        console.log(data)
        dispatch(setUserdata(data))
      } catch (error) {
        console.log(error)
      }
    }
    getUser()
  },[])

  return (
    <BrowserRouter>
      <Routes>
        <Route path='/' element={<Dashboard/>}/>
        <Route path='/project/:id' element={<ProjectPage/>}/>
        <Route path='/plan' element={<Plan/>} />
      </Routes>
    </BrowserRouter>
  )
}

export default App

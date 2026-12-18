import { createSlice } from "@reduxjs/toolkit"
import { setUserdata } from "./userSlice"

const initialState = { ownerId: null, projects: [], currentProject: null }

const projectSlice = createSlice({
    name: "project",
    initialState,
    reducers: {
        setProjects(state, { payload }) {
            if (payload.some(project => project.owner && project.owner !== state.ownerId)) return
            state.projects = payload
        },
        setCurrentProject(state, { payload }) {
            if (payload?.owner && payload.owner !== state.ownerId) return
            state.currentProject = payload
        },
        addNewProject(state, { payload }) {
            if (payload.owner && payload.owner !== state.ownerId) return
            if (!state.projects.some(project => project._id === payload._id)) {
                state.projects.unshift(payload)
            }
        },
        starProject(state, { payload }) {
            const project = state.projects.find(item => item._id === payload._id)
            if (project) project.starred = payload.starred
            if (state.currentProject?._id === payload._id) state.currentProject.starred = payload.starred
        },
        setDeleteProject(state, { payload }) {
            state.projects = state.projects.filter(project => project._id !== payload)
            if (state.currentProject?._id === payload) state.currentProject = null
        }
    },
    extraReducers: builder => {
        builder.addCase(setUserdata, (state, { payload }) => {
            const ownerId = payload?._id ?? null
            if (!ownerId || state.ownerId !== ownerId) {
                state.ownerId = ownerId
                state.projects = []
                state.currentProject = null
            }
        })
    }
})

export const { setProjects, addNewProject, starProject, setDeleteProject, setCurrentProject } = projectSlice.actions
export default projectSlice.reducer

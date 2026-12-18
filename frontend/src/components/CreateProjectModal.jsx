import { useState } from 'react'
import { motion } from "motion/react"
import { X } from 'lucide-react'
import { createProject } from '../features/project'
import { useDispatch } from 'react-redux'
import { addNewProject } from '../redux/projectSlice'
import { createRootFolder } from "../features/file"
function CreateProjectModal({ onCreated, onClose }) {
    const [name, setName] = useState("")
    const [description, setDescription] = useState("")
    const [loading, setLoading] = useState(false)
    const [error, setError] = useState("")
    const dispatch = useDispatch()

    const handleCreateProject = async event => {
        event.preventDefault()
        if (loading || !name.trim()) return

        setLoading(true)
        setError("")
        try {
            const project = await createProject({ name: name.trim(), description: description.trim() })
            if (!project?._id) {
                setError("Couldn't create the project. Please try again.")
                return
            }

            // The project already exists. Retrying project creation would add a duplicate.
            const folder = await createRootFolder({ projectId: project._id, projectName: project.name })
            dispatch(addNewProject(project))
            onCreated?.(project)
            onClose()
            if (!folder) {
                window.alert("Project created, but folder setup failed. Open the project and select Create root folder in Explorer.")
            }
        } finally {
            setLoading(false)
        }
    }
    return (
        <div className='fixed inset-0 z-50 flex items-center justify-center p-4'>
            <motion.div
                onClick={loading ? undefined : onClose}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ duration: 0.2, ease: "easeOut" }}
                className="fixed inset-0 bg-black/20 backdrop-blur-sm dark:bg-black/60"
            />

            <div className='pointer-events-none absolute -z-10 h-[460px] w-[460px] rounded-full bg-sky-300/20 blur-[130px] dark:bg-sky-500/10' />

            <motion.form
                role="dialog"
                aria-modal="true"
                aria-label="Create Project"
                onSubmit={handleCreateProject}
                onKeyDown={event => { if (event.key === "Escape" && !loading) onClose() }}
                initial={{
                    opacity: 0,
                    y: 10,
                    scale: 0.98,
                }}
                animate={{
                    opacity: 1,
                    y: 0,
                    scale: 1,
                }}
                exit={{
                    opacity: 0,
                    y: 10,
                    scale: 0.98,
                }}
                transition={{
                    duration: 0.28,
                    ease: [0.16, 1, 0.3, 1],
                }}
                className="relative max-h-full w-full max-w-md overflow-y-auto rounded-[28px] border border-black/[0.08] bg-white/70 shadow-[0_20px_60px_-15px_rgba(0,0,0,0.25)] backdrop-blur-2xl dark:border-white/[0.1] dark:bg-white/[0.05] dark:shadow-[0_20px_70px_-15px_rgba(0,0,0,0.7)]"

            >

                <div className='pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-white/80 to-transparent dark:via-white/30' />

                <div className='flex items-center justify-between border-b border-black/[0.06] px-7 py-6 dark:border-white/[0.08]'>
                    <div>
                        <h2 className='text-[17px] font-semibold tracking-tight text-zinc-900 dark:text-white'>Create Project</h2>
                        <p className='text-xs text-zinc-500 dark:text-zinc-400'> Set up a new workspace in seconds
                        </p>
                    </div>
                    <button
                        type="button"
                        disabled={loading}
                        aria-label="Close"
                        onClick={onClose}
                        className='rounded-lg p-2 text-zinc-500 transition-colors hover:bg-black/[0.05] hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-white/[0.07] dark:hover:text-white'>
                        <X size={18} />
                    </button>
                </div>

                <div className='space-y-6 px-7 py-6'>
                    <div>
                        <div className='mb-2 block text-xs font-medium uppercase tracking-wide text-zinc-500 dark:text-zinc-400'>Project Name</div>
                        <input
                            aria-label="Project Name"
                            required
                            value={name}
                            disabled={loading}
                            onChange={(e) => setName(e.target.value)}
                            placeholder="My Awesome Project"
                            autoFocus
                            className="w-full rounded-xl border border-black/[0.08] bg-black/[0.02] px-4 py-3 text-[15px] text-zinc-900 placeholder-zinc-400 outline-none transition-all focus:border-sky-400/60 focus:bg-white focus:ring-4 focus:ring-sky-400/15 dark:border-white/[0.09] dark:bg-white/[0.04] dark:text-white dark:placeholder-zinc-500 dark:focus:bg-white/[0.06] dark:focus:ring-sky-400/10"
                        />

                    </div>

                    <div>
                        <div className='mb-2 block text-xs font-medium uppercase tracking-wide text-zinc-500 dark:text-zinc-400'>Description</div>
                        <textarea
                            aria-label="Description"
                            value={description}
                            disabled={loading}
                            onChange={(e) => setDescription(e.target.value)}
                            rows={3}
                            placeholder="What is this project about?"
                            className="w-full rounded-xl border border-black/[0.08] bg-black/[0.02] px-4 py-3 text-[15px] text-zinc-900 placeholder-zinc-400 outline-none transition-all focus:border-sky-400/60 focus:bg-white focus:ring-4 focus:ring-sky-400/15 dark:border-white/[0.09] dark:bg-white/[0.04] dark:text-white dark:placeholder-zinc-500 dark:focus:bg-white/[0.06] dark:focus:ring-sky-400/10"
                        />

                    </div>
                </div>


                {error && <p role="alert" className="px-7 pb-4 text-sm text-red-500">{error}</p>}
                <div className='flex justify-end gap-3 border-t border-black/[0.06] px-7 py-5 dark:border-white/[0.08]'>
                    <button type="button" disabled={loading} onClick={onClose}
                        className="rounded-xl border border-black/[0.08] bg-black/[0.02] px-5 py-2.5 text-sm font-medium text-zinc-700 transition-colors hover:bg-black/[0.05] hover:text-zinc-900 dark:border-white/[0.1] dark:bg-white/[0.03] dark:text-zinc-300 dark:hover:bg-white/[0.07] dark:hover:text-white">
                        Cancel
                    </button>
                    <button
                        type="submit"
                        disabled={loading || !name.trim()}
                        className="rounded-xl bg-zinc-900 px-5 py-2.5 text-sm font-medium text-white shadow-[0_1px_0_rgba(255,255,255,0.15)_inset,0_8px_24px_-8px_rgba(0,0,0,0.4)] transition-all hover:bg-zinc-800 disabled:cursor-not-allowed disabled:opacity-40 dark:bg-white dark:text-zinc-900 dark:hover:bg-zinc-100"

                    >

                        {loading?"Creating...":"Create Project"}
                        
                    </button>
                </div>

            </motion.form>
        </div>
    )
}

export default CreateProjectModal

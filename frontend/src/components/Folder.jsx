import { motion } from "motion/react"
import { ChevronRight, FilePlus2, FolderClosed, FolderOpen, FolderPlus, MoreHorizontal, Pencil, Trash } from 'lucide-react'
import { useState } from 'react'
import { createPortal } from "react-dom"
import { getFileIcon, getFolderColor } from '../utils/customizeIcon'
import { createFile, createFolder, deleteFile, updateFile } from '../features/file'

const actionClass = "rounded-md p-1 text-zinc-500 hover:bg-white/10 hover:text-white"
const menuClass = "mx-1 flex w-[calc(100%-8px)] items-center gap-2 rounded-md px-3 py-2 text-[13px] text-zinc-300 hover:bg-white/[0.06] hover:text-white"

function Folder({ projectId, reloadTree, node, openFile }) {
    const [open, setOpen] = useState(false)
    const [menu, setMenu] = useState(null)
    const [action, setAction] = useState(null)
    const [value, setValue] = useState("")
    const [busy, setBusy] = useState(false)
    const [error, setError] = useState("")
    const isFile = node.type === "file"
    const { icon: FileIcon, color } = getFileIcon(node.name)
    const FolderIcon = open ? FolderOpen : FolderClosed

    const showMenu = event => {
        event.preventDefault()
        if (busy) return
        setMenu({
            left: Math.max(0, Math.min(event.clientX, window.innerWidth - 212)),
            top: Math.max(0, Math.min(event.clientY, window.innerHeight - (isFile ? 100 : 180)))
        })
    }

    const startAction = next => {
        setMenu(null)
        setAction(next)
        setValue(next === "rename" ? node.name : "")
        setError("")
        if (next === "file" || next === "folder") setOpen(true)
    }

    const submit = async event => {
        event.preventDefault()
        if (busy) return
        const name = value.trim()
        if (!name || name === "." || name === ".." || /[/\\]/.test(name)) {
            setError("Enter one file or folder name without slashes.")
            return
        }
        if (action === "rename" && name === node.name) {
            startAction(null)
            return
        }
        const siblings = action === "rename" ? [] : node.children
        if (siblings?.some(child => child.name === name)) {
            setError("This name is already in use.")
            return
        }

        setBusy(true)
        const params = { projectId, parentId: node._id, name }
        let result
        if (action === "rename") {
            result = await updateFile({ id: node._id, name })
        } else if (action === "folder") {
            result = await createFolder(params)
        } else {
            const language = name.includes(".") ? name.split(".").pop().toLowerCase() : "plaintext"
            result = await createFile({ ...params, language })
        }
        if (result) {
            startAction(null)
            await reloadTree()
        } else {
            setError("Couldn't save the name. Check for duplicates or try again.")
        }
        setBusy(false)
    }

    const handleDelete = async () => {
        setMenu(null)
        if (busy || !window.confirm(`Delete "${node.name}"${isFile ? "" : " and its contents"}?`)) return
        setBusy(true)
        const result = await deleteFile(node._id)
        if (result) await reloadTree()
        else setError("Couldn't delete this item. Try again.")
        setBusy(false)
    }

    const placeholder = action === "rename" ? node.name : action === "file" ? "File Name" : "Folder Name"
    return (
        <div className='relative'>
            <motion.div
                whileHover={{ x: 2 }}
                transition={{ duration: 0.15, ease: "easeOut" }}
                className="group flex items-center justify-between rounded-lg py-1.5 px-2 hover:bg-white/[0.05]"
                onContextMenu={showMenu}
            >
                <button
                    className="flex min-w-0 flex-1 cursor-pointer items-center gap-1.5 text-left"
                    onClick={() => isFile ? openFile(node) : setOpen(!open)}
                    aria-expanded={isFile ? undefined : open}
                >
                    {isFile ? <FileIcon size={13} className={`shrink-0 ${color}`} /> : (
                        <>
                            <motion.span animate={{ rotate: open ? 90 : 0 }} className="shrink-0">
                                <ChevronRight size={14} className="text-zinc-500" />
                            </motion.span>
                            <FolderIcon size={16} className={`shrink-0 ${getFolderColor(node.name)}`} />
                        </>
                    )}
                    <span title={node.name} className='truncate text-[13px] text-zinc-300 group-hover:text-white'>
                        {node.name}
                    </span>
                </button>

                <div className="flex items-center gap-0.5 md:hidden md:group-hover:flex md:group-focus-within:flex">
                    {!isFile && (
                        <>
                            <button aria-label="New File" disabled={busy} className={actionClass} onClick={() => startAction("file")}>
                                <FilePlus2 size={13} />
                            </button>
                            <button aria-label="New Folder" disabled={busy} className={actionClass} onClick={() => startAction("folder")}>
                                <FolderPlus size={13} />
                            </button>
                        </>
                    )}
                    <button aria-label={`Actions for ${node.name}`} disabled={busy} className={actionClass} onClick={showMenu}>
                        <MoreHorizontal size={14} />
                    </button>
                </div>
            </motion.div>

            {menu && createPortal(
                <>
                    <div className="fixed inset-0 z-40" onClick={() => setMenu(null)} />
                    <motion.div
                        initial={{ opacity: 0, scale: 0.96, y: -6 }}
                        animate={{ opacity: 1, scale: 1, y: 0 }}
                        transition={{ duration: 0.14 }}
                        className="fixed z-50 max-h-screen w-52 overflow-auto rounded-xl border border-white/[0.08] bg-[#17171a]/95 py-1.5 shadow-2xl shadow-black/50 backdrop-blur-xl"
                        style={menu}
                        onKeyDown={e => { if (e.key === "Escape") setMenu(null) }}
                    >
                        {!isFile && (
                            <>
                                <button autoFocus className={menuClass} onClick={() => startAction("file")}>
                                    <FilePlus2 size={13} /> New File
                                </button>
                                <button className={menuClass} onClick={() => startAction("folder")}>
                                    <FolderPlus size={13} /> New Folder
                                </button>
                                <div className='my-1 h-px bg-white/[0.08]' />
                            </>
                        )}
                        <button autoFocus={isFile} className={menuClass} onClick={() => startAction("rename")}>
                            <Pencil size={13} /> Rename
                        </button>
                        {node.parentId != null && (
                            <button className={menuClass} onClick={handleDelete}>
                                <Trash size={13} /> Delete
                            </button>
                        )}
                    </motion.div>
                </>, document.body
            )}

            {action && (
                <form className="py-1 pl-1" onSubmit={submit}>
                    <input
                        key={action}
                        autoFocus
                        disabled={busy}
                        value={value}
                        placeholder={placeholder}
                        aria-label={placeholder}
                        className="w-full rounded-md border border-white/[0.1] bg-white/[0.04] px-2.5 py-1.5 text-[13px] text-white placeholder-zinc-500 outline-none focus:border-sky-400/50 focus:ring-2 focus:ring-sky-400/15"
                        onFocus={e => e.target.select()}
                        onChange={e => { setValue(e.target.value); setError("") }}
                        onKeyDown={e => { if (e.key === "Escape") startAction(null) }}
                    />
                </form>
            )}
            {error && <p role="alert" className="p-1 text-xs text-red-400">{error}</p>}

            {open && !isFile && (
                <motion.div
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: "auto" }}
                    transition={{ duration: 0.16, ease: "easeOut" }}
                    className="ml-5 overflow-hidden border-l border-white/[0.05] pl-1"
                >
                    {node.children?.map(child => (
                        <Folder key={child._id} projectId={projectId} openFile={openFile} reloadTree={reloadTree} node={child} />
                    ))}
                </motion.div>
            )}
        </div>
    )
}

export default Folder

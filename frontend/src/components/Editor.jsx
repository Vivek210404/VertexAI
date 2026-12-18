import { AnimatePresence, motion } from 'motion/react'
import { useEffect, useState } from 'react'
import { getFileIcon } from '../utils/customizeIcon'
import { Check, Circle, Loader2, Save, X } from 'lucide-react'
import { updateFile } from '../features/file'
import MonacoEditor from '@monaco-editor/react';

const languages = new Map([
  ["js", "javascript"], ["jsx", "javascript"], ["mjs", "javascript"], ["cjs", "javascript"],
  ["ts", "typescript"], ["tsx", "typescript"], ["py", "python"], ["md", "markdown"],
  ["yml", "yaml"], ["htm", "html"], ["html", "html"], ["css", "css"], ["json", "json"]
])

function Editor({ activeTab, openTabs, openFile, closeTab, fileSaved, reloadTree }) {
  const [drafts, setDrafts] = useState({})
  const [saveStates, setSaveStates] = useState({})

  const id = activeTab?._id
  const draft = drafts[id]
  const code = draft?.text ?? activeTab?.content ?? ""
  const status = saveStates[id]
  const saving = status === "saving"
  const justSaved = status === "saved" && code === activeTab?.content
  const conflict = draft && !saving && draft.base !== activeTab.content && draft.text !== activeTab.content
  const hasDrafts = openTabs.some(tab => drafts[tab._id] && drafts[tab._id].text !== tab.content)

  useEffect(() => {
    if (!hasDrafts) return
    const warnOnExit = event => {
      event.preventDefault()
      event.returnValue = true
    }
    window.addEventListener("beforeunload", warnOnExit)
    return () => window.removeEventListener("beforeunload", warnOnExit)
  }, [hasDrafts])

  useEffect(() => {
    if (status !== "saved") return
    const timer = setTimeout(() => {
      setSaveStates(prev => ({ ...prev, [id]: undefined }))
    }, 1500)
    return () => clearTimeout(timer)
  }, [id, status])

  const setCode = (text) => {
    // Reverting an edit should let later AI updates show through.
    setDrafts(prev => ({
      ...prev,
      [id]: !saving && text === activeTab.content ? undefined : {
        text,
        base: prev[id]?.base ?? activeTab.content
      }
    }))
  }

  const handleCloseTab = (e, tab) => {
    e.stopPropagation()
    const tabId = tab._id
    if (saveStates[tabId] === "saving") return
    if (drafts[tabId] && drafts[tabId].text !== tab.content &&
        !window.confirm(`Discard unsaved changes to "${tab.name}"?`)) return
    setDrafts(prev => ({ ...prev, [tabId]: undefined }))
    setSaveStates(prev => ({ ...prev, [tabId]: undefined }))
    closeTab(tabId)
  }

  if (!activeTab) return (
    <div className='flex flex-1 flex-col items-center justify-center gap-3 bg-[#0a0a0c] text-zinc-600'>
        <div className='flex h-14 w-14 items-center justify-center rounded-2xl border border-white/[0.06] bg-white/[0.02]'>
         <Circle  size={22} className="text-zinc-700"/>
        </div>
        <div className='flex flex-col items-center gap-1'>
         <span className='text-sm font-medium text-zinc-400'>No File Open</span>
         <span className='text-xs text-zinc-600'>Select a file from Explorer to start editing</span>
        </div>
    </div>
  )

  const save = async () => {
    if (saving) return
    if (conflict && !window.confirm("This file changed since you started editing. Overwrite the newer version?")) return

    setSaveStates(prev => ({ ...prev, [id]: "saving" }))
    try {
      const updatedFile = await updateFile({ id, content: code, expectedUpdatedAt: activeTab.updatedAt }, reloadTree)
      if (updatedFile?._id !== id) {
        throw new Error("File could not be saved")
      }

      fileSaved(updatedFile)
      // Keep any edits made while this request was in flight.
      setDrafts(prev => {
        const latest = prev[id]
        if (!latest) return prev
        return {
          ...prev,
          [id]: latest.text === updatedFile.content ? undefined : { ...latest, base: updatedFile.content }
        }
      })
      setSaveStates(prev => ({ ...prev, [id]: "saved" }))
    } catch {
      setSaveStates(prev => ({ ...prev, [id]: "failed" }))
    }
  }

  const { icon: ActiveIcon, color: activeColor } = getFileIcon(activeTab.name)
  const extension = activeTab.name.split(".").pop().toLowerCase()
  return (
    <div className='flex min-w-0 flex-1 flex-col bg-[#0a0a0c]'
      onKeyDownCapture={event => {
        if ((event.ctrlKey || event.metaKey) && !event.altKey && !event.shiftKey && event.key.toLowerCase() === "s") {
          event.preventDefault()
          event.stopPropagation()
          if (!event.repeat) save()
        }
      }}
    >
      <div className='mr-24 flex h-10 shrink-0 items-center overflow-x-auto border-b border-white/[0.06] bg-[#111113]/90 sm:mr-52'>
        <AnimatePresence initial={false}>
          {openTabs.map((tab) => {
            const active = activeTab?._id == tab?._id
            const { icon: Icon, color } = getFileIcon(tab?.name)

            return (
              <motion.div
                key={tab._id}
                initial={{ opacity: 0, width: 0 }}
                animate={{ opacity: 1, width: "auto" }}
                exit={{ opacity: 0, width: 0 }}
                transition={{ duration: 0.15 }}
                onClick={() => openFile(tab)}
                className={`group relative flex h-full cursor-pointer items-center gap-2 whitespace-nowrap border-r border-white/[0.05] px-3.5 transition-colors ${active ? "bg-[#0a0a0c] text-white" : "text-zinc-500 hover:bg-white/[0.02] hover:text-zinc-300"
                  }`}

              >

                <Icon size={14} className={`${color}`} />
                <span className='text-[13px]'>{tab?.name}</span>
                {drafts[tab._id] && drafts[tab._id].text !== tab.content && (
                  <span className="h-2 w-2 rounded-full bg-sky-400" title="Unsaved changes" />
                )}

                <button className="rounded p-0.5 text-zinc-500 md:opacity-0 hover:bg-white/10 hover:text-white group-hover:opacity-100 focus:opacity-100"
                  aria-label={`Close ${tab.name}`}
                  disabled={saveStates[tab._id] === "saving"}

                  onClick={(e) => handleCloseTab(e, tab)}>
                  <X size={13} />
                </button>

                {active && (
                  <motion.div
                    className="absolute inset-x-0 bottom-0 h-[2px] bg-gradient-to-r from-sky-400 to-violet-400"
                    transition={{ duration: 0.2, ease: "easeOut" }}

                  />
                )}

              </motion.div>

            )
          })}
        </AnimatePresence>
      </div>

      <div className='flex h-10 shrink-0 items-center gap-4 border-b border-white/[0.06] px-4'>

        <div className='flex min-w-0 items-center gap-2 text-zinc-400'>
          <ActiveIcon size={14} className={`shrink-0 ${activeColor}`} />
          <span className='truncate text-[13px]'>{activeTab.name}</span>
        </div>



        <motion.button
          type="button"
          whileHover={{ scale: 1.03 }}
          whileTap={{ scale: 0.97 }}
          onClick={save}
          disabled={saving}
          className="flex items-center gap-2 rounded-lg bg-gradient-to-b from-sky-500 to-sky-600 px-3 py-1.5 text-xs font-medium text-white shadow-[0_1px_0_rgba(255,255,255,0.2)_inset] transition-colors hover:from-sky-400 hover:to-sky-500 disabled:cursor-not-allowed disabled:opacity-40"

        >
          <AnimatePresence initial={false} mode='wait'>
            {
              (
                saving ?
                  (
                    <motion.span
                      key="saving"
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      exit={{ opacity: 0 }}
                      className="flex items-center gap-2"

                    >
                      <Loader2 size={13} className="animate-spin" />
                      Saving
                    </motion.span>
                  ) : justSaved ? (
                    <motion.span
                      key="saved"
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      exit={{ opacity: 0 }}
                      className="flex items-center gap-2"

                    >
                      <Check size={13} />
                      Saved
                    </motion.span>
                  ) :
                    (
                      <motion.span
                        key="save"
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        className="flex items-center gap-2"
                      >
                        <Save size={13} />
                        Save
                      </motion.span>
                    )
              )
            }
          </AnimatePresence>

        </motion.button>
      </div>

      {status === "failed" && (
        <p role="alert" className="px-4 py-1 text-xs text-red-400">
          Save failed. Your edits are still here. Try again.
        </p>
      )}
      {conflict && (
        <p role="alert" className="px-4 py-1 text-xs text-amber-400">
          The saved file changed while you were editing. Your draft is still open.
        </p>
      )}

      <div className='min-h-0 flex-1'>
        <MonacoEditor
          key={id}
          height="100%"
          theme="vs-dark"
          language={languages.get(extension) || activeTab.language || "plaintext"}
          value={code}
          onChange={(value) => setCode(value || "")}
          options={{
            fontSize: 14,
            automaticLayout: true,
            minimap: { enabled: false },
            wordWrap: "on",
            scrollBeyondLastLine: false,
            padding: { top: 12 },
          }}

        />
      </div>


    </div>
  )
}

export default Editor

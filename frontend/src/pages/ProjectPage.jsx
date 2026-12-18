import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import TopBar from '../components/TopBar'
import ActivityBar from '../components/ActivityBar'
import { AnimatePresence, motion } from 'motion/react'
import Explorer from '../components/Explorer'
import { useParams } from 'react-router-dom'
import { getProjectById } from '../features/project'
import { useDispatch } from 'react-redux'
import { setCurrentProject } from '../redux/projectSlice'
import { getTree } from '../features/file'
import { Bot, Code2, Eye, Files, Maximize2, Minimize2, TerminalSquare } from 'lucide-react'
import Preview from '../components/Preview'
import Editor from '../components/Editor'
import BottomPanel from '../components/BottomPanel'
import AiChat from '../components/AiChat'

function indexFiles(nodes, files = new Map()) {
  for (const node of nodes) {
    if (node.type === "file") {
      files.set(node._id, node)
    } else {
      indexFiles(node.children ?? [], files)
    }
  }
  return files
}

function patchFile(nodes, saved) {
  return nodes.map(node => {
    if (node._id === saved._id) {
      // A later tree refresh can arrive first while a save response is in transit.
      if (node.updatedAt && saved.updatedAt && node.updatedAt > saved.updatedAt) return node
      return { ...node, ...saved }
    }
    if (!node.children?.length) return node
    return { ...node, children: patchFile(node.children, saved) }
  })
}

function ProjectPage() {
  const { id } = useParams()
  const [showExplorer, setShowExplorer] = useState(true)
  const [showAiChat, setShowAiChat] = useState(() => window.innerWidth >= 1024)
  const [showPreview, setShowPreview] = useState(false)
  const [isPreviewFullScreen, setIsPreviewFullScreen] = useState(false)
  const [tree, setTree] = useState([])
  const [loadError, setLoadError] = useState(false)
  const [treeLoaded, setTreeLoaded] = useState(false)
  const [mobilePane, setMobilePane] = useState("explorer")
  const [tabIds, setTabIds] = useState([])
  const [activeId, setActiveId] = useState(null)
  const pendingLoad = useRef(null)
  const [showBottomPanel, setShowBottomPanel] = useState(
    () => Boolean(import.meta.env.VITE_TERMINAL_SERVICE_URL || import.meta.env.VITE_TERMINAL_URL)
  )
  const dispatch = useDispatch()

  // Explorer, Preview and the open tabs all read the same saved files.
  const files = useMemo(() => indexFiles(tree), [tree])
  const openTabs = tabIds.map(tabId => files.get(tabId)).filter(Boolean)
  const activeTab = files.get(activeId) ?? openTabs.at(-1) ?? null

  const loadTree = useCallback(() => {
    const request = getTree(id)
    pendingLoad.current = request
    return request.then(data => {
      // AI events can start several refreshes before the first one finishes.
      if (pendingLoad.current !== request) return
      pendingLoad.current = null
      setLoadError(!Array.isArray(data))
      setTreeLoaded(true)
      if (Array.isArray(data)) setTree(data)
    })
  }, [id])

  useEffect(() => {
    let mounted = true
    const handleGetProject = async () => {
      const data = await getProjectById(id)
      if (mounted) dispatch(setCurrentProject(data?.project ?? null))
    }
    handleGetProject()
    loadTree()
    return () => {
      mounted = false
      pendingLoad.current = null
    }
  }, [id, dispatch, loadTree])

  const showEditor = (preview = false) => {
    setMobilePane("editor")
    setShowPreview(preview)
    setIsPreviewFullScreen(false)
  }

  const openFile = (file) => {
    setTabIds(ids => ids.includes(file._id) ? ids : [...ids, file._id])
    setActiveId(file._id)
    showEditor()
  }

  const closeTab = (tabId) => {
    setTabIds(ids => ids.filter(id => id !== tabId))
    setActiveId(current => current === tabId ? null : current)
  }

  const fileSaved = (saved) => {
    setTree(nodes => patchFile(nodes, saved))

    // Replace any refresh that started before this save was confirmed.
    if (pendingLoad.current) loadTree()
  }

  return (
    <div className='relative flex h-screen flex-col overflow-hidden bg-[#0a0a0c]'>
      <div className='pointer-events-none absolute -top-40 left-1/3 h-96 w-96 rounded-full bg-sky-500/10 blur-[140px]' />
      <div className='pointer-events-none absolute -top-20 right-1/4 h-80 w-80 rounded-full bg-violet-500/10 blur-[140px]' />
      <TopBar
        showPreview={showPreview}
        togglePreview={() => showEditor(!showPreview)}
      />

      <div className='flex flex-1  overflow-hidden'>
        <div className='hidden md:block'>
          <ActivityBar
            showAiChat={showAiChat}
            showExplorer={showExplorer}
            showTerminal={showBottomPanel}
            setShowAiChat={setShowAiChat}
            setShowExplorer={setShowExplorer}
            setShowTerminal={setShowBottomPanel}
          />
        </div>

        <div className={`${mobilePane === "explorer" ? "flex" : "hidden"
          } w-full md:flex md:w-auto`}>

          <AnimatePresence initial={false}>
            {showExplorer && (
              <Explorer
                projectId={id}
                tree={tree}
                loadError={loadError}
                treeLoaded={treeLoaded}
                openFile={openFile}
                reloadTree={loadTree}
              />
            )}
          </AnimatePresence>
        </div>


        <div className={`${mobilePane === "editor" ? "flex" : "hidden"
          } relative w-full min-w-0 flex-1 flex-col overflow-hidden border-x border-white/[0.05] md:flex`}
        >

          <div className='pointer-events-none absolute right-2 top-2 z-40 flex items-center gap-1.5 sm:right-4 sm:top-3 sm:gap-2'>
            {showPreview && (
              <motion.button
                initial={{ opacity: 0, scale: 0.9 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.9 }}
                type="button"
                onClick={() => setIsPreviewFullScreen((v) => !v)}
                title="Fullscreen preview"
                className="pointer-events-auto flex items-center justify-center rounded-lg border border-white/10 bg-[#111113]/95 p-1.5 text-zinc-400 shadow-lg shadow-black/40 backdrop-blur hover:text-white sm:p-2"

              >
                <Maximize2 size={13} />
              </motion.button>
            )}

            <div
              className="pointer-events-auto flex items-center gap-0.5 rounded-lg border border-white/10 bg-[#111113]/95 p-1 shadow-lg shadow-black/40 backdrop-blur"
            >
              <button
                aria-label="Editor"
                onClick={() => showEditor()}
                className={`relative flex items-center gap-1.5 rounded-md px-2 py-1 text-[11px] font-semibold transition-colors sm:px-3 sm:py-1.5 sm:text-xs ${!showPreview ? "text-white" : "text-zinc-500 hover:text-zinc-300"
                  }`}
              >
                {!showPreview && (
                  <motion.div
                    className="absolute inset-0 rounded-md bg-gradient-to-b from-zinc-700 to-zinc-800"
                    transition={{ type: "spring", duration: 0.4, bounce: 0.15 }}

                  />
                )}

                <Code2 size={13} className="relative" />
                <span className='relative hidden sm:inline'>Editor</span>

              </button>
              <button
                aria-label="Preview"
                onClick={() => showEditor(true)}
                className={`relative flex items-center gap-1.5 rounded-md px-2 py-1 text-[11px] font-semibold transition-colors sm:px-3 sm:py-1.5 sm:text-xs ${showPreview ? "text-white" : "text-zinc-500 hover:text-zinc-300"
                  }`}
              >
                {showPreview && (
                  <motion.div
                    className="absolute inset-0 rounded-md bg-gradient-to-b from-zinc-700 to-zinc-800"
                    transition={{ type: "spring", duration: 0.4, bounce: 0.15 }}

                  />
                )}

                <Eye size={13} className="relative" />
                <span className='relative hidden sm:inline'>Preview</span>


              </button>

            </div>

          </div>


          <div className='flex min-h-0 flex-1 overflow-hidden'>
            {showPreview && (
              <div className={isPreviewFullScreen ? "fixed inset-0 z-[100] bg-white" : "min-w-0 flex-1"}>
                <Preview tree={tree} />
                {isPreviewFullScreen && (
                  <button
                    title="Exit fullscreen"
                    onClick={() => setIsPreviewFullScreen(false)}
                    className="absolute right-2 top-2 z-[110] rounded-lg border border-white/10 bg-[#111113]/95 px-2.5 py-1.5 text-zinc-300 shadow-lg hover:text-white"
                  >
                    <Minimize2 size={13} />
                  </button>
                )}
              </div>
            )}
            <div className={showPreview ? "hidden" : "flex min-w-0 flex-1"}>
              <Editor
                key={id}
                activeTab={activeTab}
                openTabs={openTabs}
                openFile={openFile}
                closeTab={closeTab}
                fileSaved={fileSaved}
                reloadTree={loadTree}
              />
            </div>
          </div>


          <AnimatePresence>
            {showBottomPanel && (
              <div className='max-h-[45vh] md:max-h-none'>
                <BottomPanel
                  projectId={id}
                  tree={tree}
                  onClose={() => setShowBottomPanel(false)}
                />
              </div>
            )}

          </AnimatePresence>

        </div>

        <div className={`${mobilePane === "chat" && showAiChat ? "flex" : "hidden"} w-full ${showAiChat ? "md:flex" : "md:hidden"} md:w-auto`}>
          <AiChat projectId={id} reloadTree={loadTree} />
        </div>
      </div>


      <div className='flex items-center justify-around border-t border-white/[0.06] bg-[#0f0f12] py-2 md:hidden'>
        <button
          onClick={() => {
            setMobilePane("explorer")
            setShowExplorer(true)
          }}
          className={`flex flex-col items-center gap-1 px-4 py-1 text-[11px] font-medium transition-colors ${mobilePane === "explorer" ? "text-white" : "text-zinc-500"
            }`}

        >
          <Files size={18}/>
          Files
        </button>

        <button  onClick={() => {
            showEditor()
          }}
          className={`flex flex-col items-center gap-1 px-4 py-1 text-[11px] font-medium transition-colors ${mobilePane === "editor" ? "text-white" : "text-zinc-500"
            }`}
>
          <Code2 size={18}/>
          Editor
        </button>

        <button
         onClick={() => {
            setMobilePane("chat")
            setShowAiChat(true)
          }}
          className={`flex flex-col items-center gap-1 px-4 py-1 text-[11px] font-medium transition-colors ${mobilePane === "chat" ? "text-white" : "text-zinc-500"
            }`}

        >
          <Bot size={18}/>
          AI Chat

        </button>

        <button
         onClick={() => {
            setShowBottomPanel(mobilePane !== "editor" || !showBottomPanel)
            setMobilePane("editor")
          }}
          className={`flex flex-col items-center gap-1 px-4 py-1 text-[11px] font-medium transition-colors ${mobilePane === "editor" && showBottomPanel ? "text-white" : "text-zinc-500"
            }`}

        >
         <TerminalSquare size={18}/>
         Terminal
        </button>
      </div>

    </div>
  )
}

export default ProjectPage

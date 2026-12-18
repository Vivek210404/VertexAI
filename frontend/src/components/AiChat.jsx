import { Bot, FileMinus, FilePen, FilePlus2, FolderPlus, Loader2, Send, Sparkles, User } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useDispatch } from 'react-redux'
import { setUserdata } from '../redux/userSlice'
import { serverUrl } from '../utils/axios'
import { AnimatePresence, motion } from "motion/react"

const TOOL_META = {
    folder_created: { icon: FolderPlus, color: "text-sky-400", label: "Created folder" },
    file_created: { icon: FilePlus2, color: "text-emerald-400", label: "Created file" },
    file_updated: { icon: FilePen, color: "text-amber-400", label: "Updated file" },
    file_deleted: { icon: FileMinus, color: "text-red-400", label: "File deleted" },
};

const ToolBadge = ({ toolType, detail }) => {
    const meta = TOOL_META[toolType]
    if (!meta) return null;
    const Icon = meta.icon
    return (
        <motion.div
            initial={{ opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0 }}
            className="flex items-center justify-center"

        >
            <div className='flex items-center gap-1.5 rounded-full border border-white/[0.08] bg-white/[0.03] px-3 py-1 text-[11.5px] text-zinc-400'>
                <Icon size={14} className={`${meta.color}`} />
                <span >{meta.label}</span>
                {detail && <span className='text-zinc-600'>&middot; {detail}</span>}
            </div>

        </motion.div>
    )
}



// SSE records can straddle chunks, including a split UTF-8 character or CRLF pair.
async function readEvents(body, onEvent) {
    const reader = body.getReader()
    const decoder = new TextDecoder()
    let buffer = ""
    try {
        while (true) {
            const { value, done } = await reader.read()
            buffer += decoder.decode(value, { stream: !done })
            const records = buffer.split(/\r?\n\r?\n/)
            buffer = done ? "" : records.pop()
            for (const record of records) {
                const lines = record.split(/\r?\n/)
                const event = lines.find(line => line.startsWith("event:"))?.slice(6).trim() || "message"
                const payload = lines.filter(line => line.startsWith("data:"))
                    .map(line => line.slice(5).trimStart()).join("\n")
                if (payload) onEvent(event, JSON.parse(payload))
            }
            if (done) break
        }
    } finally {
        reader.releaseLock()
    }
}

function AiChat({ projectId, reloadTree }) {
    const [messages, setMessages] = useState([])
    const [message, setMessage] = useState("")
    const [loading, setLoading] = useState(false)
    const request = useRef(null)
    const dispatch = useDispatch()

    useEffect(() => () => request.current?.abort(), [])

    const onEvent = (type, data) => {
        if (Object.hasOwn(TOOL_META, type)) {
            reloadTree()
            const detail = data.file?.name ?? data.folder?.name
            setMessages(prev => [...prev, { role: "tool", toolType: type, detail }])
        } else if (type === "credits" && data.user?._id) {
            dispatch(setUserdata(data.user))
        } else if (type === "message" && typeof data.content === "string" && data.content) {
            setMessages(prev => [...prev, { role: "assistant", content: data.content }])
        } else if (type === "error") {
            throw new Error(data.message || "AI request failed.")
        }
    }

    const handleChat = async () => {
        const prompt = message.trim()
        if (!prompt || request.current) return

        const controller = new AbortController()
        request.current = controller
        setLoading(true)
        setMessage("")
        setMessages(prev => [...prev, { role: "user", content: prompt }])
        const history = messages
            .filter((msg, index) => !msg.error && msg.role !== "tool" && !messages[index + 1]?.error)
            .slice(-6)
        try {
            const response = await fetch(`${serverUrl}/api/ai/chat`, {
                method: "POST",
                headers: { "Content-Type": "application/json", Accept: "text/event-stream" },
                credentials: "include",
                signal: controller.signal,
                body: JSON.stringify({ projectId, message: prompt, history })
            })

            if (!response.ok) {
                const data = await response.json().catch(() => null)
                const fallback = response.status === 402 ? "Insufficient credits." : "AI request failed."
                throw new Error(data?.message || fallback)
            }

            if (!response.body || !response.headers.get("content-type")?.includes("text/event-stream")) {
                throw new Error("The AI service did not return a message stream.")
            }
            let received = false
            let pending = false
            await readEvents(response.body, (type, data) => {
                received = true
                if (type === "start") pending = true
                if (type === "done") pending = false
                onEvent(type, data)
            })
            if (!received || pending) throw new Error("The AI stream ended early. Check your files before retrying.")
        } catch (error) {
            if (controller.signal.aborted) return
            controller.abort()
            const content = error instanceof SyntaxError ? "Invalid AI response. Try again." : error.message
            setMessages(prev => [...prev, { role: "assistant", content, error: true }])
            setMessage(current => current || prompt)
        } finally {
            request.current = null
            setLoading(false)
        }
    }

    return (
        <div className='flex w-full md:w-80 shrink-0 flex-col border-l border-white/[0.06] bg-[#111113]/90 backdrop-blur-xl'>
            <div className='flex h-10 shrink-0 items-center gap-2 border-b border-white/[0.06] px-3'>
                <span className='text-xs font-semibold tracking-wider text-zinc-300'>VertexAI Chat</span>
            </div>

            <div className='flex-1 space-y-3 overflow-y-auto p-3'>
                {messages.length == 0 && (
                    <div className='mt-10 text-center'>
                        <div className='mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl border border-white/[0.06] bg-white/[0.02]'>
                            <Sparkles size={22} className="text-zinc-600" />
                        </div>
                        <p className='text-sm font-medium text-zinc-400'>What do you want to build?</p>
                        <p className='mt-1.5 text-xs text-zinc-600'>Ask me to create or modify files.</p>
                    </div>
                )}

                <AnimatePresence initial={false}>
                    {messages.map((msg, i) => {
                        if (msg.role == "tool") {
                            return (
                                <ToolBadge key={i} toolType={msg.toolType} detail={msg.detail} />
                            )
                        }
                        const isUser = msg.role == "user"
                        return (
                            <motion.div
                                key={i}
                                initial={{ opacity: 0, y: 6 }}
                                animate={{ opacity: 1, y: 0 }}
                                transition={{ duration: 0.15 }}
                                className={`flex items-start gap-2 ${isUser ? "flex-row-reverse" : ""}`}
                            >
                                <div
                                    className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full ${isUser
                                        ? "bg-white/10 text-zinc-300"
                                        : "bg-gradient-to-br from-sky-400 to-violet-400 text-white"
                                        }`}

                                >
                                    {isUser ? <User size={12} /> : <Bot size={12} />}
                                </div>

                                <div className={`max-w-[85%] rounded-xl px-3 py-2 text-[13px] ${isUser
                                        ? "bg-gradient-to-b from-sky-500 to-sky-600 text-white"
                                        : msg.error
                                            ? "border border-red-500/20 bg-red-500/10 text-red-300"
                                            : "border border-white/[0.06] bg-white/[0.03] text-zinc-300"
                                    }`}
                                >
                                    <p className='whitespace-pre-wrap break-words leading-relaxed'>{msg.content}</p>

                                </div>

                            </motion.div>
                        )
                    })}
                </AnimatePresence>

                {loading && (
                    <div className="flex items-center gap-2 pl-8 text-xs text-zinc-500">
                        <Loader2 size={13} className="animate-spin"/>
                        <span>AI Is Working...</span>
                    </div>
                )}


            </div>

            <div className="border-t border-white/[0.06] p-3">
                <div className='flex items-end gap-2 rounded-lg border border-white/[0.08] bg-white/[0.03] p-2 transition-colors focus-within:border-sky-400/40'>
                    <textarea
                        onChange={(e) => setMessage(e.target.value)}
                        value={message}
                        placeholder="Ask AI to build something..."
                        rows={2}
                        className="flex-1 resize-none bg-transparent text-[13px] text-zinc-200 outline-none placeholder:text-zinc-600"

                    />
                    <motion.button
                        onClick={handleChat}
                        whileHover={{ scale: 1.05 }}
                        whileTap={{ scale: 0.95 }}
                        aria-label="Send message"
                        disabled={loading || !message.trim()}
                        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-gradient-to-b from-sky-500 to-sky-600 text-white shadow-[0_1px_0_rgba(255,255,255,0.2)_inset] transition-opacity hover:from-sky-400 hover:to-sky-500 disabled:cursor-not-allowed disabled:opacity-40"

                    >
                        {loading?<Loader2 size={13} className="animate-spin"/>:<Send size={14} />}
                        
                    </motion.button>
                </div>
            </div>



        </div>
    )
}

export default AiChat

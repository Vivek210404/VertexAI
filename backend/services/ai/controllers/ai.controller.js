import { randomUUID } from "node:crypto"
import { AIMessage, HumanMessage } from "@langchain/core/messages"
import { graph } from "../graph/graph.js"
import { deductCredits, refundCredits } from "../utils/deductCredits.js"
import { getTree } from "../utils/fetchFileAPIs.js"

const buildHistory = (history) => {
    if (!Array.isArray(history)) return []
    return history
        .filter(item => typeof item?.content === "string" && item.content.trim() &&
            (item.role === "user" || item.role === "assistant"))
        .slice(-6)
        .map(item => item.role === "user" ? new HumanMessage(item.content) : new AIMessage(item.content))
}

function sendEvent(res, type, data) {
    if (res.writableEnded || res.destroyed) return
    res.write(`event:${type}\ndata:${JSON.stringify(data)}\n\n`)
}

function messageText(content) {
    if (typeof content === "string") return content
    if (!Array.isArray(content)) return ""
    return content.filter(item => item?.type === "text").map(item => item.text).join("")
}

export const chat = async (req, res) => {
    const { projectId, message, history } = req.body ?? {}
    const userId = req.headers["x-user-id"]
    if (!userId) return res.status(401).json({ message: "Sign in to use AI." })
    if (typeof projectId !== "string" || !/^[a-f\d]{24}$/i.test(projectId) ||
        typeof message !== "string" || !message.trim()) {
        return res.status(400).json({ message: "A project and message are required." })
    }

    const cancel = new AbortController()
    res.once("close", () => cancel.abort())
    const charge = { userId, requestId: randomUUID() }
    let chargeAttempted = false
    let producedOutput = false
    let finalMessage = ""
    try {
        // The tree endpoint is scoped to this user. Never charge for a missing project.
        const tree = await getTree({ userId, projectId })
        if (!Array.isArray(tree) || !tree.length) {
            return res.status(404).json({ message: "Project not found." })
        }
        if (cancel.signal.aborted) return

        const messages = [...buildHistory(history), new HumanMessage(message.trim())]
        const agent = graph({ projectId, userId })
        chargeAttempted = true
        const user = await deductCredits(charge)
        cancel.signal.throwIfAborted()

        res.setHeader("Content-Type", "text/event-stream; charset=utf-8")
        res.setHeader("Cache-Control", "no-cache, no-transform")
        res.setHeader("X-Accel-Buffering", "no")
        res.flushHeaders()
        sendEvent(res, "start", { success: true, message: "AI Started" })
        sendEvent(res, "credits", { user })

        const stream = await agent.stream({ messages }, {
            streamMode: "updates",
            recursionLimit: 40,
            signal: cancel.signal
        })

        for await (const chunk of stream) {
            cancel.signal.throwIfAborted()
            const last = chunk.agent?.messages?.at(-1)
            if (last?.tool_calls?.length) {
                for (const call of last.tool_calls) {
                    sendEvent(res, "tool_start", { tool: call.name })
                }
            } else if (last) {
                finalMessage = messageText(last.content)
                if (finalMessage.trim()) {
                    sendEvent(res, "message", { content: finalMessage })
                    producedOutput = true
                }
            }

            for (const toolMessage of chunk.tools?.messages ?? []) {
                // ToolNode passes errors back to the model so it can retry.
                if (toolMessage.status === "error") continue
                const value = toolMessage.content
                const result = typeof value === "string" ? JSON.parse(value) : value
                if (result?.success && result.operation) {
                    producedOutput = true
                    sendEvent(res, result.operation, result)
                }
            }
        }

        if (!producedOutput) throw new Error("Empty AI response")
        if (!cancel.signal.aborted) {
            sendEvent(res, "done", { success: true, message: finalMessage || "done" })
            res.end()
        }
    } catch (error) {
        const status = error.response?.status ?? error.cause?.response?.status
        if (!chargeAttempted && status === 404) {
            return res.status(404).json({ message: "Project not found." })
        }
        if (!res.headersSent && chargeAttempted && status === 402) {
            return res.status(402).json({ message: "You need 10 credits to use AI." })
        }

        // A timed-out debit may already have committed. Refund by request ID
        // so an unknown or repeated refund can never mint extra credits.
        let failure = "AI request failed. Please try again."
        if (chargeAttempted && !producedOutput) {
            try {
                const user = await refundCredits(charge)
                if (res.headersSent && !cancel.signal.aborted) sendEvent(res, "credits", { user })
            } catch {
                console.error("Could not confirm credit refund", charge.requestId)
                failure = "AI request failed. Check your credit balance before trying again."
            }
        }

        if (cancel.signal.aborted || res.writableEnded) return
        if (!res.headersSent) return res.status(503).json({ success: false, message: failure })
        sendEvent(res, "error", { success: false, message: failure })
        res.end()
    }
}

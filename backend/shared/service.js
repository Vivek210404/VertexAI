import { requireInternal } from "./internal.js"

export function mountService(app, name, router, jsonParser) {
    app.get("/health", (req, res) => res.json({ service: name }))
    // The project service already uses GET / to list a user's projects.
    if (name !== "project") {
        app.get("/", (req, res) => res.json({ message: `hello from ${name}` }))
    }
    app.use(requireInternal, jsonParser, router)
    app.use((error, req, res, next) => {
        if (res.headersSent) return next(error)
        if (error.status === 413) return res.status(413).json({ message: "Request too large" })
        if (error.status === 400) return res.status(400).json({ message: "Invalid request" })
        console.error(`${name} request failed`, error.name, error.code)
        return res.status(500).json({ message: "Service request failed" })
    })
}

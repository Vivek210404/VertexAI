import proxy from "express-http-proxy"
import { internalHeaders } from "../../shared/internal.js"

export const proxyWithHeader = (serviceUrl, path) => {
    if (!serviceUrl) return (req, res) => res.status(503).json({ message: "Service is not configured" })
    return proxy(serviceUrl, {
        limit: "4mb",
        proxyReqPathResolver: path ? () => path : undefined,
        proxyReqOptDecorator: (proxyReqOpts, srcReq) => {
            // Only the gateway can supply identity or internal credentials.
            for (const header of ["x-user-id", "x-internal-token", "cookie", "authorization",
                "origin", "x-forwarded-for", "transfer-encoding"]) {
                delete proxyReqOpts.headers[header]
            }
            Object.assign(proxyReqOpts.headers, internalHeaders())
            if (srcReq.user) {
                proxyReqOpts.headers["x-user-id"] = srcReq.user._id.toString()
            }
            return proxyReqOpts
        }
    })
}

import { timingSafeEqual } from "node:crypto"

const header = "x-internal-token"

export function internalHeaders() {
  const token = process.env.INTERNAL_SERVICE_TOKEN
  return token ? { [header]: token } : {}
}

export function requireInternal(req, res, next) {
  const token = process.env.INTERNAL_SERVICE_TOKEN
  if (!token) {
    // Allow the documented single-machine development setup only.
    const local = ["127.0.0.1", "::1", "::ffff:127.0.0.1"].includes(req.socket.remoteAddress)
    if (local && process.env.NODE_ENV !== "production" && !req.headers.origin &&
        !req.headers["x-forwarded-for"]) return next()
    return res.status(503).json({ message: "Internal service authentication is not configured" })
  }

  const supplied = Buffer.from(req.headers[header] || "")
  const expected = Buffer.from(token)
  if (expected.length !== supplied.length || !timingSafeEqual(expected, supplied)) {
    return res.status(403).json({ message: "Service authentication required" })
  }
  next()
}

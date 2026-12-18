import { useMemo } from 'react'

function buildPreview(tree) {
  const files = new Map()
  function walk(nodes, path = "/") {
    for (const item of nodes) {
      const filePath = path + encodeURIComponent(item.name)
      if (item.type === "file") files.set(filePath, item.content ?? "")
      else walk(item.children ?? [], filePath + "/")
    }
  }

  walk(tree.length === 1 && tree[0].type === "folder" ? tree[0].children ?? [] : tree)
  const entry = files.has("/index.html") ? "/index.html" : [...files.keys()].find(path => path.endsWith("/index.html"))
  if (!entry) {
    return `<!DOCTYPE html>
      <html><body style="margin:0;background:#0a0a0c;color:#999;font:14px Arial,sans-serif;display:grid;place-items:center;height:100vh;">
        <p>Create an index.html file to see the preview.</p>
      </body></html>`
  }

  // Parse off-screen. Resolve project references by path, preserving the order in the HTML.
  const html = files.get(entry)
  const doc = new DOMParser().parseFromString(html, "text/html")
  const base = new URL(entry, "https://project.invalid")
  const localPath = reference => {
    try {
      const url = new URL(reference, base)
      if (url.origin === base.origin && files.has(url.pathname)) return url.pathname
    } catch {
      return null
    }
  }
  const resource = (mime, content) => `data:${mime};charset=utf-8,${encodeURIComponent(content)}`
  let linkedStyle = false
  let linkedScript = false
  for (const link of doc.querySelectorAll('link[rel~="stylesheet" i][href]')) {
    const path = localPath(link.getAttribute("href"))
    if (!path?.endsWith(".css")) continue
    link.href = resource("text/css", files.get(path))
    linkedStyle = true
  }
  for (const script of doc.querySelectorAll("script[src]")) {
    const path = localPath(script.getAttribute("src"))
    if (!path || !/\.m?js$/i.test(path)) continue
    script.src = resource("text/javascript", files.get(path))
    linkedScript = true
  }

  // Keep automatic inclusion for simple projects with no explicit local links.
  const directory = entry.slice(0, entry.lastIndexOf("/") + 1)
  for (const [path, content] of files) {
    if (!path.startsWith(directory)) continue
    if (!linkedStyle && path.endsWith(".css")) {
      const style = doc.createElement("link")
      style.rel = "stylesheet"
      style.href = resource("text/css", content)
      doc.head.append(style)
    } else if (!linkedScript && path.endsWith(".js")) {
      const script = doc.createElement("script")
      script.src = resource("text/javascript", content)
      doc.body.append(script)
    }
  }
  return `<!DOCTYPE html>\n${doc.documentElement.outerHTML}`
}

function Preview({ tree }) {
  const srcDoc = useMemo(() => buildPreview(tree), [tree])

  return (
    <div className='flex h-full w-full flex-col bg-white'>
      <div className='flex h-10 shrink-0 items-center justify-between bg-[#111113] px-4'>
        <div className='flex items-center gap-2'>
          <div className='h-2 w-2 rounded-full bg-emerald-400' />
          <span className='text-xs text-zinc-300'>Preview</span>
        </div>
      </div>

      <div className='min-h-0 flex-1 bg-white'>
        <iframe
          title="Project Preview"
          srcDoc={srcDoc}
          sandbox="allow-scripts allow-forms allow-modals"
          className="h-full w-full border-0"

        />
      </div>


    </div>
  )
}

export default Preview

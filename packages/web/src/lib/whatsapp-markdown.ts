function processNode(node: Node): string {
  if (node.nodeType === Node.TEXT_NODE) {
    return node.textContent ?? ""
  }
  if (node.nodeType !== Node.ELEMENT_NODE) return ""

  const el = node as Element
  const tag = el.tagName.toLowerCase()
  const inner = Array.from(el.childNodes).map(processNode).join("")

  switch (tag) {
    case "p":
      // Skip TipTap's trailing-break placeholder (empty paragraphs)
      return inner.replace(/​/g, "").trim() === "" ? "\n" : inner + "\n\n"
    case "br":
      return "\n"
    case "strong":
    case "b":
      return `*${inner}*`
    case "em":
    case "i":
      return `_${inner}_`
    case "s":
    case "del":
    case "strike":
      return `~${inner}~`
    case "code":
      return `\`${inner}\``
    case "li":
      return `- ${inner.trim()}\n`
    case "ul":
    case "ol":
    case "div":
    case "body":
      return inner
    default:
      return inner
  }
}

export function htmlToWhatsAppMarkdown(html: string): string {
  if (typeof window === "undefined") {
    // SSR fallback: strip tags, preserve paragraph breaks
    return html
      .replace(/<strong>([\s\S]*?)<\/strong>/gi, "*$1*")
      .replace(/<b>([\s\S]*?)<\/b>/gi, "*$1*")
      .replace(/<em>([\s\S]*?)<\/em>/gi, "_$1_")
      .replace(/<i>([\s\S]*?)<\/i>/gi, "_$1_")
      .replace(/<s>([\s\S]*?)<\/s>/gi, "~$1~")
      .replace(/<code>([\s\S]*?)<\/code>/gi, "`$1`")
      .replace(/<li>([\s\S]*?)<\/li>/gi, "- $1\n")
      .replace(/<br\s*\/?>/gi, "\n")
      .replace(/<p>([\s\S]*?)<\/p>/gi, "$1\n\n")
      .replace(/<[^>]*>/g, "")
      .replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"')
      .replace(/\n{3,}/g, "\n\n")
      .trim()
  }

  const doc = new DOMParser().parseFromString(html, "text/html")
  const result = Array.from(doc.body.childNodes).map(processNode).join("")
  return result.replace(/\n{3,}/g, "\n\n").trim()
}

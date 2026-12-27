export type JsonRpcMessage = {
  id?: number | string
  method?: string
  params?: unknown
  result?: unknown
  error?: { code?: unknown; message?: unknown }
}

export function extractLspMessages(buffer: Buffer): {
  messages: JsonRpcMessage[]
  rest: Buffer
} {
  const messages: JsonRpcMessage[] = []
  let offset = 0
  while (true) {
    const headerEnd = buffer.indexOf('\r\n\r\n', offset)
    if (headerEnd === -1) {
      break
    }
    const header = buffer.subarray(offset, headerEnd).toString('utf8')
    const match = /content-length:\s*(\d+)/i.exec(header)
    if (!match) {
      offset = headerEnd + 4
      continue
    }
    const length = Number(match[1])
    const bodyStart = headerEnd + 4
    if (buffer.length < bodyStart + length) {
      break
    }
    const body = buffer.subarray(bodyStart, bodyStart + length).toString('utf8')
    offset = bodyStart + length
    try {
      messages.push(JSON.parse(body) as JsonRpcMessage)
    } catch {
      // Skip malformed frames rather than poisoning the stdio buffer.
    }
  }
  return { messages, rest: buffer.subarray(offset) }
}

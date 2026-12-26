export const headers = { 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' }
export const reply = (data, status = 200) => Response.json(data, { status, headers })
export const fail = (status) => reply({ error: status }, status)

const MAX_BATCH_BYTES = 1024 * 1024
const MAX_MESSAGE_BYTES = 8192

// Enforce the byte limit even for requests without a Content-Length header.
export async function parseBody(request) {
  if (Number(request.headers.get('content-length')) > MAX_BATCH_BYTES) return fail(413)
  if (!request.body) return fail(400)
  const reader = request.body.getReader()
  const chunks = []
  let size = 0
  try {
    while (true) {
      const { value, done } = await reader.read()
      if (done) break
      size += value.byteLength
      if (size > MAX_BATCH_BYTES) {
        await reader.cancel()
        return fail(413)
      }
      chunks.push(value)
    }
    const body = JSON.parse(Buffer.concat(chunks).toString('utf8'))
    if (!body || typeof body !== 'object' || Array.isArray(body)) return fail(400)
    if (size > MAX_MESSAGE_BYTES && !Array.isArray(body.locations)) return fail(413)
    return body
  } catch {
    return fail(400)
  } finally {
    reader.releaseLock()
  }
}

export function fromNode(req) {
  const { method, headers } = req
  return new Request('http://localhost/api/family', {
    method,
    headers,
    body: method === 'POST' ? req : undefined,
    duplex: 'half'
  })
}

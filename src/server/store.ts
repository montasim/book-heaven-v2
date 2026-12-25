import { createHmac, timingSafeEqual } from 'node:crypto'
import { createReadStream, createWriteStream } from 'node:fs'
import { mkdir, open, rm, stat } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { Readable, Transform } from 'node:stream'
import { pipeline } from 'node:stream/promises'
import { AwsClient } from 'aws4fetch'
import { env } from './env.ts'

/* Where ebooks, audiobooks and covers are kept: Cloudflare R2, or a folder on this machine when R2 is not set up. */
export type Store = {
  /** an address the browser may PUT exactly this file to, for a short time */
  putUrl(key: string, size: number, mime: string): Promise<string>
  size(key: string): Promise<number | null>
  head(key: string, bytes: number): Promise<Uint8Array>
  /** answers a request for the file; R2 sends the browser on to a private link */
  serve(key: string, mime: string, req: Request): Promise<Response>
  remove(key: string): Promise<void>
}

const PUT_SECONDS = 6 * 3600 // a big audiobook on a slow line
const GET_SECONDS = 3600 // the player asks again when it runs out

function r2(): Store {
  const client = new AwsClient({ accessKeyId: env.R2_ACCESS_KEY_ID, secretAccessKey: env.R2_SECRET_ACCESS_KEY, service: 's3', region: 'auto' })
  const url = (key: string) => new URL(`https://${env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com/${env.R2_BUCKET}/${key}`)
  const sign = async (u: URL, method: string, seconds: number, headers?: Record<string, string>) => {
    u.searchParams.set('X-Amz-Expires', String(seconds))
    return (await client.sign(u, { method, headers, aws: { signQuery: true, allHeaders: true } })).url
  }
  const ok = (r: Response) => {
    if (!r.ok) throw new Error(`R2 answered ${r.status}`)
    return r
  }
  return {
    putUrl: (key, size, mime) => sign(url(key), 'PUT', PUT_SECONDS, { 'content-type': mime, 'content-length': String(size) }),
    async size(key) {
      const r = await client.fetch(url(key), { method: 'HEAD' })
      return r.status === 404 ? null : Number(ok(r).headers.get('content-length'))
    },
    head: async (key, n) => new Uint8Array(await ok(await client.fetch(url(key), { headers: { range: `bytes=0-${n - 1}` } })).arrayBuffer()),
    async serve(key, mime) {
      const u = url(key)
      u.searchParams.set('response-content-type', mime)
      u.searchParams.set('response-content-disposition', 'inline')
      return new Response(null, { status: 302, headers: { location: await sign(u, 'GET', GET_SECONDS), 'cache-control': 'no-store' } })
    },
    remove: async (key) => void ok(await client.fetch(url(key), { method: 'DELETE' })),
  }
}

const mac = (v: string) => createHmac('sha256', env.AUTH_SECRET).update(`upload:${v}`).digest('base64url')

function folder(): Store & { take(token: string, req: Request): Promise<Response> } {
  const path = (key: string) => {
    if (!/^(ebook|audio|cover)\/[\w-]+\.(epub|pdf|mp3|m4b|m4a|jpg)$/.test(key)) throw new Error('Not a file key')
    return join(env.DATA_DIR, 'files', key)
  }
  return {
    async putUrl(key, size) {
      const v = Buffer.from(JSON.stringify({ key, size, until: Date.now() + PUT_SECONDS * 1000 })).toString('base64url')
      return `/api/upload/${v}.${mac(v)}`
    },
    async take(token, req) {
      const [v = '', sig = ''] = token.split('.')
      const want = Buffer.from(mac(v))
      const got = Buffer.from(sig)
      if (want.length !== got.length || !timingSafeEqual(want, got)) return new Response('Not allowed', { status: 403 })
      const t = JSON.parse(Buffer.from(v, 'base64url').toString()) as { key: string; size: number; until: number }
      if (t.until < Date.now() || !req.body) return new Response('Not allowed', { status: 403 })
      const to = path(t.key)
      await mkdir(dirname(to), { recursive: true })
      let n = 0
      const count = new Transform({
        transform(chunk, _, done) {
          n += chunk.length
          done(n > t.size ? new Error('Too big') : null, chunk)
        },
      })
      try {
        await pipeline(Readable.fromWeb(req.body as never), count, createWriteStream(to))
        if (n !== t.size) throw new Error('Not complete')
      } catch {
        await rm(to, { force: true })
        return new Response('The upload stopped', { status: 400 })
      }
      return new Response(null, { status: 200 })
    },
    size: (key) => stat(path(key)).then((x) => x.size, () => null),
    async head(key, n) {
      const f = await open(path(key))
      try {
        const { buffer, bytesRead } = await f.read(Buffer.alloc(n), 0, n, 0)
        return buffer.subarray(0, bytesRead)
      } finally {
        await f.close()
      }
    },
    async serve(key, mime, req) {
      const size = await this.size(key)
      if (size == null) return new Response('Not found', { status: 404 })
      const headers: Record<string, string> = { 'content-type': mime, 'accept-ranges': 'bytes', 'cache-control': 'private, no-store', 'x-content-type-options': 'nosniff', 'content-disposition': 'inline' }
      const m = /^bytes=(\d*)-(\d*)$/.exec(req.headers.get('range') ?? '')
      let [a, z] = [0, size - 1]
      if (m && (m[1] || m[2])) {
        if (m[1]) [a, z] = [Number(m[1]), m[2] ? Math.min(Number(m[2]), size - 1) : size - 1]
        else a = Math.max(0, size - Number(m[2]))
        if (a > z || a >= size) return new Response(null, { status: 416, headers: { 'content-range': `bytes */${size}` } })
        headers['content-range'] = `bytes ${a}-${z}/${size}`
      }
      headers['content-length'] = String(z - a + 1)
      const body = req.method === 'HEAD' ? null : (Readable.toWeb(createReadStream(path(key), { start: a, end: z })) as ReadableStream)
      return new Response(body, { status: headers['content-range'] ? 206 : 200, headers })
    },
    remove: (key) => rm(path(key), { force: true }),
  }
}

export const local = env.R2_BUCKET ? null : folder()
export const store: Store = local ?? r2()

/** Looks at the first bytes, because a name can say anything. */
export function looksLike(ext: string, b: Uint8Array) {
  const s = Buffer.from(b).toString('latin1')
  if (ext === 'epub') return s.startsWith('PK\x03\x04')
  if (ext === 'pdf') return s.slice(0, 1024).includes('%PDF-')
  if (ext === 'jpg') return s.startsWith('\xff\xd8\xff')
  if (ext === 'mp3') return s.startsWith('ID3') || (b[0] === 0xff && (b[1] & 0xe0) === 0xe0)
  return s.slice(4, 8) === 'ftyp'
}

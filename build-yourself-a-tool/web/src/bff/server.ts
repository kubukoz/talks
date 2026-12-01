// The frontend's thin backend. Runs in Node (inside the Vite dev server) and reads the same data the Scala API reads,
// directly: in real life, the same table. Read-only: anything that writes or applies business rules goes through the
// Scala API.
import { readFile } from 'node:fs/promises'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { fileURLToPath } from 'node:url'
import { AdRecordsSchema, TalkRecordsSchema, type ItemId } from '../generated'
import { matchPath, type BffPath, type BffRoutes, type ItemPreview, type PathParams } from './routes'

const resources = fileURLToPath(new URL('../../../api/src/main/resources/', import.meta.url))

// Mirrors ItemRepository.scala. With a real table, these would be columns rather than code on both sides.
const conferences: Record<string, string> = {
  'scalar-2026': 'Scalar 2026',
  'scala-days-2026': 'Scala Days 2026',
}

// Smithy treats null as absent for optional fields (the data has `"abstract": null`); zod only accepts absent ones.
const readJson = async (path: string): Promise<unknown> =>
  JSON.parse(await readFile(`${resources}${path}`, 'utf-8'), (_, value) => (value === null ? undefined : value))

const formatDuration = (seconds: number) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`

// Read on every request, like a table would be. The records are validated with the schemas generated from
// data.smithy, the same ones the Scala side reads them with.
const previews = async (): Promise<Map<ItemId, ItemPreview>> => {
  const talks = await Promise.all(
    Object.entries(conferences).map(async ([dir, conference]) =>
      TalkRecordsSchema.parse(await readJson(`${dir}/talks.json`)).map(
        (talk): ItemPreview => ({
          id: talk.id,
          kind: 'talk',
          title: talk.title,
          subtitle: `${talk.speakers.map((speaker) => speaker.name).join(', ')} · ${conference} · ${formatDuration(talk.durationSeconds)}`,
          imageUrl: `/api/thumbnails/${dir}/${talk.thumbnail}`,
          tags: talk.tags,
        }),
      ),
    ),
  )
  const ads = AdRecordsSchema.parse(await readJson('ads/ads.json')).map(
    (ad): ItemPreview => ({
      id: ad.id,
      kind: 'ad',
      title: ad.name,
      subtitle: ad.slogan,
      imageUrl: `/api/thumbnails/ads/${ad.logo}`,
      tags: ad.tags,
    }),
  )
  return new Map([...talks.flat(), ...ads].map((preview) => [preview.id, preview]))
}

// One handler per route, typed by BffRoutes: a missing route or a wrong response shape doesn't compile.
// Undefined means not found.
const handlers: { [P in BffPath]: (params: PathParams<P>) => Promise<BffRoutes[P] | undefined> } = {
  '/bff/items/:id/preview': async ({ id }) => (await previews()).get(id as ItemId),
}

const send = (res: ServerResponse, status: number, body: unknown) => {
  res.writeHead(status, { 'Content-Type': 'application/json' })
  res.end(JSON.stringify(body))
}

// Answers every request under /bff/, as JSON; returns false for anything else.
export const handleBffRequest = async (req: IncomingMessage, res: ServerResponse): Promise<boolean> => {
  const { pathname } = new URL(req.url ?? '/', 'http://localhost')
  if (!pathname.startsWith('/bff/')) return false
  try {
    for (const path of Object.keys(handlers) as BffPath[]) {
      const params = matchPath(path, pathname)
      if (!params) continue
      if (req.method !== 'GET') {
        send(res, 405, { error: `${req.method} not allowed` })
        return true
      }
      const body = await handlers[path](params)
      if (body === undefined) send(res, 404, { error: `Nothing at ${pathname}` })
      else send(res, 200, body)
      return true
    }
    send(res, 404, { error: `No route for ${pathname}` })
  } catch (e) {
    send(res, 500, { error: e instanceof Error ? e.message : String(e) })
  }
  return true
}

// The frontend's thin backend. Runs in Node (inside the Vite dev server) and reads the same data the Scala API reads,
// directly: in real life, the same table. Read-only: anything that writes or applies business rules goes through the
// Scala API.
import { readFile } from 'node:fs/promises'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { fileURLToPath } from 'node:url'
import { AdRecordsSchema, TalkRecordsSchema, type PlaylistItem } from '../generated'
import { matchPath, type BffPath, type BffRoutes, type ItemPreview, type PathParams } from './routes'

const resources = fileURLToPath(new URL('../../../api/src/main/resources/', import.meta.url))

// Mirrors ItemRepository.scala. With a real table, these would be columns rather than code on both sides.
const conferences: Record<string, string> = {
  'scalar-2026': 'Scalar 2026',
  'scala-days-2026': 'Scala Days 2026',
  'art-of-scala-2026': 'Art of Scala 2026',
}

// Smithy treats null as absent for optional fields (the data has `"abstract": null`); zod only accepts absent ones.
const readJson = async (path: string): Promise<unknown> =>
  JSON.parse(await readFile(`${resources}${path}`, 'utf-8'), (_, value) => (value === null ? undefined : value))

// Read on every request, like a table would be. The records are validated with the schemas generated from
// data.smithy, the same ones the Scala side reads them with.
const allItems = async (): Promise<PlaylistItem[]> => {
  const talks = await Promise.all(
    Object.entries(conferences).map(async ([dir, conference]) =>
      TalkRecordsSchema.parse(await readJson(`${dir}/talks.json`)).map(
        ({ thumbnail, ...talk }): PlaylistItem => ({
          ...talk,
          type: 'talk',
          conference,
          upcoming: talk.upcoming ?? false,
          thumbnailUrl: `/api/thumbnails/${dir}/${thumbnail}`,
        }),
      ),
    ),
  )
  const ads = AdRecordsSchema.parse(await readJson('ads/ads.json')).map(
    ({ logo, ...ad }): PlaylistItem => ({ ...ad, type: 'ad', logoUrl: `/api/thumbnails/ads/${logo}` }),
  )
  return [...talks.flat(), ...ads]
}

const toPreview = (item: PlaylistItem): ItemPreview =>
  item.type === 'talk'
    ? {
        id: item.id,
        kind: 'talk',
        title: item.title,
        speakers: item.speakers,
        conference: item.conference,
        durationSeconds: item.durationSeconds,
        imageUrl: item.thumbnailUrl,
        tags: item.tags,
        upcoming: item.upcoming,
      }
    : {
        id: item.id,
        kind: 'ad',
        title: item.name,
        author: item.author,
        slogan: item.slogan,
        imageUrl: item.logoUrl,
        tags: item.tags,
      }

// One handler per route, typed by BffRoutes: a missing route or a wrong response shape doesn't compile.
// Undefined means not found.
const handlers: { [P in BffPath]: (params: PathParams<P>) => Promise<BffRoutes[P] | undefined> } = {
  '/bff/items': () => allItems(),
  '/bff/items/:id/preview': async ({ id }) => {
    const item = (await allItems()).find((item) => item.id === id)
    return item && toPreview(item)
  },
}

// The handler of `path`, ready to run, if the path matches. One type parameter ties the params to the handler that takes them.
const route = <P extends BffPath>(path: P, pathname: string): (() => Promise<BffRoutes[P] | undefined>) | undefined => {
  const params = matchPath(path, pathname)
  return params && (() => handlers[path](params))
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
      const run = route(path, pathname)
      if (!run) continue
      if (req.method !== 'GET') {
        send(res, 405, { error: `${req.method} not allowed` })
        return true
      }
      const body = await run()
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

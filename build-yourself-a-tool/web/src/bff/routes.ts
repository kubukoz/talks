// Frontend-only endpoints: served by the frontend's own thin backend (see server.ts), not by the Scala API, and
// described by these types alone. Both the client and the server are checked against BffRoutes, so a path or a
// response shape they disagree on is a compile error.
import type { ItemId, ItemKind, PlaylistItem } from '../generated'

// What a hover card shows. Shaped for the UI, not a copy of the backend's item: the fields a rule can be about stay
// separate, so the card can highlight the one that matters.
export type ItemPreview = {
  id: ItemId
  title: string
  imageUrl: string
  tags: string[]
} & (
  | { kind: Extract<ItemKind, 'talk'>; speakers: { name: string; country?: string }[]; conference: string; durationSeconds: number; upcoming: boolean }
  | { kind: Extract<ItemKind, 'ad'>; author: string; slogan: string }
)

// Path pattern -> response.
export type BffRoutes = {
  // Everything there is, for picking a history from.
  '/bff/items': PlaylistItem[]
  '/bff/items/:id/preview': ItemPreview
}

export type BffPath = keyof BffRoutes

// The `:name` segments of a path pattern as an object type, e.g. '/items/:id/preview' -> { id: string }.
export type PathParams<P extends string> = P extends `${string}:${infer Name}/${infer Rest}`
  ? { [K in Name]: string } & PathParams<`/${Rest}`>
  : P extends `${string}:${infer Name}`
    ? { [K in Name]: string }
    : unknown

export const fillPath = <P extends BffPath>(path: P, params: PathParams<P>): string =>
  path.replace(/:(\w+)/g, (_, name: string) => encodeURIComponent((params as Record<string, string>)[name]))

// The params of `url` if it matches the pattern `path`.
export const matchPath = <P extends BffPath>(path: P, url: string): PathParams<P> | undefined => {
  const names: string[] = []
  const pattern = new RegExp(
    `^${path.replace(/:(\w+)/g, (_, name: string) => {
      names.push(name)
      return '([^/]+)'
    })}$`,
  )
  const match = pattern.exec(url)
  return match ? (Object.fromEntries(names.map((name, i) => [name, decodeURIComponent(match[i + 1])])) as PathParams<P>) : undefined
}

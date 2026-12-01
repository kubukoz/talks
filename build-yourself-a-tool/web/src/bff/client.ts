import { fillPath, type BffPath, type BffRoutes, type PathParams } from './routes'

export const bffGet = async <P extends BffPath>(path: P, params: PathParams<P>): Promise<BffRoutes[P]> => {
  const response = await fetch(fillPath(path, params))
  if (!response.ok) throw new Error(`${response.status}: ${await response.text()}`)
  return (await response.json()) as BffRoutes[P]
}

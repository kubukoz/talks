import { fetchTransport } from '@polyvariant/smithy-ts-runtime'
import { PreviewServiceClient, PlaylistServiceClient } from './generated'

const transport = fetchTransport()

export const playlistApi = new PlaylistServiceClient(transport)
export const previewApi = new PreviewServiceClient(transport)

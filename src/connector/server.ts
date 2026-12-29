import type { AuthInfo } from '@modelcontextprotocol/server'
import { createMcpHandler, withMcpAuth } from 'mcp-handler'
import { connectorConfig, connectorDb, verifyConnectorToken } from './data.ts'
import { INSTRUCTIONS, registerTools } from './tools.ts'

const METADATA_PATH = '/.well-known/oauth-protected-resource/api/mcp'

const handler = createMcpHandler(
  (server) =>
    registerTools(server, (ctx) => {
      const token = (ctx as { http?: { authInfo?: AuthInfo } }).http?.authInfo?.token
      if (!token) throw new Error('Pedido sem login.')
      return connectorDb(connectorConfig(), token)
    }),
  { serverInfo: { name: 'LUNÉ', version: '1.1.0' }, instructions: INSTRUCTIONS },
)

/** O servidor MCP: todo pedido precisa do token de quem conectou. */
export const handleMcp = withMcpAuth(
  handler,
  async (_request, token) => {
    if (!token) return undefined
    const verified = await verifyConnectorToken(connectorConfig(), token).catch(() => null)
    return verified ? { token, scopes: [], ...verified } : undefined
  },
  { required: true, resourceMetadataPath: METADATA_PATH },
)

/** Conta ao Claude onde fazer o login (RFC 9728). */
export function handleMetadata(request: Request): Response {
  const host = request.headers.get('x-forwarded-host') ?? new URL(request.url).host
  const proto =
    request.headers.get('x-forwarded-proto') ?? new URL(request.url).protocol.slice(0, -1)
  return Response.json(
    {
      resource: `${proto}://${host}/api/mcp`,
      authorization_servers: [`${connectorConfig().url}/auth/v1`],
      bearer_methods_supported: ['header'],
      resource_name: 'LUNÉ',
    },
    { headers: { 'Access-Control-Allow-Origin': '*', 'Cache-Control': 'public, max-age=300' } },
  )
}

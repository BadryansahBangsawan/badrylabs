import { z } from 'zod'
import { ApiError, registry } from './common'
import { type Endpoint, endpoints } from './endpoints'
import './push'

type Json = Record<string, unknown>

const ref = (schema: z.ZodType): Json => {
  const id = registry.get(schema)?.id
  if (!id) throw new Error('A request or response schema must be registered with named()')
  return { $ref: `#/components/schemas/${id}` }
}

const json = (schema: z.ZodType) => ({ content: { 'application/json': { schema: ref(schema) } } })

/** A schema of a path, query or header value, written inline. */
const inline = (schema: z.ZodType): Json => {
  if (registry.get(schema)) return ref(schema)
  const { $schema: _, ...rest } = z.toJSONSchema(schema, { io: 'input' }) as Json
  return rest
}

const security = {
  public: [],
  web: [],
  owner: [{ cookie: [] }, { bearer: [] }],
  hq: [{ opsSecret: [] }],
}

function operation(operationId: string, endpoint: Endpoint): Json {
  const parameters: Json[] = []
  for (const [name, schema] of Object.entries(endpoint.params ?? {})) {
    parameters.push({
      name,
      in: 'path',
      required: true,
      schema: schema === 'string' ? { type: 'string' } : inline(schema),
    })
  }
  for (const [name, schema] of Object.entries(endpoint.query?.shape ?? {})) {
    const field = schema as z.ZodType
    parameters.push({
      name,
      in: 'query',
      required: !field.safeParse(undefined).success,
      schema: inline(field),
    })
  }
  // The Android app sends its `versionCode`; one that is too old gets 426.
  if (endpoint.auth === 'owner') {
    parameters.push({
      name: 'X-App-Version',
      in: 'header',
      required: false,
      schema: { type: 'integer', minimum: 1 },
    })
  }
  if (endpoint.idempotent) {
    parameters.push({
      name: 'Idempotency-Key',
      in: 'header',
      required: true,
      schema: { type: 'string', minLength: 8, maxLength: 100 },
    })
  }
  return {
    operationId,
    security: security[endpoint.auth],
    ...(parameters.length > 0 && { parameters }),
    ...(endpoint.body && { requestBody: { required: true, ...json(endpoint.body) } }),
    responses: {
      [endpoint.status]: {
        description: 'OK',
        ...(endpoint.response && json(endpoint.response)),
        ...(endpoint.file && {
          content: { [endpoint.file]: { schema: { type: 'string', format: 'binary' } } },
        }),
      },
      default: { description: 'Error', ...json(ApiError) },
    },
  }
}

export function openApiDocument(): Json {
  const { schemas } = z.toJSONSchema(registry, {
    io: 'input',
    uri: (id) => `#/components/schemas/${id}`,
  })
  const paths: Record<string, Json> = {}
  for (const [operationId, endpoint] of Object.entries(endpoints as Record<string, Endpoint>)) {
    paths[endpoint.path] = {
      ...paths[endpoint.path],
      [endpoint.method]: operation(operationId, endpoint),
    }
  }
  return {
    openapi: '3.1.0',
    info: { title: 'badry.labs', version: '1' },
    paths,
    components: {
      schemas: Object.fromEntries(
        Object.entries(schemas).map(([id, { $schema: _, $id: __, ...schema }]) => [id, schema]),
      ),
      securitySchemes: {
        cookie: { type: 'apiKey', in: 'cookie', name: 'better-auth.session_token' },
        bearer: { type: 'http', scheme: 'bearer' },
        opsSecret: { type: 'http', scheme: 'bearer' },
      },
    },
  }
}

let csrfToken
let csrfRequest

export class ApiError extends Error {
  constructor(message, { status = 0, body = null } = {}) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.body = body
  }
}

async function readBody(response) {
  if (response.status === 204 || response.headers.get('content-length') === '0') {
    return null
  }

  const contentType = response.headers.get('content-type') ?? ''
  if (contentType.includes('application/json')) {
    return response.json()
  }

  const text = await response.text()
  return text ? { message: text } : null
}

export async function refreshCsrfToken() {
  csrfToken = undefined
  csrfRequest = undefined
  return getCsrfToken()
}

async function getCsrfToken() {
  if (csrfToken) return csrfToken
  if (!csrfRequest) {
    csrfRequest = fetch('/api/auth/csrf', { credentials: 'include' })
      .then(async (response) => {
        const body = await readBody(response)
        if (!response.ok || !body?.requestToken) {
          throw new ApiError('De beveiligingstoken kon niet worden opgehaald.', {
            status: response.status,
            body,
          })
        }
        csrfToken = body.requestToken
        return csrfToken
      })
      .catch((error) => {
        csrfRequest = undefined
        throw error
      })
  }
  return csrfRequest
}

export async function apiRequest(path, { method = 'GET', body, signal } = {}) {
  const headers = new Headers()
  const options = { method, headers, credentials: 'include', signal }
  if (body !== undefined) {
    headers.set('Content-Type', 'application/json')
    options.body = JSON.stringify(body)
  }

  if (!['GET', 'HEAD', 'OPTIONS'].includes(method.toUpperCase())) {
    headers.set('X-CSRF-TOKEN', await getCsrfToken())
  }

  let response
  try {
    response = await fetch(path, options)
  } catch (error) {
    if (error.name === 'AbortError') throw error
    throw new ApiError('Geen verbinding met de API. Controleer de verbinding en probeer opnieuw.')
  }

  const responseBody = await readBody(response)
  if (!response.ok) {
    if (response.status === 401) {
      throw new ApiError('Log in om verder te gaan', { status: 401, body: responseBody })
    }
    if (response.status === 403) {
      throw new ApiError('Je hebt geen rechten voor deze actie', { status: 403, body: responseBody })
    }
    const message = response.status >= 500
      ? 'De server kon het verzoek niet verwerken. Probeer het opnieuw.'
      : responseBody?.title ?? responseBody?.message ?? 'Het verzoek is niet gelukt.'
    throw new ApiError(message, { status: response.status, body: responseBody })
  }

  return { data: responseBody, response }
}

const http = require('node:http')
const { timingSafeEqual } = require('node:crypto')

const port = Number(process.env.PORT || process.env.BROWSER_PORT || 3000)
const desktopProxyPort = 3010
const host = process.env.HOST || (process.env.CODESPACES === 'true' ? '0.0.0.0' : '127.0.0.1')
const username = process.env.SAND_USERNAME || ''
const password = process.env.SAND_PASSWORD || ''
const requireAuth = process.env.SAND_REQUIRE_AUTH === 'true'

if (Boolean(username) !== Boolean(password) || username.includes(':')) {
  throw new Error('Set both SAND_USERNAME and SAND_PASSWORD; the username must not contain a colon.')
}

if (requireAuth && !username) {
  throw new Error('Sand authentication is required. Set SAND_USERNAME and SAND_PASSWORD.')
}

const exposed = requireAuth || !['127.0.0.1', '::1', 'localhost'].includes(host)
if (!username && exposed) {
  throw new Error('Refusing to expose Sand without authentication. Set SAND_USERNAME and SAND_PASSWORD.')
}
if (exposed && password.length < 16) {
  throw new Error('SAND_PASSWORD must be at least 16 characters for remote access.')
}

function safeEqual(left, right) {
  const leftBuffer = Buffer.from(left)
  const rightBuffer = Buffer.from(right)
  return leftBuffer.length === rightBuffer.length && timingSafeEqual(leftBuffer, rightBuffer)
}

function isAuthorized(request) {
  if (!username) return true

  const match = /^Basic ([A-Za-z0-9+/]+={0,2})$/.exec(request.headers.authorization || '')
  if (!match) return false

  const decoded = Buffer.from(match[1], 'base64').toString('utf8')
  const separator = decoded.indexOf(':')
  if (separator < 0) return false
  return safeEqual(decoded.slice(0, separator), username) &&
    safeEqual(decoded.slice(separator + 1), password)
}

function hasTrustedOrigin(request) {
  const origin = request.headers.origin
  if (!origin) return request.headers.upgrade?.toLowerCase() !== 'websocket'

  try {
    const parsedOrigin = new URL(origin)
    const forwardedProtocol = request.headers['x-forwarded-proto']?.split(',')[0]
    const requestProtocol = forwardedProtocol || (request.socket.encrypted ? 'https' : 'http')
    return parsedOrigin.host === request.headers.host &&
      parsedOrigin.protocol === `${requestProtocol}:`
  } catch {
    return false
  }
}

function rejectUnauthorized(response) {
  response.writeHead(401, {
    'WWW-Authenticate': 'Basic realm="Sand Desktop", charset="UTF-8"',
    'Cache-Control': 'no-store',
    'Content-Type': 'text/plain; charset=utf-8'
  })
  response.end('Authentication required.')
}

function rejectForbidden(response) {
  response.writeHead(403, {
    'Cache-Control': 'no-store',
    'Content-Type': 'text/plain; charset=utf-8'
  })
  response.end('Cross-origin access is not allowed.')
}

function proxyDesktopRequest(request, response) {
  const headers = { ...request.headers }
  delete headers.authorization
  const upstream = http.request({
    hostname: '127.0.0.1',
    port: desktopProxyPort,
    method: request.method,
    path: request.url,
    headers
  }, (upstreamResponse) => {
    response.writeHead(upstreamResponse.statusCode || 502, upstreamResponse.headers)
    upstreamResponse.pipe(response)
  })

  upstream.on('error', (error) => {
    console.error(`Could not reach the Linux desktop: ${error.message}`)
    if (!response.headersSent) response.writeHead(502, { 'Content-Type': 'text/plain; charset=utf-8' })
    response.end('The Linux desktop is not available. Check that its container is running.')
  })
  request.pipe(upstream)
}

function proxyDesktopUpgrade(request, socket, head) {
  const headers = { ...request.headers }
  delete headers.authorization
  const upstream = http.request({
    hostname: '127.0.0.1',
    port: desktopProxyPort,
    method: request.method,
    path: request.url,
    headers
  })

  upstream.on('upgrade', (response, upstreamSocket, upstreamHead) => {
    socket.write(
      `HTTP/1.1 ${response.statusCode} ${response.statusMessage}\r\n` +
      Object.entries(response.headers).map(([name, value]) => `${name}: ${value}`).join('\r\n') +
      '\r\n\r\n'
    )
    if (upstreamHead.length > 0) socket.write(upstreamHead)
    if (head.length > 0) upstreamSocket.write(head)
    socket.pipe(upstreamSocket)
    upstreamSocket.pipe(socket)
    socket.on('error', () => upstreamSocket.destroy())
    upstreamSocket.on('error', () => socket.destroy())
  })
  upstream.on('response', (response) => {
    socket.write(`HTTP/1.1 ${response.statusCode} ${response.statusMessage}\r\n\r\n`)
    socket.end()
  })
  upstream.on('error', (error) => {
    console.error(`Could not connect the Linux desktop stream: ${error.message}`)
    socket.destroy()
  })
  upstream.end()
}

const server = http.createServer((request, response) => {
  if (!hasTrustedOrigin(request)) {
    rejectForbidden(response)
    return
  }
  if (!isAuthorized(request)) {
    rejectUnauthorized(response)
    return
  }
  proxyDesktopRequest(request, response)
})
server.on('upgrade', (request, socket, head) => {
  if (!hasTrustedOrigin(request)) {
    socket.end('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n')
    return
  }
  if (!isAuthorized(request)) {
    socket.end(
      'HTTP/1.1 401 Unauthorized\r\n' +
      'WWW-Authenticate: Basic realm="Sand Desktop", charset="UTF-8"\r\n' +
      'Connection: close\r\n\r\n'
    )
    return
  }
  proxyDesktopUpgrade(request, socket, head)
})

server.listen(port, host, () => {
  console.log(`Sand is listening on http://${host}:${port}`)
})

server.on('error', (error) => {
  console.error('Could not start Sand:', error.message)
  process.exitCode = 1
})
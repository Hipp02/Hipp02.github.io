const http = require('node:http')

const port = Number(process.env.PORT || process.env.BROWSER_PORT || 3000)
const desktopProxyPort = 3010
const host = process.env.HOST || (process.env.CODESPACES === 'true' ? '0.0.0.0' : '127.0.0.1')

function proxyDesktopRequest(request, response) {
  const upstream = http.request({
    hostname: '127.0.0.1',
    port: desktopProxyPort,
    method: request.method,
    path: request.url,
    headers: request.headers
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
  const upstream = http.request({
    hostname: '127.0.0.1',
    port: desktopProxyPort,
    method: request.method,
    path: request.url,
    headers: request.headers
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
  proxyDesktopRequest(request, response)
})
server.on('upgrade', (request, socket, head) => {
  proxyDesktopUpgrade(request, socket, head)
})

server.listen(port, host, () => {
  console.log(`Sand is listening on http://${host}:${port}`)
})

server.on('error', (error) => {
  console.error('Could not start Sand:', error.message)
  process.exitCode = 1
})
process.env.PORT = process.env.BROWSER_PORT || '3001'
process.env.SAND_PORT = process.env.PORT

async function start() {
  await require('./linux-desktop-runtime').ensureLinuxDesktop()
  require('./web-server')
}

start().catch((error) => {
  console.error(error.message)
  process.exitCode = 1
})

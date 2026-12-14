const { spawn } = require('node:child_process')
const fs = require('node:fs')
const path = require('node:path')

function ensureLinuxDesktop() {
  const composeFile = path.join(__dirname, 'docker-compose.yml')
  const configDirectory = path.join(__dirname, '.sand-desktop')
  try {
    fs.mkdirSync(configDirectory, { recursive: true, mode: 0o700 })
  } catch (error) {
    return Promise.reject(new Error(`Could not create the persistent Linux desktop directory: ${error.message}`))
  }

  return runCompose(composeFile).catch((composeError) =>
    runDockerFallback(composeError)
  )
}

function runCommand(command, args) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { stdio: 'inherit' })
    child.once('error', reject)
    child.once('exit', (code, signal) => {
      if (code === 0) {
        resolve()
        return
      }
      reject(new Error(`${command} exited with ${signal || `status ${code}`}.`))
    })
  })
}

function runCompose(composeFile) {
  return runCommand('docker', [
    'compose', '-f', composeFile, 'up', '--detach', '--build'
  ]).catch(() =>
    runCommand('docker-compose', [
      '-f', composeFile, 'up', '--detach', '--build'
    ])
  )
}

async function runDockerFallback(composeError) {
  const root = __dirname
  const network = 'sand-desktop'

  await runCommand('docker', ['network', 'inspect', network]).catch(() =>
    runCommand('docker', ['network', 'create', network])
  )
  await runCommand('docker', ['volume', 'inspect', 'linux-desktop-config']).catch(() =>
    runCommand('docker', ['volume', 'create', 'linux-desktop-config'])
  )
  await runCommand('docker', ['rm', '--force', 'sand-linux-desktop', 'sand-linux-desktop-proxy']).catch(() => {})
  await runCommand('docker', ['build', '-t', 'sand-linux-desktop:local', path.join(root, 'linux-desktop')])
  await runCommand('docker', ['build', '-t', 'sand-linux-desktop-proxy:local', path.join(root, 'linux-desktop-proxy')])

  await runCommand('docker', [
    'run', '--detach', '--name', 'sand-linux-desktop',
    '--network', network, '--network-alias', 'linux-desktop',
    '--shm-size', '1gb',
    '--restart', 'unless-stopped',
    '--env', 'PUID=1000', '--env', 'PGID=1000',
    '--env', 'TZ=Etc/UTC', '--env', 'TITLE=Sand Linux Desktop',
    '--env', 'SELKIES_FRAMERATE=30,15-60',
    '--volume', 'linux-desktop-config:/config',
    'sand-linux-desktop:local'
  ])

  await runCommand('docker', [
    'run', '--detach', '--name', 'sand-linux-desktop-proxy',
    '--network', network, '--publish', '127.0.0.1:3010:3002',
    '--restart', 'unless-stopped',
    '--env', `CODESPACES=${process.env.CODESPACES || 'false'}`,
    '--env', `CODESPACE_NAME=${process.env.CODESPACE_NAME || ''}`,
    '--env', `GITHUB_CODESPACES_PORT_FORWARDING_DOMAIN=${process.env.GITHUB_CODESPACES_PORT_FORWARDING_DOMAIN || ''}`,
    '--env', `SAND_PORT=${process.env.SAND_PORT || process.env.BROWSER_PORT || '3001'}`,
    '--env', 'DESKTOP_PORT=3002',
    'sand-linux-desktop-proxy:local'
  ]).catch((error) => {
    throw new Error(`Could not start the Linux desktop (Docker Compose unavailable: ${composeError.message}; fallback failed: ${error.message})`)
  })
}

module.exports = { ensureLinuxDesktop }

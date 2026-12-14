# Sand Desktop

Sand runs a real Linux XFCE desktop with Chromium inside a Docker container. Selkies streams that desktop to the browser; it is a remote desktop client, not an embedded website pretending to be an operating system. Chromium starts automatically in the desktop.

## Run

For local use, Docker is required. Run:

```sh
npm start
```

Then visit `http://127.0.0.1:3001`. The site proxies Selkies directly, so the desktop is the page itself rather than an iframe inside a separate browser UI. Sand uses loopback networking outside Codespaces, so the desktop link is local and does not depend on hosted Codespaces billing.

GitHub Pages is static hosting and cannot run Docker or a Linux desktop. The Pages homepage is a connection page: enter the HTTPS address of the server running Sand, or `http://127.0.0.1:3001/` for a local instance. It remembers the address in your browser and opens the live Selkies desktop directly. Remote servers require HTTPS and prompt for the configured username and password.

### Always-on Linux server

Sand can start automatically when a Linux server boots. The server needs Docker, Node.js/npm, a public DNS name, and HTTPS. Point the DNS name to your server and allow inbound HTTPS (port 443); keep Sand itself bound to localhost behind a TLS reverse proxy. The provided systemd unit starts Sand at boot, and the Docker containers restart automatically.

For a Debian/Ubuntu server, clone this repository into `/opt/sand`, create a dedicated `sand` user with Docker access, install npm dependencies, then install the service and credentials:

```sh
sudo git clone https://github.com/Hipp02/Hipp02.github.io.git /opt/sand
sudo useradd --system --create-home --shell /usr/sbin/nologin sand
sudo usermod -aG docker sand
sudo chown -R sand:sand /opt/sand
sudo -u sand npm ci --omit=dev --prefix /opt/sand
sudo install -d -m 700 /etc/sand
sudo install -m 600 deploy/sand.env.example /etc/sand/sand.env
sudoedit /etc/sand/sand.env
sudo install -m 644 deploy/sand.service /etc/systemd/system/sand.service
sudo systemctl daemon-reload
sudo systemctl enable --now sand
```

Set a unique username and a `SAND_PASSWORD` of at least 16 characters in `/etc/sand/sand.env`; do not commit that file. Install Caddy, replace `desktop.example.com` in `deploy/Caddyfile.example` with a DNS name pointing to your server, then install that Caddyfile at `/etc/caddy/Caddyfile` and reload Caddy. It obtains TLS and proxies the WebSocket stream. Do not expose port `3001` or `3010` directly to the internet. Enter the final HTTPS server URL on the Pages connection page to use it. If this repository is installed somewhere other than `/opt/sand`, update `WorkingDirectory` in the systemd unit before installing it.

Remote binding requires both `SAND_USERNAME` and `SAND_PASSWORD`; the server refuses to listen publicly without them. The same login protects the desktop page and its WebSocket stream. For Codespaces, store both values as Codespaces secrets and keep the forwarded port private.

For local use without a remote server, run `npm start` with Docker running and connect to `http://127.0.0.1:3001/`. Docker Compose is preferred when installed; Sand also supports standard Docker without the Compose plugin.

## Linux Desktop

- The Linux desktop uses XFCE and includes Chromium, Mousepad (a simple text editor), Git, Node.js/npm, Python, build tools, curl, jq, ripgrep, and archive utilities.
- Chromium opens automatically. Use it to download software; for packages in Ubuntu's repositories, open the desktop Terminal and run `sudo apt update` followed by `sudo apt install <package>`. Install software only from sources you trust.
- Desktop settings, browser profiles, and files under `/config` (including Desktop, Documents, and Downloads) persist in the Docker Compose `linux-desktop-config` volume across desktop container restarts and recreations. The volume is separate from the Git workspace and is retained only while the Codespace's Docker storage is retained; back up important files before deleting the Codespace or its Docker volumes.
- To reduce streaming load and input lag, the remote desktop starts at 30 FPS without reducing its resolution. In the desktop's Selkies settings, adjust Frames per second from 15 to 60 to suit your connection. Higher frame rates use more CPU and bandwidth; network latency in the Codespaces tunnel cannot be eliminated by this setting.
- Sand's previous web-only Browser, Files, Notes, and launcher are no longer part of the page; use the Linux desktop's own applications instead.
- The old **Sand: Back up profile** and **Sand: Restore profile** tasks do not back up the Linux desktop container.

## Isolation And Limits

- The Linux desktop is a container, not a virtual machine: it has its own filesystem but shares the Codespace host kernel. Its terminal has administrator access inside that container; this does not grant administrator access to the Codespace host.
- Chromium runs without its browser sandbox because the desktop container does not permit the namespaces Chromium needs. The outer desktop container still isolates it from the host, but a compromised browser could access files and privileges inside the desktop container. Browse only sites you trust, and keep remote access protected by HTTPS and the configured login.
- This Linux Codespace cannot be converted into a real Windows desktop. Running genuine Windows requires a separate, licensed Windows VM/host and a remote-desktop service; this Codespace has neither a Windows host nor `/dev/kvm`. A Windows-like XFCE theme would only change the appearance, not the operating system.
- Do not expose the Sand Codespaces port publicly. Anyone who can use the Linux desktop can control that container.
- This cannot hide the desktop from screen-recording software or monitoring on the computer or Codespace host. Websites opened in the Linux desktop's browser still receive requests and may observe your network address.

The optional Electron app (`npm run desktop`) remains separate from Sand Desktop.

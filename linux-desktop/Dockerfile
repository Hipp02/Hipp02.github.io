FROM lscr.io/linuxserver/webtop:ubuntu-xfce

USER root

RUN set -eux; \
  apt-get update; \
  apt-get install -y --no-install-recommends \
    ca-certificates \
    build-essential \
    chromium \
    curl \
    git \
    gnupg \
    jq \
    mousepad \
    nano \
    nodejs \
    python3 \
    python3-pip \
    python3-venv \
    ripgrep \
    unzip \
    vim-tiny \
    wget \
    zip; \
  rm -rf /var/lib/apt/lists/*

COPY install-browser-launcher /custom-cont-init.d/10-install-browser-launcher
COPY wrapped-google-chrome /usr/local/bin/wrapped-google-chrome
COPY chromium-autostart.desktop /etc/xdg/autostart/chromium.desktop

RUN chmod 755 \
    /custom-cont-init.d/10-install-browser-launcher \
    /usr/local/bin/wrapped-google-chrome \
  && chmod 644 /etc/xdg/autostart/chromium.desktop \
  && if [ -f /usr/share/applications/google-chrome.desktop ]; then \
    sed -i 's|/usr/bin/google-chrome-stable|/usr/local/bin/wrapped-google-chrome|g' \
      /usr/share/applications/google-chrome.desktop; \
  fi

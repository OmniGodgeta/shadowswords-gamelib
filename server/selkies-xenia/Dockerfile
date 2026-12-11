# Xbox 360 via the Linux Xenia Canary AppImage (xenia-canary 47c5fe5,
# 2026-12-06). The project is still marked experimental. Extracted at build
# time for the same reason as the other streams.
FROM ghcr.io/selkies-project/selkies/desktop:main-ubuntu26.04

USER root
RUN apt-get update && apt-get install -y --no-install-recommends wget ca-certificates libsdl3-0 \
 && wget -q -O /opt/xenia.appimage \
      "https://github.com/xenia-canary/xenia-canary/releases/download/47c5fe5/xenia_canary_linux.AppImage" \
 && chmod +x /opt/xenia.appimage \
 && cd /opt && ./xenia.appimage --appimage-extract \
 && mv squashfs-root xenia-extracted \
 && chmod -R a+rX xenia-extracted \
 && rm xenia.appimage \
 && rm -rf /var/lib/apt/lists/*

USER ubuntu

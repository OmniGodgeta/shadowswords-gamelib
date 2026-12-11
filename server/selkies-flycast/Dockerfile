# Dreamcast, Naomi, Naomi 2 and Atomiswave. Flycast 2.7 AppImage, extracted
# once at build time so a later kill can see the real process. No autostart:
# the idle watcher would only have to shut an empty window down again.
FROM ghcr.io/selkies-project/selkies/desktop:main-ubuntu26.04

USER root
RUN apt-get update && apt-get install -y --no-install-recommends wget ca-certificates \
 && wget -q -O /opt/flycast.appimage \
      "https://github.com/flyinghead/flycast/releases/download/v2.7/flycast-x86_64-2.7.AppImage" \
 && chmod +x /opt/flycast.appimage \
 && cd /opt && ./flycast.appimage --appimage-extract \
 && mv squashfs-root flycast-extracted \
 && rm flycast.appimage \
 && rm -rf /var/lib/apt/lists/*

USER ubuntu

# PlayStation 3 via the rolling Linux RPCS3 AppImage pinned to the build
# that existed on 2026-12-10. Firmware is the owner's PS3UPDAT.PUP, mounted
# at run time, never baked into the image.
FROM ghcr.io/selkies-project/selkies/desktop:main-ubuntu26.04

USER root
RUN apt-get update && apt-get install -y --no-install-recommends wget ca-certificates \
 && wget -q -O /opt/rpcs3.appimage \
      "https://github.com/RPCS3/rpcs3-binaries-linux/releases/download/build-33afa21ffc9df88724b54fe610661dff569353ef/rpcs3-v0.0.44-20769-33afa21f_linux64.AppImage" \
 && chmod +x /opt/rpcs3.appimage \
 && cd /opt && ./rpcs3.appimage --appimage-extract \
 && mv squashfs-root rpcs3-extracted \
 && rm rpcs3.appimage \
 && rm -rf /var/lib/apt/lists/*

COPY --chown=ubuntu:ubuntu Default.yml /home/ubuntu/.config/rpcs3/input_configs/global/Default.yml

USER ubuntu

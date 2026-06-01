FROM ubuntu:24.04

ENV DEBIAN_FRONTEND=noninteractive

RUN apt-get update && apt-get install -y \
    bash \
    curl \
    wget \
    ca-certificates \
    gnupg2 \
    lsb-release \
    procps \
    nano \
    vim-tiny \
    less \
    file \
    git \
    python3 \
    python3-pip \
    pulseaudio \
    pavucontrol \
    xpra \
    xvfb \
    x11vnc \
    websockify \
    novnc \
    openbox \
    tint2 \
    pcmanfm \
    lxterminal \
    dbus \
    dbus-x11 \
    xdg-utils \
    desktop-file-utils \
    unzip \
    zip \
    locales \
    tzdata \
    && rm -rf /var/lib/apt/lists/*

RUN useradd -m -s /bin/bash cloud

RUN mkdir -p /etc/skel/Desktop /etc/skel/Documents /etc/skel/Downloads /var/lib/cloudos

COPY docker/workspace/start-workspace.sh /usr/local/bin/start-workspace.sh
COPY docker/workspace/neofetch /usr/local/bin/neofetch
COPY docker/workspace/fastfetch /usr/local/bin/fastfetch
RUN chmod +x /usr/local/bin/start-workspace.sh /usr/local/bin/neofetch /usr/local/bin/fastfetch

ENV HOME=/home/cloud
WORKDIR /home/cloud
ENTRYPOINT ["/usr/local/bin/start-workspace.sh"]

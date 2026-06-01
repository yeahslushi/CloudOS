#!/usr/bin/env bash
set -euo pipefail

mkdir -p /home/cloud/Desktop /home/cloud/Documents /home/cloud/Downloads /home/cloud/.local/share/applications /var/lib/cloudos
chown -R cloud:cloud /home/cloud /var/lib/cloudos || true

if [[ ! -f /home/cloud/README-CLOUDOS.txt ]]; then
  cat >/home/cloud/README-CLOUDOS.txt <<MSG
Welcome to your CloudOS workspace.

This shell runs inside your own Docker workspace container.
Limits:
- Memory: ${CLOUDOS_MEMORY_LIMIT:-4g}
- CPU: ${CLOUDOS_CPU_LIMIT:-1.5}
- Root filesystem target: ${CLOUDOS_DISK_LIMIT:-5g}

Notes:
- Your home folder is mounted at /home/cloud and persists across restarts.
- Install packages from OxideOS Package Center. The host service applies installs for you.
- Containers still share the host kernel, so uname may reflect the host kernel version.
MSG
  chown cloud:cloud /home/cloud/README-CLOUDOS.txt || true
fi

export HOME=/home/cloud
export USER=cloud
export DISPLAY=:1
export XDG_RUNTIME_DIR=/tmp/runtime-cloud
mkdir -p "$XDG_RUNTIME_DIR"
chmod 700 "$XDG_RUNTIME_DIR"

mkdir -p /run/dbus
dbus-uuidgen --ensure=/etc/machine-id 2>/dev/null || true
dbus-daemon --system --fork > /tmp/system-dbus.log 2>&1 || true

pulseaudio --system --disallow-exit --exit-idle-time=-1 --log-target=stderr > /tmp/pulseaudio.log 2>&1 || true &
xpra start :1 --bind-tcp=0.0.0.0:14500 --html=on --daemon=no --exit-with-children=no --start-child=openbox --pulseaudio=yes --notifications=no --webcam=no --mdns=no --speaker=on --microphone=off --resize-display=yes --start=tint2 &
sleep 0.5
x11vnc -display :1 -forever -nopw -shared -ncache 10 -ncache_cr -rfbport 5900 &
websockify --web=/usr/share/novnc 6080 localhost:5900 &

exec tail -f /dev/null

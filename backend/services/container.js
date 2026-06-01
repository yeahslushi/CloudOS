const { execFile, spawn } = require('child_process');
const { promisify } = require('util');
const path = require('path');
const fs = require('fs').promises;
const { getUserHomeDir, initUserStorage } = require('./storage');

const execFileP = promisify(execFile);

const CONTAINER_IMAGE = process.env.CONTAINER_IMAGE || 'cloudos-workspace:latest';
const CONTAINER_RAM = process.env.CONTAINER_RAM || '2g';
const CONTAINER_CPUS = process.env.CONTAINER_CPUS || '1.5';
const CONTAINER_SHM = process.env.CONTAINER_SHM || '1g';
const CONTAINER_FLATPAK_MODE = process.env.CONTAINER_FLATPAK_MODE || 'permissive';
const VNC_BASE_PORT = parseInt(process.env.VNC_BASE_PORT || '6900', 10);
const XPRA_BASE_PORT = parseInt(process.env.XPRA_BASE_PORT || '7900', 10);
const HOST_ADDR = process.env.HOST_ADDR || 'localhost';
const CLOUDOS_HOME = '/home/cloudos';
const CONTAINER_PROFILE = process.env.CONTAINER_PROFILE || 'gaming';
const WORKSPACE_IMAGE_VERSION = '2026-05-flatpak-display-4';

const containerMap = new Map();
const startLocks = new Map();
const launchedApps = new Map();

const APP_CATALOG = [
  { id: 'firefox', name: 'Firefox ESR', icon: '🦊', category: 'Internet', description: 'Full GUI browser inside the isolated Linux workspace.', packages: ['firefox-esr'] },
  { id: 'chromium', name: 'Chromium', icon: '🌐', category: 'Internet', description: 'Chromium browser inside the Linux workspace.', packages: ['chromium'] },
  { id: 'brave-flatpak', name: 'Brave Browser Flatpak', icon: '🦁', category: 'Internet', description: 'Flatpak + Flathub install for Brave inside the user workspace.', packages: ['flatpak', 'xdg-desktop-portal', 'xdg-desktop-portal-gtk'], flatpakApps: ['com.brave.Browser'] },
  { id: 'spotify', name: 'Spotify Web App', icon: '🎵', category: 'Media', description: 'Chromium and audio tools for Spotify web playback through the audio desktop.', packages: ['chromium', 'pulseaudio', 'pavucontrol'] },
  { id: 'spotify-flatpak', name: 'Spotify Flatpak', icon: '🎧', category: 'Media', description: 'Native Spotify Flatpak through Xpra audio.', packages: ['flatpak', 'xdg-desktop-portal', 'xdg-desktop-portal-gtk'], flatpakApps: ['com.spotify.Client'] },
  { id: 'code-lite', name: 'Code Tools', icon: '💻', category: 'Developer', description: 'Git, Node, Python, build tools, jq, ripgrep, and editors.', packages: ['git', 'nodejs', 'npm', 'python3', 'python3-pip', 'build-essential', 'jq', 'ripgrep', 'nano', 'vim'] },
  { id: 'devops', name: 'DevOps Workbench', icon: '⚙️', category: 'Developer', description: 'Docker CLI, compose, SSH, rsync, make, cmake, and debugging tools.', packages: ['docker.io', 'docker-compose', 'openssh-client', 'rsync', 'make', 'cmake', 'gdb', 'strace', 'lsof'] },
  { id: 'office-lite', name: 'Office Lite', icon: '📄', category: 'Office', description: 'LibreOffice Writer/Calc compatible office apps.', packages: ['libreoffice-writer', 'libreoffice-calc'] },
  { id: 'productivity', name: 'Productivity Suite', icon: '📚', category: 'Office', description: 'Thunderbird, PDF tools, spellcheck dictionaries, and document utilities.', packages: ['thunderbird', 'evince', 'poppler-utils', 'hunspell', 'hunspell-en-us'] },
  { id: 'graphics', name: 'Graphics Pack', icon: '🎨', category: 'Creative', description: 'GIMP and image tools for basic design work.', packages: ['gimp', 'imagemagick'] },
  { id: 'creative-studio', name: 'Creative Studio', icon: '🖌️', category: 'Creative', description: 'Inkscape, Krita, Blender, and asset conversion tools.', packages: ['inkscape', 'krita', 'blender', 'webp'] },
  { id: 'network-tools', name: 'Network Tools', icon: '🛰️', category: 'System', description: 'Ping, DNS, traceroute, curl, nmap, tcpdump, and net tools.', packages: ['iputils-ping', 'dnsutils', 'traceroute', 'curl', 'wget', 'nmap', 'tcpdump', 'net-tools'] },
  { id: 'vpn-tools', name: 'VPN & Privacy Tools', icon: '🛡️', category: 'System', description: 'WireGuard, OpenVPN, Tor, proxychains, and SOCKS helpers for Linux routing.', packages: ['wireguard-tools', 'openvpn', 'tor', 'proxychains4', 'torsocks'] },
  { id: 'wayland-compat', name: 'Fake Wayland Session', icon: '🪟', category: 'System', description: 'Weston headless compositor, Xwayland, wl-clipboard, and portals for Wayland-aware apps.', packages: ['weston', 'xwayland', 'wl-clipboard', 'xdg-desktop-portal', 'xdg-desktop-portal-gtk'] },
  { id: 'media', name: 'Media Pack', icon: '🎬', category: 'Media', description: 'VLC, ffmpeg, and media helpers.', packages: ['vlc', 'ffmpeg'] },
  { id: 'gaming-lite', name: 'Gaming Lite', icon: '🎮', category: 'Gaming', description: 'Mesa Vulkan/OpenGL tools and lightweight game/runtime helpers.', packages: ['mesa-utils', 'vulkan-tools'], optionalPackages: ['game-data-packager'] },
  { id: 'gaming-performance', name: 'Gaming Performance Stack', icon: '🚀', category: 'Gaming', description: 'GameMode, MangoHud, vkBasalt, Gamescope where available, Vulkan ICD tools, and 32-bit library support.', packages: ['mesa-utils', 'vulkan-tools', 'libgl1-mesa-dri', 'libvulkan1', 'mesa-vulkan-drivers', 'gamemode'], optionalPackages: ['mangohud', 'vkbasalt', 'gamescope', 'libgl1-mesa-dri:i386', 'mesa-vulkan-drivers:i386', 'libvulkan1:i386'], commands: ['dpkg --add-architecture i386 || true'] },
  { id: 'heroic-flatpak', name: 'Heroic Games Launcher', icon: '🏆', category: 'Gaming', description: 'Flatpak launcher for Epic/GOG/Amazon game libraries.', packages: ['flatpak', 'xdg-desktop-portal', 'xdg-desktop-portal-gtk', 'mesa-utils', 'vulkan-tools'], flatpakApps: ['com.heroicgameslauncher.hgl'] },
  { id: 'prismlauncher-flatpak', name: 'Prism Launcher', icon: '⛏️', category: 'Gaming', description: 'Minecraft launcher Flatpak with Java runtime support from Flathub.', packages: ['flatpak', 'xdg-desktop-portal', 'xdg-desktop-portal-gtk'], flatpakApps: ['org.prismlauncher.PrismLauncher'] },
  { id: 'flatpak', name: 'Flatpak + Flathub', icon: '📦', category: 'System', description: 'Flatpak runtime with Flathub configured for desktop apps.', packages: ['flatpak', 'xdg-desktop-portal', 'xdg-desktop-portal-gtk'], commands: [`runuser -u cloudos -- env HOME=${CLOUDOS_HOME} flatpak remote-add --user --if-not-exists flathub https://flathub.org/repo/flathub.flatpakrepo`] },
  { id: 'sober-roblox', name: 'Sober Roblox Runtime', icon: '🎮', category: 'Gaming', description: 'Flatpak/Flathub install for Sober, plus Vulkan and Wayland/Xwayland compatibility tools.', packages: ['flatpak', 'xdg-desktop-portal', 'xdg-desktop-portal-gtk', 'mesa-utils', 'vulkan-tools', 'weston', 'xwayland'], flatpakApps: ['org.vinegarhq.Sober'] },
];

const docker = async (...args) => {
  try {
    const { stdout, stderr } = await execFileP('docker', args, { maxBuffer: 1024 * 1024 * 8 });
    if (stderr) console.log('[DOCKER STDERR]', stderr);
    return stdout.trim();
  } catch (err) {
    console.error('[DOCKER ERROR]', args.join(' '));
    console.error(err.stderr || err.message);
    throw new Error(`docker ${args[0]} failed: ${err.stderr || err.message}`);
  }
};

const containerName = (userId) => `cloudos-user-${userId}`;
const getVncPort = (userId) => VNC_BASE_PORT + (parseInt(userId.slice(-3), 16) % 1000);
const getXpraPort = (userId) => XPRA_BASE_PORT + (parseInt(userId.slice(-3), 16) % 1000);
const getAppCatalog = () => APP_CATALOG;
const pathExists = async (target) => {
  try {
    await fs.access(target);
    return true;
  } catch {
    return false;
  }
};

const shellQuote = (value) => `'${String(value).replace(/'/g, "'\\''")}'`;
const cloudosBaseEnv = [
  `HOME=${CLOUDOS_HOME}`,
  'USER=cloudos',
  'LOGNAME=cloudos',
  'DISPLAY=:1',
  'XDG_RUNTIME_DIR=/tmp/runtime-cloudos',
  'WAYLAND_DISPLAY=wayland-1',
  'DBUS_SESSION_BUS_ADDRESS=unix:path=/tmp/runtime-cloudos/bus',
  'GDK_BACKEND=x11',
  'SDL_VIDEODRIVER=x11',
  'XDG_SESSION_TYPE=x11',
  `XDG_DATA_DIRS=${CLOUDOS_HOME}/.local/share/flatpak/exports/share:/var/lib/flatpak/exports/share:/usr/local/share:/usr/share`,
].join(' ');
const flatpakSessionEnv = [
  `HOME=${CLOUDOS_HOME}`,
  'USER=cloudos',
  'LOGNAME=cloudos',
  'XDG_RUNTIME_DIR=/tmp/runtime-cloudos',
  `XDG_DATA_DIRS=${CLOUDOS_HOME}/.local/share/flatpak/exports/share:/var/lib/flatpak/exports/share:/usr/local/share:/usr/share`,
].join(' ');
const runAsCloudos = (cmd) => `runuser -u cloudos -- env ${cloudosBaseEnv} ${cmd}`;
const runFlatpakSession = (cmd) => `runuser -u cloudos -- env ${flatpakSessionEnv} dbus-run-session -- ${cmd}`;
const runFlatpakSessionShell = (script) => `runuser -u cloudos -- env ${flatpakSessionEnv} dbus-run-session -- bash -lc ${shellQuote(script)}`;
const cleanDesktopExec = (exec) => String(exec || '')
  .replace(/%[a-zA-Z]/g, '')
  .replace(/@@u?/g, '')
  .replace(/@@/g, '')
  .replace(/--file-forwarding/g, '')
  .replace(/\s+/g, ' ')
  .trim();

const sleep = (ms) => new Promise(resolve => setTimeout(resolve, ms));

const ensureImage = async () => {
  try {
    const version = await docker('image', 'inspect', '--format', '{{ index .Config.Labels "cloudos.workspace.version" }}', CONTAINER_IMAGE);
    if (version === WORKSPACE_IMAGE_VERSION && process.env.CONTAINER_REBUILD_IMAGE !== '1') return;
    console.log(`[CONTAINER] Workspace image version ${version || 'unknown'} != ${WORKSPACE_IMAGE_VERSION}; rebuilding...`);
  } catch {}

  console.log('[CONTAINER] Building low-latency workspace image...');
  const startScript = [
    '#!/bin/bash',
    'set -e',
    `mkdir -p ${CLOUDOS_HOME} ${CLOUDOS_HOME}/.local/share/applications ${CLOUDOS_HOME}/Desktop /tmp/runtime-cloudos /tmp/.X11-unix`,
    `chown -R cloudos:cloudos ${CLOUDOS_HOME} /tmp/runtime-cloudos`,
    'chmod 700 /tmp/runtime-cloudos',
    'chmod 1777 /tmp/.X11-unix',
    `export HOME=${CLOUDOS_HOME}`,
    'export USER=cloudos',
    'export DISPLAY=:1',
    'export XDG_RUNTIME_DIR=/tmp/runtime-cloudos',
    'export WAYLAND_DISPLAY=wayland-1',
    'export GDK_BACKEND=x11',
    'export SDL_VIDEODRIVER=x11',
    'export XDG_SESSION_TYPE=x11',
    'export __GL_THREADED_OPTIMIZATIONS=1',
    'export MESA_GL_VERSION_OVERRIDE=${MESA_GL_VERSION_OVERRIDE:-4.6}',
    'export DXVK_HUD=${DXVK_HUD:-0}',
    'mkdir -p /run/dbus',
    'dbus-uuidgen --ensure=/etc/machine-id 2>/dev/null || true',
    'dbus-daemon --system --fork > /tmp/system-dbus.log 2>&1 || true',
    'runuser -u cloudos -- env HOME=/home/cloudos XDG_RUNTIME_DIR=/tmp/runtime-cloudos dbus-daemon --session --fork --address=unix:path=/tmp/runtime-cloudos/bus || true',
    'export DBUS_SESSION_BUS_ADDRESS=unix:path=/tmp/runtime-cloudos/bus',
    'runuser -u cloudos -- env HOME=/home/cloudos USER=cloudos XDG_RUNTIME_DIR=/tmp/runtime-cloudos DBUS_SESSION_BUS_ADDRESS=unix:path=/tmp/runtime-cloudos/bus weston --backend=headless-backend.so --socket=wayland-1 --idle-time=0 --xwayland > /tmp/weston.log 2>&1 &',
    'runuser -u cloudos -- env HOME=/home/cloudos USER=cloudos XDG_RUNTIME_DIR=/tmp/runtime-cloudos pulseaudio --exit-idle-time=-1 --log-target=stderr > /tmp/pulseaudio.log 2>&1 || true &',
    'runuser -u cloudos -- env HOME=/home/cloudos USER=cloudos DISPLAY=:1 XDG_RUNTIME_DIR=/tmp/runtime-cloudos DBUS_SESSION_BUS_ADDRESS=unix:path=/tmp/runtime-cloudos/bus GDK_BACKEND=x11 SDL_VIDEODRIVER=x11 xpra start :1 --bind-tcp=0.0.0.0:14500 --html=on --daemon=no --exit-with-children=no --start-child=openbox --pulseaudio=yes --notifications=no --webcam=no --mdns=no --speaker=on --microphone=off --resize-display=yes --encoding=webp --min-quality=55 --start=tint2 > /tmp/xpra.log 2>&1 &',
    'sleep 0.35',
    'runuser -u cloudos -- env HOME=/home/cloudos USER=cloudos DISPLAY=:1 XDG_RUNTIME_DIR=/tmp/runtime-cloudos x11vnc -display :1 -forever -nopw -shared -ncache 10 -ncache_cr -rfbport 5900 > /tmp/x11vnc.log 2>&1 &',
    'websockify --web=/novnc 6080 localhost:5900 &',
    'tail -f /dev/null',
  ].join('\n');

  const dockerfile = [
    'FROM debian:bookworm-slim',
    `LABEL cloudos.workspace.version="${WORKSPACE_IMAGE_VERSION}"`,
    'ENV DEBIAN_FRONTEND=noninteractive',
    'RUN apt-get update && apt-get install -y --no-install-recommends \\',
    '    xvfb x11vnc websockify novnc xpra pulseaudio pavucontrol openbox lxterminal pcmanfm tint2 dbus dbus-x11 weston xwayland wl-clipboard \\',
    '    xdg-utils xdg-desktop-portal xdg-desktop-portal-gtk xdg-dbus-proxy flatpak desktop-file-utils inotify-tools fonts-dejavu fonts-noto \\',
    '    curl wget git nano vim ca-certificates gnupg procps htop \\',
    '    python3 python3-pip nodejs npm bash iproute2 iputils-ping dnsutils mesa-utils vulkan-tools libgl1-mesa-dri libvulkan1 mesa-vulkan-drivers gamemode \\',
    '    && rm -rf /var/lib/apt/lists/*',
    'RUN chmod u+s /usr/bin/bwrap || true',
    'RUN useradd -m -d /home/cloudos -s /bin/bash cloudos',
    'RUN ln -s /usr/share/novnc /novnc',
    'RUN cat > /start.sh <<\'EOS\'',
    startScript,
    'EOS',
    'RUN chmod +x /start.sh',
    `WORKDIR ${CLOUDOS_HOME}`,
    'EXPOSE 5900 6080 14500',
    'CMD ["/start.sh"]',
  ].join('\n');

  const tmpDir = `/tmp/cloudos-image-${Date.now()}`;
  await fs.mkdir(tmpDir, { recursive: true });
  await fs.writeFile(path.join(tmpDir, 'Dockerfile'), dockerfile);
  const build = spawn('docker', ['build', '-t', CONTAINER_IMAGE, tmpDir], { stdio: 'inherit' });
  await new Promise((resolve, reject) => build.on('close', (code) => code === 0 ? resolve() : reject(new Error('Image build failed'))));
  await fs.rm(tmpDir, { recursive: true, force: true });
};

const waitForWorkspaceReady = async (userId, timeoutMs = 30000) => {
  const deadline = Date.now() + timeoutMs;
  let lastError = '';
  while (Date.now() < deadline) {
    try {
      const output = await execInContainer(
        userId,
        'test -S /tmp/runtime-cloudos/bus && (pgrep -u cloudos -f "xpra|Xorg|Xvfb|x11vnc|Xwayland" >/dev/null) && echo ready'
      );
      if (output.includes('ready')) return true;
    } catch (err) {
      lastError = err.message;
    }
    await sleep(750);
  }

  let logs = '';
  try {
    logs = await execInContainer(userId, 'for f in /tmp/pulseaudio.log /tmp/xpra.log /tmp/weston.log /tmp/x11vnc.log; do echo "--- $f"; tail -40 "$f" 2>/dev/null || true; done');
  } catch {}
  throw new Error(`Workspace desktop did not become ready. ${lastError}\n${logs}`.trim());
};

const startContainerNow = async (userId, authToken = '') => {
  await initUserStorage(userId);
  await ensureImage();
  const name = containerName(userId);
  const hostHome = path.resolve(getUserHomeDir(userId));
  await fs.mkdir(hostHome, { recursive: true });
  const vncPort = getVncPort(userId);
  const xpraPort = getXpraPort(userId);

  try {
    const status = await docker('inspect', '--format', '{{.State.Status}}', name);
    if (status === 'running') {
      const info = { containerId: name, vncPort, xpraPort, vncUrl: `http://${HOST_ADDR}:${vncPort}/vnc.html?autoconnect=1&resize=remote`, xpraUrl: `http://${HOST_ADDR}:${xpraPort}/`, status: 'running', homeHostPath: hostHome, homeContainerPath: CLOUDOS_HOME };
      containerMap.set(userId, info);
      await waitForWorkspaceReady(userId).catch(err => console.warn('[CONTAINER] Existing workspace readiness warning:', err.message));
      return info;
    }
    await docker('rm', '-f', name);
  } catch {
    try { await docker('rm', '-f', name); } catch {}
  }

  const runArgs = [
    'run', '-d',
    '--name', name,
    '--hostname', `user-${userId.slice(-6)}`,
    '--memory', CONTAINER_RAM,
    '--cpus', CONTAINER_CPUS,
    '--memory-swap', CONTAINER_RAM,
    '--pids-limit', '384',
    '--tmpfs', '/tmp:rw,nosuid,nodev,size=1g',
    '--tmpfs', '/run:rw,nosuid,nodev,size=128m',
    '-v', `${hostHome}:${CLOUDOS_HOME}`,
    '-p', `${vncPort}:6080`,
    '-p', `${xpraPort}:14500`,
    '-e', `HOME=${CLOUDOS_HOME}`,
    '-e', `CLOUDOS_HOME=${CLOUDOS_HOME}`,
    '-e', `CLOUDOS_USER_ID=${userId}`,
    '-e', `CLOUDOS_TOKEN=${authToken}`,
    '-e', `SCREEN_RESOLUTION=${process.env.CONTAINER_SCREEN || '1366x768x24'}`,
    '-e', '__GL_THREADED_OPTIMIZATIONS=1',
    '-e', `MESA_GL_VERSION_OVERRIDE=${process.env.MESA_GL_VERSION_OVERRIDE || '4.6'}`,
    '-e', `DXVK_HUD=${process.env.DXVK_HUD || '0'}`,
    '--restart', 'unless-stopped',
  ];

  if (CONTAINER_PROFILE === 'gaming') {
    runArgs.push('--shm-size', CONTAINER_SHM);
    if (CONTAINER_FLATPAK_MODE === 'permissive') {
      runArgs.push('--privileged');
      runArgs.push('--security-opt', 'seccomp=unconfined');
      runArgs.push('--security-opt', 'apparmor=unconfined');
    } else {
      runArgs.push('--cap-drop', 'ALL');
      runArgs.push('--cap-add', 'CHOWN', '--cap-add', 'DAC_OVERRIDE', '--cap-add', 'FOWNER', '--cap-add', 'SETGID', '--cap-add', 'SETUID', '--cap-add', 'NET_RAW');
    }
    if (process.env.CONTAINER_ENABLE_DRI !== '0' && await pathExists('/dev/dri')) {
      runArgs.push('--device', '/dev/dri');
    }
  } else {
    runArgs.push('--cap-drop', 'ALL');
    runArgs.push('--cap-add', 'CHOWN', '--cap-add', 'DAC_OVERRIDE', '--cap-add', 'FOWNER', '--cap-add', 'SETGID', '--cap-add', 'SETUID', '--cap-add', 'NET_RAW');
    runArgs.push('--security-opt', 'no-new-privileges');
  }

  runArgs.push(CONTAINER_IMAGE);
  try {
    await docker(...runArgs);
  } catch (err) {
    if (String(err.message || '').includes('already in use')) {
      await docker('rm', '-f', name);
      await docker(...runArgs);
    } else {
      throw err;
    }
  }

  const info = { containerId: name, vncPort, xpraPort, vncUrl: `http://${HOST_ADDR}:${vncPort}/vnc.html?autoconnect=1&resize=remote`, xpraUrl: `http://${HOST_ADDR}:${xpraPort}/`, status: 'running', homeHostPath: hostHome, homeContainerPath: CLOUDOS_HOME };
  containerMap.set(userId, info);
  await waitForWorkspaceReady(userId);
  return info;
};

const startContainer = async (userId, authToken = '') => {
  if (startLocks.has(userId)) return startLocks.get(userId);
  const lock = startContainerNow(userId, authToken).finally(() => startLocks.delete(userId));
  startLocks.set(userId, lock);
  return lock;
};

const stopContainer = async (userId) => {
  try { await docker('stop', containerName(userId)); } catch {}
  containerMap.delete(userId);
};

const removeContainer = async (userId) => {
  try { await docker('rm', '-f', containerName(userId)); } catch {}
  containerMap.delete(userId);
};

const resetUserWorkspace = async (userId) => {
  await removeContainer(userId);
  await fs.rm(getUserHomeDir(userId), { recursive: true, force: true });
  await initUserStorage(userId);
  return getContainerInfo(userId);
};

const listWorkspaceContainers = async () => {
  let rows = [];
  try {
    const out = await docker('ps', '-a', '--filter', 'name=cloudos-user-', '--format', '{{.Names}}\t{{.Status}}\t{{.Image}}\t{{.Ports}}');
    rows = out.split('\n').filter(Boolean).map(line => {
      const [name, status, image, ports] = line.split('\t');
      const userId = String(name || '').replace(/^cloudos-user-/, '');
      return { name, userId, status, image, ports };
    });
  } catch {}
  return rows;
};

const getWorkspaceImageStatus = async () => {
  try {
    const version = await docker('image', 'inspect', '--format', '{{ index .Config.Labels "cloudos.workspace.version" }}', CONTAINER_IMAGE);
    return { image: CONTAINER_IMAGE, exists: true, version, expectedVersion: WORKSPACE_IMAGE_VERSION, stale: version !== WORKSPACE_IMAGE_VERSION };
  } catch {
    return { image: CONTAINER_IMAGE, exists: false, version: '', expectedVersion: WORKSPACE_IMAGE_VERSION, stale: true };
  }
};

const rebuildWorkspaceImage = async () => {
  try { await docker('rmi', '-f', CONTAINER_IMAGE); } catch {}
  process.env.CONTAINER_REBUILD_IMAGE = '1';
  await ensureImage();
  return getWorkspaceImageStatus();
};

const execInContainer = async (userId, cmd) => docker(
  'exec',
  '-w', CLOUDOS_HOME,
  '-e', `HOME=${CLOUDOS_HOME}`,
  '-e', 'DISPLAY=:1',
  '-e', 'XDG_RUNTIME_DIR=/tmp/runtime-cloudos',
  '-e', 'WAYLAND_DISPLAY=wayland-1',
  '-e', 'DBUS_SESSION_BUS_ADDRESS=unix:path=/tmp/runtime-cloudos/bus',
  '-e', 'GDK_BACKEND=x11',
  '-e', 'SDL_VIDEODRIVER=x11',
  containerName(userId),
  'bash',
  '-lc',
  cmd
);

const getSoberDiagnostics = async (userId) => {
  const info = await getContainerInfo(userId);
  const official = {
    flatpakId: 'org.vinegarhq.Sober',
    installCommand: 'flatpak install --user flathub org.vinegarhq.Sober',
    notes: 'Official Sober requirements include Linux kernel 5.11+, x86-64 CPU with SSE4.2, and Vulkan 1.0 or OpenGL ES 3.0 capability.',
  };
  if (info.status !== 'running') {
    return {
      ...info,
      official,
      ready: false,
      checks: [{ name: 'Workspace running', ok: false, output: 'Start Linux Workspace first.' }],
      recommendations: ['Start the Linux Workspace, then run Sober diagnostics again.'],
    };
  }

  const checks = [];
  const addCheck = async (name, cmd, pass = (output) => !!output.trim()) => {
    try {
      const output = await execInContainer(userId, cmd);
      checks.push({ name, ok: pass(output), output: output.split('\n').slice(0, 12).join('\n') });
    } catch (err) {
      checks.push({ name, ok: false, output: err.message });
    }
  };

  await addCheck('Kernel >= 5.11', 'python3 - <<\'PY\'\nimport platform\nv=platform.release().split("-")[0]\nparts=[int(x) for x in v.split(".")[:2]]\nprint(platform.release())\nraise SystemExit(0 if parts >= [5,11] else 1)\nPY');
  await addCheck('CPU SSE4.2', 'grep -m1 -o "sse4_2" /proc/cpuinfo || true', (output) => output.includes('sse4_2'));
  await addCheck('Flatpak available', 'command -v flatpak && flatpak --version');
  await addCheck('Flathub remote', runFlatpakSession('flatpak remotes --user --columns=name,url | grep -E "^flathub\\s" || true'), (output) => output.includes('flathub'));
  await addCheck('Sober installed', runFlatpakSession('flatpak info org.vinegarhq.Sober 2>/dev/null | head -20 || true'), (output) => output.includes('org.vinegarhq.Sober') || output.includes('Sober'));
  await addCheck('Display socket', 'test -S /tmp/.X11-unix/X1 && pgrep -u cloudos -f "xpra|Xvfb|Xwayland" >/dev/null && echo "$DISPLAY ready" || true', (output) => output.includes('ready'));
  await addCheck('DBus session', 'test -S /tmp/runtime-cloudos/bus && echo "session bus ready" || true', (output) => output.includes('ready'));
  await addCheck('XDG runtime', 'test -d "$XDG_RUNTIME_DIR" -a -w "$XDG_RUNTIME_DIR" && echo "$XDG_RUNTIME_DIR writable" || true', (output) => output.includes('writable'));
  await addCheck('Vulkan/OpenGL', 'vulkaninfo --summary 2>/dev/null | head -20 || glxinfo -B 2>/dev/null | grep -E "OpenGL renderer|OpenGL version" || true');
  await addCheck('Sober desktop entry', `find ${CLOUDOS_HOME}/.local/share/flatpak/exports/share/applications ${CLOUDOS_HOME}/.local/share/applications /var/lib/flatpak/exports/share/applications -name "*Sober*.desktop" -o -name "org.vinegarhq.Sober.desktop" 2>/dev/null | head`);
  await addCheck('Sober logs', `find ${CLOUDOS_HOME}/.var/app/org.vinegarhq.Sober/data/sober/sober_logs /tmp -type f -name "*.log" 2>/dev/null | head -10 || true`);
  await addCheck('Roblox URI handler', runAsCloudos('xdg-mime query default x-scheme-handler/roblox-player 2>/dev/null || true'), (output) => output.includes('Sober'));

  const required = ['Kernel >= 5.11', 'CPU SSE4.2', 'Flatpak available', 'Flathub remote', 'Sober installed', 'Display socket', 'DBus session', 'XDG runtime'];
  const ready = checks.filter((check) => required.includes(check.name)).every((check) => check.ok);
  const recommendations = [];
  if (!checks.find((check) => check.name === 'Flathub remote')?.ok) recommendations.push('Run repair to add the Flathub user remote.');
  if (!checks.find((check) => check.name === 'Sober installed')?.ok) recommendations.push('Run repair to install org.vinegarhq.Sober through Flatpak.');
  if (!checks.find((check) => check.name === 'Display socket')?.ok) recommendations.push('Restart Linux Workspace; the X11 display is not accepting clients.');
  if (!checks.find((check) => check.name === 'Vulkan/OpenGL')?.ok) recommendations.push('Install Gaming Performance Stack or enable host /dev/dri for better graphics support.');
  if (!checks.find((check) => check.name === 'Roblox URI handler')?.ok) recommendations.push('Run repair to register the roblox-player URI handler.');

  return { ...info, official, ready, checks, recommendations };
};

const repairSober = async (user) => {
  const userId = user._id.toString();
  await startContainer(userId);
  await waitForWorkspaceReady(userId);
  const activeInstall = await execInContainer(userId, `pgrep -a -u cloudos -f 'flatpak install.*org.vinegarhq.Sober' || true`);
  if (activeInstall.trim()) {
    const report = await getSoberDiagnostics(userId);
    return {
      ...report,
      installing: true,
      installProcess: activeInstall,
      recommendations: [
        'Sober is still installing through Flatpak. Wait for the install process to finish before launching.',
        ...report.recommendations,
      ],
    };
  }
  await installAptPackages(user, ['flatpak', 'xdg-desktop-portal', 'xdg-desktop-portal-gtk', 'mesa-utils', 'vulkan-tools', 'weston', 'xwayland']);
  await execInContainer(userId, `runuser -u cloudos -- bash -lc ': > /tmp/app-sober.log'`);
  await execInContainer(userId, runFlatpakSessionShell('flatpak repair --user >> /tmp/app-sober.log 2>&1 || true'));
  await execInContainer(userId, runFlatpakSessionShell('flatpak remote-add --user --if-not-exists flathub https://flathub.org/repo/flathub.flatpakrepo >> /tmp/app-sober.log 2>&1'));
  await execInContainer(userId, runFlatpakSessionShell('flatpak install --user --noninteractive -y flathub org.vinegarhq.Sober >> /tmp/app-sober.log 2>&1'));
  await execInContainer(userId, runAsCloudos('xdg-mime default org.vinegarhq.Sober.desktop x-scheme-handler/roblox-player || true'));
  await execInContainer(userId, `mkdir -p ${CLOUDOS_HOME}/.var/app/org.vinegarhq.Sober/config/sober && chown -R cloudos:cloudos ${CLOUDOS_HOME}/.var/app/org.vinegarhq.Sober`);
  return getSoberDiagnostics(userId);
};

const getGuiApps = async (userId) => {
  try {
    const output = await execInContainer(userId, `find /usr/share/applications ${CLOUDOS_HOME}/.local/share/applications ${CLOUDOS_HOME}/.local/share/flatpak/exports/share/applications /var/lib/flatpak/exports/share/applications -name "*.desktop" 2>/dev/null | head -220`);
    const files = output.split('\n').filter(Boolean);
    const apps = [];
    for (const file of files) {
      try {
        const content = await execInContainer(userId, `cat "${file.replace(/"/g, '\\"')}"`);
        const get = (key) => content.match(new RegExp(`^${key}=(.+)$`, 'm'))?.[1]?.trim() || '';
        const name = get('Name');
        const exec = get('Exec');
        const icon = get('Icon');
        const type = get('Type');
        const noDisplay = get('NoDisplay');
        const terminal = get('Terminal');
        if (name && exec && type === 'Application' && noDisplay !== 'true' && terminal !== 'true') {
          const cleanedExec = cleanDesktopExec(exec);
          const lowerExec = cleanedExec.toLowerCase();
          const serviceApp = /(^|\s)(x11vnc|xpra|tint2|openbox|weston)(\s|$)/.test(lowerExec);
          if (!serviceApp) apps.push({ name, exec: cleanedExec, icon, desktopFile: file });
        }
      } catch {}
    }
    return apps.sort((a,b) => a.name.localeCompare(b.name));
  } catch { return []; }
};

const getLaunchedApps = (userId) => launchedApps.get(userId) || [];

const trackLaunchedApp = (userId, app) => {
  const list = launchedApps.get(userId) || [];
  const next = [{ id: `${Date.now()}`, startedAt: new Date().toISOString(), status: 'running', ...app }, ...list].slice(0, 80);
  launchedApps.set(userId, next);
  return next[0];
};

const stopLaunchedApp = async (userId, id) => {
  const list = launchedApps.get(userId) || [];
  const app = list.find((item) => item.id === id);
  if (!app) throw new Error('Tracked app not found');
  if (app.pid) await execInContainer(userId, `kill ${Number(app.pid)} 2>/dev/null || true`);
  app.status = 'stopped';
  app.stoppedAt = new Date().toISOString();
  launchedApps.set(userId, list);
  return app;
};

const getContainerInfo = async (userId) => {
  const info = containerMap.get(userId) || { containerId: containerName(userId), vncPort: getVncPort(userId), xpraPort: getXpraPort(userId), vncUrl: `http://${HOST_ADDR}:${getVncPort(userId)}/vnc.html?autoconnect=1&resize=remote`, xpraUrl: `http://${HOST_ADDR}:${getXpraPort(userId)}/`, homeContainerPath: CLOUDOS_HOME };
  try {
    const status = await docker('inspect', '--format', '{{.State.Status}}', info.containerId);
    const stats = await docker('stats', '--no-stream', '--format', '{{.CPUPerc}}\t{{.MemUsage}}\t{{.NetIO}}\t{{.BlockIO}}\t{{.PIDs}}', info.containerId);
    const [cpu, mem, net, block, pids] = stats.split('\t');
    return { ...info, status, cpu, mem, net, block, pids };
  } catch { return { ...info, status: 'stopped' }; }
};

const getContainerMetrics = async (userId) => {
  const info = await getContainerInfo(userId);
  if (info.status !== 'running') return info;
  let processes = [];
  try {
    const ps = await execInContainer(userId, `ps -eo pid,comm,%cpu,%mem --sort=-%cpu | head -8`);
    processes = ps.split('\n').slice(1).map(line => line.trim().split(/\s+/, 4)).filter(p => p.length === 4).map(([pid, command, cpu, mem]) => ({ pid, command, cpu, mem }));
  } catch {}
  return { ...info, processes };
};

const searchPackages = async (user, query = '') => {
  const userId = user._id.toString();
  const q = String(query || '').trim();
  if (!q || q.length < 2) return { apt: [], flatpak: [], catalog: APP_CATALOG.slice(0, 12) };
  await startContainer(userId);
  const catalog = APP_CATALOG.filter(item => `${item.name} ${item.description} ${item.category} ${item.id}`.toLowerCase().includes(q.toLowerCase())).slice(0, 12);
  let apt = [];
  let flatpak = [];
  try {
    const out = await execInContainer(userId, `apt-cache search --names-only ${shellQuote(q)} | head -30`);
    apt = out.split('\n').filter(Boolean).map(line => {
      const [name, ...desc] = line.split(' - ');
      return { name: name.trim(), description: desc.join(' - ').trim(), source: 'apt' };
    });
  } catch {}
  try {
    const out = await execInContainer(userId, `${runFlatpakSession('flatpak remote-add --user --if-not-exists flathub https://flathub.org/repo/flathub.flatpakrepo')} >/dev/null 2>&1 || true; ${runFlatpakSession('flatpak remote-ls --user --app --columns=application,name flathub')} 2>/dev/null | grep -i ${shellQuote(q)} | head -30`);
    flatpak = out.split('\n').filter(Boolean).map(line => {
      const parts = line.trim().split(/\s{2,}|\t/).filter(Boolean);
      return { id: parts[0], name: parts[1] || parts[0], source: 'flatpak' };
    });
  } catch {}
  return { apt, flatpak, catalog };
};

const installFlatpakApp = async (user, appId) => {
  const userId = user._id.toString();
  const id = String(appId || '').trim();
  if (!/^[a-z0-9._-]+$/i.test(id)) throw new Error('Invalid Flatpak app id');
  await startContainer(userId);
  await installAptPackages(user, ['flatpak', 'xdg-desktop-portal', 'xdg-desktop-portal-gtk']);
  await execInContainer(userId, runFlatpakSession('flatpak remote-add --user --if-not-exists flathub https://flathub.org/repo/flathub.flatpakrepo'));
  await execInContainer(userId, runFlatpakSession(`flatpak install --user --noninteractive -y flathub ${id}`));
  return { success: true, installed: [id], guiApps: await getGuiApps(userId) };
};

const getGamingDiagnostics = async (userId) => {
  const info = await getContainerInfo(userId);
  const hostDri = await pathExists('/dev/dri');
  if (info.status !== 'running') {
    return {
      ...info,
      profile: CONTAINER_PROFILE,
      hostDri,
      shm: CONTAINER_SHM,
      checks: [],
      recommendations: ['Start the Linux container to run Vulkan, GameMode, and Wayland checks.'],
    };
  }
  const checks = [];
  const addCheck = async (name, cmd) => {
    try {
      const output = await execInContainer(userId, cmd);
      checks.push({ name, ok: true, output: output.split('\n').slice(0, 8).join('\n') });
    } catch (err) {
      checks.push({ name, ok: false, output: err.message });
    }
  };
  await addCheck('GPU devices', 'ls -la /dev/dri 2>/dev/null || true');
  await addCheck('OpenGL renderer', 'glxinfo -B 2>/dev/null | grep -E "OpenGL vendor|OpenGL renderer|OpenGL version" || true');
  await addCheck('Vulkan devices', 'vulkaninfo --summary 2>/dev/null | head -40 || true');
  await addCheck('GameMode', 'command -v gamemoderun >/dev/null && echo "gamemoderun available" || echo "gamemoderun missing"');
  await addCheck('Wayland socket', 'test -S "$XDG_RUNTIME_DIR/$WAYLAND_DISPLAY" && echo "$WAYLAND_DISPLAY ready" || echo "Wayland socket missing"');
  return {
    ...info,
    profile: CONTAINER_PROFILE,
    hostDri,
    shm: CONTAINER_SHM,
    env: {
      mesa: process.env.MESA_GL_VERSION_OVERRIDE || '4.6',
      dxvkHud: process.env.DXVK_HUD || '0',
      driEnabled: process.env.CONTAINER_ENABLE_DRI !== '0',
    },
    checks,
    recommendations: [
      hostDri ? 'Host GPU device detected. Keep CONTAINER_ENABLE_DRI=1 for hardware paths.' : 'No /dev/dri detected on host. Expect software rendering.',
      'Use Xpra Audio mode for games with sound.',
      'Install Gaming Performance Stack, Heroic, Prism, or Sober from Package Center.',
    ],
  };
};

const ensureUserContainer = async (user) => startContainer(user._id.toString());

const getWorkspaceStatus = async (user) => {
  const userId = user._id.toString();
  await initUserStorage(userId);
  const info = await getContainerInfo(userId);
  return { ...info, userId, username: user.username, homeContainerPath: CLOUDOS_HOME, homeHostPath: path.resolve(getUserHomeDir(userId)) };
};

const installAptPackages = async (user, packages = []) => {
  const userId = user._id.toString();
  if (!Array.isArray(packages) || packages.length === 0) throw new Error('No packages provided');
  await startContainer(userId);
  const sanitized = [...new Set(packages.map(p => String(p).trim()).filter(Boolean).filter(p => /^[a-z0-9.+-]+$/i.test(p)))];
  if (!sanitized.length) throw new Error('No valid package names');
  await execInContainer(userId, `apt-get update && apt-get install -y --no-install-recommends ${sanitized.join(' ')}`);
  return { success: true, installed: sanitized, guiApps: await getGuiApps(userId) };
};

const installCatalogItem = async (user, item) => {
  const result = await installAptPackages(user, item.packages || []);
  const userId = user._id.toString();

  if (Array.isArray(item.commands) && item.commands.length) {
    for (const cmd of item.commands) {
      await execInContainer(userId, cmd);
    }
  }

  const optionalInstalled = [];
  if (Array.isArray(item.optionalPackages) && item.optionalPackages.length) {
    await execInContainer(userId, 'apt-get update || true');
    for (const pkg of item.optionalPackages) {
      if (!/^[a-z0-9.+:-]+$/i.test(pkg)) continue;
      try {
        await execInContainer(userId, `apt-get install -y --no-install-recommends ${pkg}`);
        optionalInstalled.push(pkg);
      } catch {}
    }
  }

  const flatpakInstalled = [];
  if (Array.isArray(item.flatpakApps) && item.flatpakApps.length) {
    await execInContainer(userId, runFlatpakSession('flatpak remote-add --user --if-not-exists flathub https://flathub.org/repo/flathub.flatpakrepo'));
    for (const appId of item.flatpakApps) {
      if (!/^[a-z0-9._-]+$/i.test(appId)) continue;
      await execInContainer(userId, runFlatpakSession(`flatpak install --user --noninteractive -y flathub ${appId}`));
      flatpakInstalled.push(appId);
    }
  }

  return {
    ...result,
    optionalInstalled,
    flatpakInstalled,
    guiApps: await getGuiApps(userId),
  };
};

module.exports = { startContainer, stopContainer, removeContainer, resetUserWorkspace, listWorkspaceContainers, getWorkspaceImageStatus, rebuildWorkspaceImage, execInContainer, getGuiApps, getContainerInfo, ensureImage, ensureUserContainer, getWorkspaceStatus, installAptPackages, installCatalogItem, installFlatpakApp, searchPackages, getAppCatalog, getContainerMetrics, getGamingDiagnostics, getSoberDiagnostics, repairSober, getLaunchedApps, trackLaunchedApp, stopLaunchedApp };

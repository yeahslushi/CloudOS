# CloudOS / OxideOS

A self-hosted web operating system: React desktop UI, Express/Mongo backend, persistent user files, server-rendered Chromium, app catalog, Chirp messaging, and per-user Linux GUI workspaces.

## Quick Start

```bash
cp .env.example .env
npm install
cd frontend && npm install && cd ..
npm run build
docker compose up mongo -d
node backend/scripts/seed.js
npm run dev
```

Backend default: `http://localhost:35509`. In frontend-only development, run `cd frontend && npm run dev`.

## Production

```bash
cp .env.example .env
# set JWT_SECRET, SESSION_SECRET, MONGODB_URI, admin credentials, and storage paths
npm run build
npm start
```

Docker Compose is the recommended production shape because Linux GUI apps need Docker, Xvfb/noVNC, DBus/session runtime setup, and persistent volumes.

## Required Linux Packages

Core server: Node.js 20+, MongoDB, Chromium, Docker Engine.

Linux GUI workspace image: `xvfb`, `openbox`, `x11vnc`, `novnc`, `websockify`, `dbus-x11`, `flatpak`, `xdg-utils`, Mesa libraries, PulseAudio/PipeWire packages if audio is enabled.

## Architecture

- Frontend: React 18 + Vite, lazy-loaded apps, window manager, taskbar, launcher, notifications, boot screen.
- Backend: Node.js + Express + Socket.IO, JWT auth, Mongoose, per-user storage, install manager, proxy manager, Chirp realtime namespace.
- Browser: plain Puppeteer/Chromium with persistent per-user profile and downloads. No bot-evasion or CAPTCHA bypass features.
- Files: sandboxed per-user home under `USER_DATA_DIR`, with Desktop/Documents/Downloads/Pictures/Music/Videos/Applications/Trash-style folders.
- Linux apps: per-user Docker workspace using X11/noVNC today; Wayland is documented as future work.

More detail lives in `docs/ARCHITECTURE.md`.

CloudOS package manifests use `.cld`; see `docs/CLOUD_PACKAGES.md`.

Recent OS surfaces include Control Center, Process Manager, Download Manager, Profile, Trash, first-run setup, real Desktop file icons from `/Desktop`, session restore, global search, default app settings, app permissions, storage usage/quota checks, Sober diagnostics/launch logs, and Admin Operations Center.

The latest OS nervous-system layer adds persistent notifications, activity timeline, launch service, file indexer, Security Center, Disk Utility, Clipboard Manager, Workspace Doctor, Preview app, and richer Sober repair/log/OpenGL fallback tooling.

## Environment

Copy `.env.example` and change secrets before exposing the app. Important variables:

- `MONGODB_URI` or `MONGO_URI`
- `JWT_SECRET`, `SESSION_SECRET`
- `USER_DATA_DIR`
- `PUPPETEER_EXECUTABLE_PATH`
- `BROWSER_MAX_TABS`
- `WEB_PROXY_TIMEOUT_MS`, `WEB_PROXY_RATE_LIMIT_PER_MIN`
- `INSTALL_TIMEOUT_MS`, `INSTALL_RATE_LIMIT_PER_MIN`
- `CHIRP_MESSAGE_RATE_LIMIT`
- `CONTAINER_RAM`, `CONTAINER_CPUS`, `CONTAINER_SCREEN`

## App Installs

The App Store loads a canonical backend catalog and queues installs through `/api/install`. Built-ins link to the user account immediately. Linux/Flatpak apps go through validated providers and write per-user install logs in `.cloudos/installs`.

Troubleshooting:

- 504 during install: raise `INSTALL_TIMEOUT_MS`, check container networking, and inspect install logs in the App Store.
- Flatpak failure: confirm Flatpak is installed in the workspace image and Flathub is configured.
- Permission denied: verify `USER_DATA_DIR` is writable by the server and user home folders exist.
- App installed but invisible: open Linux Workspace, check GUI diagnostics, and verify the app has a `.desktop` entry or launch command.

## Proxy And Browser

The Browser app uses a persistent server-side Chromium profile for cookies/session storage, history, bookmarks, and downloads. The `/api/proxy/page` route is a standards-oriented fallback for proxy-accessible web apps and games, with rate limits, timeouts, safe URL parsing, graceful error pages, and request logging.

Troubleshooting:

- Proxy 504: upstream did not answer before `WEB_PROXY_TIMEOUT_MS`.
- Broken page assets: prefer the server-rendered Browser app; HTML rewriting proxies cannot support every modern CSP/service-worker/WebSocket pattern.
- Login loops: confirm cookies work in the Chromium profile and `USER_DATA_DIR` persists.

## GUI Apps

Linux apps should be launched inside the user workspace with `DISPLAY`, `XDG_RUNTIME_DIR`, and DBus session variables set. If a GUI app starts, it must be visible in the noVNC/X11 window. If it cannot launch, backend routes return structured JSON errors rather than silent failures.

See `docs/GUI_APPS.md` and `docs/INSTALLERS.md`.

## Chirp

Chirp is a built-in installable messaging app using the CloudOS account session. It supports contacts, direct messages, group chats, message history, presence, typing indicators, read markers, blocks, reports, rate limiting, and Socket.IO realtime updates.

See `docs/CHIRP.md`.

## Tests

```bash
npm test
cd frontend && npm run build
```

Manual QA checklist: `docs/QA.md`.

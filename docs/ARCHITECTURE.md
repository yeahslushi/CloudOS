# Architecture

CloudOS/OxideOS is a React/Vite desktop backed by Express, Socket.IO, MongoDB, and per-user filesystem storage.

## Frontend

- `frontend/src/App.jsx` restores JWT sessions and shows the boot/login/desktop flow.
- `components/Desktop.jsx`, `WindowManager.jsx`, `WindowFrame.jsx`, `Taskbar.jsx`, and `StartMenu.jsx` form the desktop shell.
- `components/desktop`, `components/windowing`, `components/apps`, `components/store`, `components/browser`, `components/chirp`, and `components/files` are the intended split points for shared UI primitives.
- `frontend/src/apps/*` contains lazy-loaded runnable apps.
- `frontend/src/lib/state/appRegistry.js` is the frontend registry for built-in launcher entries.

## Backend

- `backend/server.js` mounts HTTP APIs and Socket.IO namespaces.
- Auth is JWT-based through `backend/middleware/auth.js`.
- MongoDB stores accounts, app definitions, Chirp conversations/messages/contacts/reports.
- Per-user durable files live under `USER_DATA_DIR/<userId>/home`.
- Browser profile data lives under `.cloudos/chromium-profile`; browser metadata lives under `.cloudos/browser`.
- Install logs live under `.cloudos/installs`.

## Services

- `storage.js`: safe path handling and default user folders.
- `browser.js`: persistent Chromium sessions and browser frame/input streaming.
- `proxyTools.js` and `routes/proxy.js`: URL parsing and proxy fetch/page handling.
- `appCatalog.js`: canonical system/Linux app catalog.
- `installManager.js`: validated install queue, status, timeout, retry-ready logs.
- `cloudPackage.js`: converts imported `.exe`, `.deb`, `.AppImage`, `.flatpakref`, `.desktop`, `.sh`, and `.oxe` files into safe `.cld` CloudOS package manifests.
- `osEvents.js`: persistent notifications, activity timeline, and clipboard history with Socket.IO fanout.
- `fileIndexer.js`: per-user file metadata/text-snippet index for global search.
- `launchService.js`: central target-to-app resolver for files, URLs, packages, contacts, and Linux apps.
- `chirpRealtime.js`: Chirp presence, typing, and message fanout.
- `container.js`: Docker/Linux workspace lifecycle, package installs, and GUI app launches.

## Runtime Assumptions

Node 20+, MongoDB, Chromium, Docker Engine, and Linux userspace packages for X11/noVNC GUI streaming. The current app is JavaScript, not TypeScript.

# CloudOS — Change Log

## v1.1.0 — Current

### 🔧 Bug Fixes
- **File Downloads** — Fixed. Download button now appears in:
  - File Manager toolbar (when a file is selected)
  - Right-click context menu on any file
  - Each row in list view (⬇️ button on hover)
  - Each tile in grid view (⬇️ button on hover)
  - Preview panel "Download" button
  - Authentication uses `?token=JWT` query param so browser `<a href>` links work natively
- **MONGO_URI / MONGODB_URI** — Both env var names now work (fixes your `.env` which used `MONGO_URI`)
- **Window minimize** — `bringToFront` now correctly un-minimizes windows
- **Browser input lag** — Switched from `page.mouse.*` to CDP `Input.dispatchMouseEvent` / `Input.dispatchKeyEvent` — eliminates the 5-second delay, input registers in ~50ms
- **Binary frames** — Browser screenshots now sent as binary WebSocket frames instead of base64 strings (~25% less bandwidth, faster rendering)
- **Stray `{backend` directory** — Cleaned up from initial scaffolding

### ✨ New Features

#### 🐳 Per-User Docker Containers
- Every registered user gets their own isolated Debian container
- Full `apt-get` access — install any package
- 2GB RAM / 1.5 CPU limit per container (configurable via `CONTAINER_RAM`, `CONTAINER_CPUS`)
- Persistent home volume per user (`cloudos-home-{userId}`)
- GUI app detection — reads `.desktop` files and lists them in the Container app
- GUI apps launch into an Xvfb virtual display streamed via noVNC → browser iframe
- Desktop notifications when a new GUI app is installed via APT
- Container app accessible from taskbar pin, desktop icon, or Start Menu

#### 🌐 Browser Performance (major overhaul)
- CDP input domain for mouse/keyboard — no more 5-second delays
- Frame-diff hashing — only sends frames when page actually changed
- Idle FPS throttle — drops to 5fps when no input, returns to 24fps on interaction
- Mouse-move coalescing — rapid mousemove events batched at 16ms (60Hz)
- Quality slider in browser toolbar — drag to trade quality for speed
- Binary WebSocket frames — skips base64 encoding overhead
- Separate `browser:mouse-down` / `browser:mouse-up` events for drag support
- Double-click support (`browser:dblclick`)
- Right-click properly forwarded

#### 📁 File Manager (major rewrite)
- **Download** — works for all files, single click
- **Preview panel** — inline preview for images, video, PDF, text files
- Multi-select with Shift+click and Ctrl+click
- Drag-and-drop upload — drop files anywhere on the file manager
- Column sorting (name, size, modified) with direction toggle
- Copy files (`POST /api/files/copy`)
- File stat endpoint (`GET /api/files/stat`)
- Upload button in toolbar
- Delete selected (multi-file)
- Row hover shows ⬇️ download icon

#### 🖥️ OS Polish
- Window open animation (`scale + fadeIn`)
- Window inactive dimming (titlebar + controls)
- Active window blue border highlight
- Taskbar dot indicators under pinned apps that have windows open
- Clock popup (click clock → large time + full date)
- User menu shows email + role pill
- Notifications system — toast slides in from top-right
- Container installed-app notification from Docker webhook
- Grid overlay on desktop wallpaper for depth
- 7 wallpapers (added Midnight, Rose)
- Start Menu shows app descriptions + category badges
- Keyboard navigation in Start Menu (Enter launches top result, Esc closes)
- Right-click context menu dismisses on outside click

### 📦 Dependencies Added
- `dockerode` (optional, Docker socket management)
- Docker CLI installed in Dockerfile
- `docker-compose.yml` now mounts `/var/run/docker.sock` and exposes VNC port range `6900-6999`

---

## v1.0.0 — Initial Release
- Desktop environment with draggable/resizable windows
- Terminal (node-pty + xterm.js)
- Server-side browser (Puppeteer stealth)
- File Manager, Text Editor, Calculator, Settings, App Store, Admin Panel
- JWT auth, MongoDB, per-user storage sandboxing
- Docker Compose deployment

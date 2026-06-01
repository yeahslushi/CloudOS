# GUI Apps

The current GUI stack is X11/noVNC through the per-user Linux workspace.

## Required Runtime

Each GUI launch should have:

- `HOME=/home/cloudos`
- `DISPLAY=:1`
- `XDG_RUNTIME_DIR=/tmp/runtime-cloudos`
- `DBUS_SESSION_BUS_ADDRESS=unix:path=/tmp/runtime-cloudos/bus`
- X11-compatible toolkit backend variables where needed.

## Lifecycle

The backend starts/stops per-user workspace containers, lists discovered GUI apps, launches commands detached into the workspace, and exposes logs for failures.

## Wayland

Wayland is not fully implemented yet. The intended path is a compositor-compatible bridge such as cage/weston plus VNC/RDP/WebRTC streaming, with the same per-user session isolation model.

## Failure Modes

- Display failure: verify Xvfb/openbox/x11vnc/noVNC processes are running.
- DBus failure: verify the runtime dir and session bus.
- App starts but is hidden: check the noVNC desktop and app log in `/tmp/app-*.log`.
- Audio/clipboard: available only when the workspace image and streaming path are configured for it.

## Sober

CloudOS checks the official Flatpak ID `org.vinegarhq.Sober`, Linux kernel 5.11+, SSE4.2 CPU support, Flatpak/Flathub, X11 display, DBus, XDG runtime, Vulkan/OpenGL output, desktop entries, Roblox URI handler, and Sober logs. Package Center includes repair/install, launch, OpenGL fallback config, and log tailing.

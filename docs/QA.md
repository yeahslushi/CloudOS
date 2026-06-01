# Manual QA Checklist

## Login

- Register first admin account.
- Log out and log back in.
- Refresh the browser and confirm session restore.

## Desktop Boot

- Confirm boot screen appears during session restore.
- Open Start menu and command palette.
- Change wallpaper in Settings and refresh.

## Windows

- Open, focus, drag, resize, minimize, maximize, and close Browser, Files, Settings, App Store, and Chirp.
- Switch workspaces and confirm windows remain isolated by workspace.

## Browser Tabs And Proxy

- Open Browser and navigate to a normal website.
- Confirm back, forward, refresh, history, bookmarks, and downloads.
- Test `/api/proxy/page` through a proxy-backed app/game entry.
- Confirm invalid URL and upstream timeout show helpful errors.

## App Store

- Load catalog categories: Games, Internet, Productivity, Development, System, Messaging.
- Install/open Chirp.
- Queue a Linux/Flatpak install and inspect logs.
- Retry a failed install.

## Sober / Flatpak

- Confirm Flatpak is installed in the workspace image.
- Confirm Flathub remote exists.
- Queue Sober install.
- Confirm errors mention Flatpak, DBus, display, permissions, or timeout clearly.

## Linux GUI App

- Start Linux Workspace.
- Launch an installed GUI app.
- Confirm it appears in the noVNC/X11 desktop.
- Stop/restart workspace and confirm lifecycle status updates.

## Files

- Create folders in Documents and Downloads.
- Upload a file.
- Rename, copy, move, delete, preview, and download a file.
- Try a traversal path and confirm it is rejected server-side.

## Chirp

- Create two users.
- Add contact by username.
- Accept contact request.
- Start DM.
- Create group chat.
- Send messages from both accounts.
- Confirm typing indicator, presence, read marker behavior, block, and report.

## Games

- Open Games from launcher.
- Launch configured browser/proxy game entries.
- Confirm no illegal/pirated source is hardcoded.

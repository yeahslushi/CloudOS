# Installers

The install manager is exposed at `/api/install`.

## Flow

1. App Store requests `/api/apps/catalog`.
2. User clicks Get/Retry.
3. Frontend posts `{ appId }` to `/api/install`.
4. Backend validates the app and provider.
5. A per-user job record is written to `.cloudos/installs/<app>.json`.
6. Built-ins are linked to the account immediately. Linux and Flatpak installs run through validated container providers.

## Providers

- `builtin`: safe built-in CloudOS apps.
- `container-catalog`: curated Linux catalog entries from the container service.
- `flatpak`: validated Flatpak ID only, currently used for Sober when available.

Random shell commands are intentionally not accepted.

## Troubleshooting

- Timeout: increase `INSTALL_TIMEOUT_MS`, verify network/DNS in the workspace container, and check App Store logs.
- Flatpak remote missing: install image must configure Flathub before Flatpak installs.
- DBus/XDG failure: confirm `XDG_RUNTIME_DIR` exists, is writable by the non-root app user, and `DBUS_SESSION_BUS_ADDRESS` points at the session bus.
- Permission denied: confirm user home ownership and `USER_DATA_DIR` permissions.
- App invisible after install: check the Linux Workspace display and `.desktop` discovery.

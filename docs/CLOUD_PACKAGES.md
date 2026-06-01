# CloudOS Packages

CloudOS package files use the `.cld` extension. A `.cld` file is a JSON manifest, not arbitrary executable code.

## Why

Users naturally upload `.exe`, `.deb`, `.AppImage`, `.flatpakref`, shell scripts, and desktop launchers. Running those directly would be unsafe and unreliable. CloudOS imports them into a package descriptor first so the OS can show metadata, required permissions, display expectations, and install strategy.

## Current Converter

`POST /api/packages/convert` converts a user file into `/Applications/<name>.cld`.

Supported source extensions:

- `.deb`
- `.exe`
- `.AppImage`
- `.flatpakref`
- `.desktop`
- `.sh`
- `.oxe`

## Safety

- The converter hashes the source file.
- The original file remains in the user filesystem.
- `.deb` packages are marked `deb-review`.
- `.exe` files are marked `windows-compat` and require a configured compatibility provider such as Wine.
- No arbitrary installer command is executed by conversion.

## Future Work

- Admin review/signing for `.cld` packages.
- Wine provider for Windows apps.
- Debian package metadata extraction.
- AppImage sandbox/run provider.
- Install/uninstall lifecycle with App Store integration.

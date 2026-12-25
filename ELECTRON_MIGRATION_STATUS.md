# Electron migration status

This branch is an incremental migration, not a claim that the complete native Hydra application has already been ported.

## Current implementation

- Adds a secure Electron main process and sandboxed preload.
- Runs the existing Vite UI and opens it in an Electron desktop window with pnpm dev.
- Keeps the current Rust workspace and GPUI desktop app intact as a fallback and as the source of native functionality.
- Moves the existing web package's package-manager configuration to pnpm and moves Yarn resolutions to pnpm overrides.

## Important feature-parity gap

The current web/ directory is Hydra's browser edition. Its own documentation explicitly says it does not implement local game launching and playtime tracking, the native downloader (including torrents, hosters, debrid, pause/resume and extraction), local Steam/Epic integration, local achievement detection and overlays, cloud-save file operations, emulator management, local screenshots/hotkeys, auto-update, system tray, startup integration, native window controls, or Big Picture mode.

The native desktop app currently lives in crates/hydra-gpui. The existing core crates contain important Rust logic, but they are called directly by the GPUI application; there is not yet a general Electron-to-Rust command interface. The Electron host in this first step therefore does not pretend those desktop-only functions work.

## Run the Electron development shell

Use Node.js 24 (22.22 or newer) and pnpm 9 or newer:

    pnpm install
    pnpm dev

The first pnpm install creates the workspace pnpm-lock.yaml. Commit that generated lockfile after confirming installation.

For the browser UI without Electron:

    pnpm dev:web

For web type-checking and JavaScript syntax checks:

    pnpm check

## Security notes

- Renderer Node integration is disabled.
- Context isolation and Chromium sandboxing are enabled.
- The preload exposes only version lookup and validated HTTPS external-link opening.
- Local filesystem, arbitrary process execution, and raw IPC are not exposed to page scripts.

## Next required migration work

To reach desktop parity, native services need a stable command/event boundary (for example a Rust JSON-RPC sidecar or a dedicated Rust bridge process), then each desktop-only capability must be ported and tested against the existing Rust crates. GPUI should only be removed after the Electron implementation covers those capabilities.

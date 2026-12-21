# Warewulf 4 — Takeover Tutorial (glimmer)

Concepts first, then hands-on labs: **Lab A** on a MacBook (Apple Silicon, Lima/UTM),
**Lab B** on two spare x86_64 PCs, then Warewulf 4 operations, Slurm wiring, and a
takeover checklist. Includes the Rocky 8 / custom diskful-script divergence at ASU.

## Run locally

```bash
npm install
npm run dev
```

## Publish to GitHub Pages

1. Push this repo to GitHub.
2. Repo **Settings → Pages → Build and deployment → Source: GitHub Actions**.
3. Push to `main` (or run the *Deploy to GitHub Pages* workflow manually).
   The workflow builds with `GITHUB_PAGES=1` so asset paths are relative.

## Lima shared directory

Create `~/warewulf-lab` on the Mac and mount it at `/mnt/lab` in the Lima
server VM (see lesson *Lab A — Pick your hypervisor*). Keep Containerfiles,
lab notes and `/etc/warewulf` backups there so they survive VM resets.

Progress is stored in the browser (`localStorage`); nothing leaves the device.

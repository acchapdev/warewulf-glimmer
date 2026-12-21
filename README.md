# Warewulf 4 — Takeover Tutorial (glimmer)

Concepts first, then hands-on labs: **Lab A** on a MacBook (Apple Silicon, Lima/UTM),
**Lab B** on two spare x86_64 PCs, then Warewulf 4 operations, Slurm wiring, and a
takeover checklist. Includes the Rocky 8 / custom diskful-script divergence at ASU.

## Run locally

Requires **Node.js 24 LTS** (see `.nvmrc` / `.node-version` and the `engines`
field in `package.json`). Node 20 is deprecated and no longer supported on
GitHub Actions — do not use it.

```bash
nvm use        # or: fnm use / volta pin — picks Node 24 from .nvmrc
npm install
npm run dev
```

## Publish to GitHub Pages

One-time setup:

1. Push this repo to GitHub.
2. Repo **Settings → Pages → Build and deployment → Source: GitHub Actions**.

Then every push to `main` runs `.github/workflows/deploy.yml`: a `build` job
runs `npm ci` and `GITHUB_PAGES=1 npm run build` (relative asset paths, so it
works at `https://<user>.github.io/<repo>/`), uploads `dist/` as a Pages
artifact, and a `deploy` job publishes it. You can also trigger it manually
from the repo's **Actions** tab (*Deploy to GitHub Pages → Run workflow*).

## Lima shared directory

Create `~/warewulf-lab` on the Mac and mount it at `/mnt/lab` in the Lima
server VM (see lesson *Lab A — Pick your hypervisor*). Keep Containerfiles,
lab notes and `/etc/warewulf` backups there so they survive VM resets.

Progress is stored in the browser (`localStorage`); nothing leaves the device.

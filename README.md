# November 2026 Yamaha Motorcycle 120-180cc Driving Guide (PWA)

Offline-ready Progressive Web App. Live address once published:
https://esp046-cyber.github.io/yamahamotorcycledrivingguide/

## Publish in 5 steps

1. Create a new **empty** GitHub repository named `yamahamotorcycledrivingguide` under the `esp046-cyber` account.
2. Unzip `november-2026-yamaha-120-180cc-driving-guide-pwa.zip`. The files must sit at the **root** of the repo (`index.html`, `sw.js`, `manifest.webmanifest` at top level).
3. Upload everything, including the hidden `.well-known/` folder (drag the folder contents into GitHub's "uploading an existing file" page, or use `git add . && git commit && git push`).
4. In the repo go to **Settings → Pages**, set **Source** to "Deploy from a branch", choose branch `main` and folder `/ (root)`, then **Save**.
5. Wait about a minute, open the live address above, and use the browser's **Install** option. The app now works offline.

## Notes

- All paths are relative, so the app also works from any sub-path or `localhost`.
- To release an update, edit files and bump `VERSION` in `sw.js`. Users see a "New guide version available" toast.
- `.well-known/assetlinks.json` is a **starter template** for Play Store (TWA) packaging. Replace the package name and SHA-256 fingerprint with your signing key's values. If you don't use a TWA, it can stay as is. (Note: GitHub Pages project sites serve `/.well-known/` under the repo path, so Play Store verification normally needs a domain-root deployment.)
- `robots.txt` allows indexing of the whole site.
- Independent guide, not affiliated with Yamaha Motor Co., Ltd. The owner's manual always takes priority.

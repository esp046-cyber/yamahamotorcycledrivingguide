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

## v1.1.0 rider features

- **Emergency Help:** GPS SOS text/share (location only on tap, nothing sent automatically), ICE profile and full-screen first-responder card, read-steps-aloud, camera-LED flashlight (Android Chrome only) plus screen light and amber strobe, roadside incident log with on-device photos (IndexedDB), parked-bike pin, keep-screen-awake.
- **Rider comfort:** glove mode, sunlight high-contrast theme, low battery mode (auto-suggest where the Battery Status API exists; not Safari/Firefox), haptics (not iPhone), English/Filipino toggle, My Bike profile, global search (Ctrl/Cmd+K), bottom-sheet dialogs.
- **Yamaha tech:** YECVT downshift trainer (technique guide; per-level behaviour is unpublished), Y-Connect guide, dashboard indicator decoder, Stop & Start note, Smart Key Emergency Mode with an encrypted "where is my ID card" note (never enter the code itself).
- **Tools:** tire/load/rain calculator, maintenance and break-in tracker with JSON backup/restore, flood depth gauge.
- **Shortcuts:** Checklist, Models, Emergency Help, Rain & Hazard Guide.

Privacy: everything is stored in this browser only. Intervals in the tracker are editable defaults. No Lighthouse score is claimed.

## v1.2.0

- Sourced specs added to Lexi, Aerox, NMAX (Standard) and Sniper 155 (Zigwheels PH listings, shown as "Published specs"). Mio Gear S, NMAX Tech MAX and Aerox SP are not listed separately, so they stay "see manual".
- Device check, unified backup/restore, Philippine rules and hotline cards, flood and heat/night cards, 10-question reflex drill, wallet-size ICE print, per-bike tracker rows, photo compression with storage estimate, safer torch/speech handling.
- Content Security Policy meta tag (no third-party hosts), service worker v1.2.0 with a precache failure guard.
- Not added because no source could be verified: Smart Key 6-digit knob procedure, a fault-code table, Garmin StreetCross setup steps.

### Real-phone checklist after deploying to https://esp046-cyber.github.io/yamahamotorcycledrivingguide/
1. Open Settings, Device check, and tap each test on your own phone.
2. Install to the home screen, switch on airplane mode, open the Emergency Help shortcut.
3. Save an ICE profile and use "Show to first responder".
4. Test the GPS SOS text to a trusted contact before you need it.
5. Toggle FIL and glove mode and scroll each tab.

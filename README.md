# meetu

A photo and beauty editor that runs on the visitor's device. Only the tools on the AI tab send a photo out, to Google Gemini, after asking.

## Use it as an app

1. Double-click `Start meetu.cmd` (or run `npm start`). It opens http://localhost:47184, visible to this computer only.
2. Wait for "Ready to use offline", then choose "Install on this device".
3. Close the launcher window. meetu now opens from its own icon with no server and no network.

After changing the code, run `npm run build` and the launcher once more, then open meetu. It moves to the new version by itself when no photo is open.

The sample portrait (`src/sample.jpg`) is INTAKO, an AI-generated character, not a photo of a person. To change it, replace that file with another 4:5 portrait and build again.

## Develop

    npm install
    npm run dev       # http://localhost:5183
    npm run build     # static files in dist/

- `src/engine/` GPU pipeline, face tracking, masks, reshape, filters, object removal
- `src/tools/` one file per tool group: `beauty.ts`, `edit.ts`, `create.ts`, `more.ts` (flash, art, HD restore, body shape, hair care, ID photo)
- `src/editor.ts`, `collage.ts`, `camera.ts`, `batch.ts`, `video.ts` screens
- `src/brag.ts` the joke comparison with Meitu and the Gemini section. Its figures carry a date: check the linked store pages before changing them
- `src/logo.ts` and `public/icon*` the supplied meetu artwork
- `tests/` browser checks to run from the dev console

Face, body and person detection use Google MediaPipe (Apache 2.0). Enlarging uses ESRGAN-slim from UpscalerJS (MIT) on TensorFlow.js (Apache 2.0). All are bundled locally. The body model (about 12 MB more) is downloaded the first time Body shape is opened, then works offline. Fonts are open-licensed via Fontsource.

## Publishing

The site is meant for https://meetu.swumkt.org on GitHub Pages. `.github/workflows/deploy.yml` builds and publishes every push to `main` once the repository is public and Pages is set to "GitHub Actions". The subdomain is a CNAME record `meetu` pointing to `meekinhua.github.io` in Cloudflare (DNS only), plus the same name under Settings, Pages, Custom domain.

meetu is a free educational parody. It is not made by or affiliated with Meitu or Google.

## Put it on another server

Upload the contents of `dist/` (including the hidden `.htaccess`) to any HTTPS static host. All editing except the AI tab runs on the visitor's device; the server only sends files. Apache uses `.htaccess`, Netlify and Cloudflare Pages use `_headers`, and nginx settings are in `deploy/nginx.conf`.

## AI tools (Nano Banana)

The default needs no key, no server and no set-up: **the visitor's own Gemini or Flow**. meetu copies the prepared photo and instructions (or shares them to the Gemini app on a phone), the visitor sends them, then pastes or picks the result to carry on editing. It uses their own Google account and its limits. A web page cannot press the buttons inside Gemini for them.

For one-tap results inside meetu, Google's API is needed, and it has no free tier for Nano Banana. Two ways to pay for a picture:

- **Sign in with Google.** Your Gemini key pays. `deploy/ai-server.mjs` checks the sign-in, counts edits per person and per day, and passes the request on. It stores no photos.
- **Own Gemini key.** The visitor pastes a key; it goes straight from their browser to Google. Your server is not involved, and this works without any setup.

At Google's listed prices on 26 December 2026, a picture costs about $0.034 (1K) or $0.050 (2K), plus a little for the photo sent: https://ai.google.dev/gemini-api/docs/pricing

### Set up sign-in (optional)

1. In Google AI Studio, create a Gemini API key in a project with billing on: https://aistudio.google.com/apikey . Set a spending limit or budget alert there too.
2. In Google Cloud Console, create an OAuth client ID of type "Web application". Under Authorised JavaScript origins add your site address, and `http://localhost` and `http://localhost:47184` for this computer.
3. Copy `deploy/ai.env.example` to `deploy/ai.env` and fill it in. Keep this file private.
4. On this computer, start `Start meetu.cmd` again. It reads the file by itself.
5. On a server, put the client ID in `dist/config.json`, run `node --env-file=ai.env ai-server.mjs`, and send `/api/ai` to it (see `deploy/nginx.conf`). The relay needs Node 20.12 or newer. A static-only host can point `aiUrl` in `config.json` at a relay running elsewhere.

Google requires users of the Gemini API to be 18 or older and apps not to be aimed at, or likely to be used by, people under 18: https://ai.google.dev/gemini-api/terms

Tests that cost nothing: `node tests/ai-relay.mjs`, and `tests/ai.js` from the dev console.

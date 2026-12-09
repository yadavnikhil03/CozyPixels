# CozyPixels website

The website is an Astro app with React islands. Wallpaper images and the generated
catalog are served from `public/` during development. Production wallpaper images
are loaded from the project CDN, so Vercel deployments exclude the local image
directories. The API server is optional for local website development.

## Development

```sh
npm install
npm run dev
```

Astro runs at `http://localhost:4321` by default. Build and validate the site with:

```sh
npm run build
```

To refresh `public/wallpapers.json` after changing the image collection, run
`node ../backend/generate.js` from this directory or `node generate.js` from
`../backend`.

## Other checks

- `npm run lint` checks the frontend source with ESLint.
- `npm run preview` serves the last production build locally.

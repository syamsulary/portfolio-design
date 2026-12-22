# Syamsul Ma'arief — Portfolio

Personal portfolio of Syamsul Ma'arief, Product Designer.

Static site — no build step. Just HTML, a small runtime (`support.js`), and image assets.

## Structure

- `index.html` — homepage
- `craft.html` — all Craft pieces
- `about.html` — about page
- `case-study.html` — eFishery "Designing Efficiency" case study, opens in focus mode
- `ai-agents.html` — "Designing a Public Service with AI Agents" case study, always in the focus-mode layout
- `support.js` — required runtime (loads the page components)
- `showcase.js` — motion for the Craft pieces
- `image-slot.js` — drag-to-fill image placeholder component
- `uploads/` — images, logos, and CV PDF

## Deploy on Vercel

1. Push this folder to a GitHub repository.
2. In Vercel, **Add New → Project**, import the repo.
3. Framework preset: **Other**. Build command: *(leave empty)*. Output directory: *(leave empty / root)*.
4. Deploy.

It's a plain static site, so Vercel serves it as-is.

## Local preview

Serve the folder with any static server, e.g.:

```bash
npx serve .
```

Opening the files directly via `file://` also works.

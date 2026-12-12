# Shirube arXiv Proxy (Cloudflare Worker)

Stateless CORS proxy that lets the static Web version of **導 — Shirube** fetch arXiv metadata (`/api/arxiv?id=...`) and semantic HTML (`/api/arxiv-html?id=...`) without requiring users to run the local bridge server.

## Deploy

```bash
cd workers/arxiv-proxy
npx wrangler deploy
```

Then set the deployed Worker URL as an environment variable when building Shirube for Cloudflare Pages (or any static host):

```bash
NEXT_PUBLIC_ARXIV_PROXY_URL=https://shirube-arxiv-proxy.<your-subdomain>.workers.dev npm run build
```

## Security & Scaling

- Strictly allowlists arXiv IDs matching `^\d{4}\.\d{4,5}(?:v\d+)?$`.
- Only proxies to `export.arxiv.org`, `arxiv.org/html/`, and `ar5iv.labs.arxiv.org/html/`.
- Stateless with 24-hour Cloudflare Edge caching (`Cache-Control: public, max-age=86400`).

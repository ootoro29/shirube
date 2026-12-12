/**
 * 導（Shirube）Stateless Cloudflare Worker Proxy for arXiv Metadata & Semantic HTML.
 *
 * Enables the static Web deployment of Shirube to parse arXiv papers into Paragraph-Writing
 * structure without requiring a local bridge server.
 *
 * Security: Strictly allowlists arXiv IDs (`YYMM.NNNNN[vN]`) and fixed upstream hosts only.
 */

const ARXIV_ID_RE = /^\d{4}\.\d{4,5}(?:v\d+)?$/;

function corsHeaders(origin: string | null): Record<string, string> {
  return {
    'Access-Control-Allow-Origin': origin || '*',
    'Access-Control-Allow-Methods': 'GET, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Access-Control-Max-Age': '86400',
  };
}

function jsonResponse(
  data: unknown,
  status: number,
  origin: string | null,
  cacheSeconds = 0
): Response {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json; charset=utf-8',
    ...corsHeaders(origin),
  };
  if (cacheSeconds > 0) {
    headers['Cache-Control'] = `public, max-age=${cacheSeconds}`;
  }
  return new Response(JSON.stringify(data), { status, headers });
}

const worker = {
  async fetch(request: Request): Promise<Response> {
    const origin = request.headers.get('Origin');

    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: corsHeaders(origin) });
    }
    if (request.method !== 'GET') {
      return jsonResponse({ ok: false, error: 'Method not allowed' }, 405, origin);
    }

    const url = new URL(request.url);
    const id = (url.searchParams.get('id') || '').trim();

    if (url.pathname === '/api/health') {
      return jsonResponse({ ok: true, service: 'shirube-arxiv-proxy' }, 200, origin, 60);
    }

    if (url.pathname === '/api/arxiv') {
      if (!ARXIV_ID_RE.test(id)) {
        return jsonResponse({ ok: false, error: 'Invalid arXiv ID format' }, 400, origin);
      }
      const upstream = `https://export.arxiv.org/api/query?id_list=${encodeURIComponent(id)}`;
      const res = await fetch(upstream, {
        headers: { 'User-Agent': 'Shirube-Worker/1.0 (https://github.com/ootoro29/shirube)' },
        cf: { cacheTtl: 86400, cacheEverything: true },
      });
      if (!res.ok) {
        return jsonResponse(
          { ok: false, error: `arXiv API returned HTTP ${res.status}` },
          res.status,
          origin
        );
      }
      const xml = await res.text();
      return new Response(xml, {
        status: 200,
        headers: {
          'Content-Type': 'application/atom+xml; charset=utf-8',
          'Cache-Control': 'public, max-age=86400',
          ...corsHeaders(origin),
        },
      });
    }

    if (url.pathname === '/api/arxiv-html') {
      if (!ARXIV_ID_RE.test(id)) {
        return jsonResponse({ ok: false, error: 'Invalid arXiv ID format' }, 400, origin);
      }
      const candidates = [
        `https://arxiv.org/html/${encodeURIComponent(id)}`,
        `https://ar5iv.labs.arxiv.org/html/${encodeURIComponent(id)}`,
      ];

      for (const candidate of candidates) {
        try {
          const res = await fetch(candidate, {
            headers: {
              'User-Agent': 'Shirube-Worker/1.0 (https://github.com/ootoro29/shirube)',
              Accept: 'text/html,application/xhtml+xml',
            },
            redirect: 'follow',
            cf: { cacheTtl: 86400, cacheEverything: true },
          });
          if (res.ok) {
            const html = await res.text();
            if (html.length > 500 && /<article|<section|<h1/i.test(html)) {
              console.log(JSON.stringify({ event: 'arxiv_html_ok', id, sourceUrl: res.url || candidate }));
              return jsonResponse(
                { ok: true, id, sourceUrl: res.url || candidate, html },
                200,
                origin,
                86400
              );
            }
          }
        } catch (err) {
          console.log(
            JSON.stringify({
              event: 'arxiv_html_candidate_failed',
              id,
              candidate,
              error: err instanceof Error ? err.message : String(err),
            })
          );
        }
      }

      return jsonResponse(
        { ok: false, error: `HTML version not available for arXiv:${id}` },
        404,
        origin
      );
    }

    return jsonResponse({ ok: false, error: 'Not found' }, 404, origin);
  },
};

export default worker;

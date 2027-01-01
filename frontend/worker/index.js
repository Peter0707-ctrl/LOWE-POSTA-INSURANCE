// LÖWE Insurance Agency — Edge Gateway & Static Asset Server
// Proxies /api/* same-origin to backend (stripping all origin/vendor fingerprint headers)
// and serves React SPA static assets with strict OWASP security headers.

const BLOCKED_PATH_RE = /^\/(docs|redoc|openapi\.json|openapi\.yaml|swagger|swagger-ui|api-docs|graphql|metrics|healthz|actuator|server-status)(\/|$)/i;
const SENSITIVE_FILE_RE = /(^|\/)(\.env|\.git|\.htaccess|.*\.db$|.*\.sqlite$|.*\.py$|.*\.pyc$|.*\.log$|.*\.ini$|.*\.bak$|.*\.sql$)/i;

const STRIP_RESPONSE_HEADERS = [
  'server',
  'x-powered-by',
  'via',
  'x-railway-edge',
  'x-railway-request-id',
  'x-railway-cdn-edge',
  'x-hikari-trace',
  'x-aspnet-version',
];

const SECURITY_HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Permissions-Policy': 'geolocation=(), microphone=(), camera=(self), payment=(), usb=()',
  'Cross-Origin-Opener-Policy': 'same-origin',
  'Cross-Origin-Resource-Policy': 'same-origin',
  'X-Permitted-Cross-Domain-Policies': 'none',
  'Strict-Transport-Security': 'max-age=31536000; includeSubDomains; preload',
  'Content-Security-Policy':
    "default-src 'self'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com; script-src 'self' https://challenges.cloudflare.com https://static.cloudflareinsights.com; frame-src https://challenges.cloudflare.com; connect-src 'self' https://challenges.cloudflare.com https://cloudflareinsights.com; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none';",
};

function applySecurityHeaders(headers, isSensitiveRoute) {
  for (const key of STRIP_RESPONSE_HEADERS) {
    headers.delete(key);
  }
  for (const [k, v] of Object.entries(SECURITY_HEADERS)) {
    headers.set(k, v);
  }
  if (isSensitiveRoute) {
    headers.set('Cache-Control', 'no-store, no-cache, must-revalidate, private');
    headers.set('Pragma', 'no-cache');
  }
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const path = url.pathname;

    // 1. Block API documentation discovery & sensitive files completely
    if (BLOCKED_PATH_RE.test(path) || SENSITIVE_FILE_RE.test(path)) {
      const res = new Response(JSON.stringify({ detail: 'Resource not found.' }), {
        status: 404,
        headers: { 'Content-Type': 'application/json' },
      });
      applySecurityHeaders(res.headers, true);
      return res;
    }

    // 2. Proxy /api/* same-origin to private backend origin (zero origin leak)
    if (path === '/api' || path.startsWith('/api/')) {
      const originBase = (env.API_ORIGIN || '').replace(/\/+$/, '');
      if (!originBase) {
        const res = new Response(
          JSON.stringify({ detail: 'Service is temporarily unavailable. Please try again shortly.' }),
          { status: 503, headers: { 'Content-Type': 'application/json' } }
        );
        applySecurityHeaders(res.headers, true);
        return res;
      }

      const targetUrl = `${originBase}${path}${url.search}`;
      const fwdHeaders = new Headers(request.headers);
      const clientIp = request.headers.get('CF-Connecting-IP') || '';
      if (clientIp) {
        fwdHeaders.set('X-Forwarded-For', clientIp);
        fwdHeaders.set('CF-Connecting-IP', clientIp);
      }
      fwdHeaders.set('X-Forwarded-Proto', 'https');
      fwdHeaders.set('X-Forwarded-Host', url.host);
      fwdHeaders.delete('host');
      fwdHeaders.delete('x-edge-secret');
      if (env.EDGE_ORIGIN_SECRET) {
        fwdHeaders.set('X-Edge-Secret', env.EDGE_ORIGIN_SECRET);
      }

      const hasBody = request.method !== 'GET' && request.method !== 'HEAD';
      try {
        const upstream = await fetch(targetUrl, {
          method: request.method,
          headers: fwdHeaders,
          body: hasBody ? request.body : undefined,
          redirect: 'manual',
        });
        const respHeaders = new Headers(upstream.headers);
        const isSensitive =
          path.startsWith('/api/v1/auth/') ||
          path.startsWith('/api/v1/policies/') ||
          path.startsWith('/api/v1/payments/');
        applySecurityHeaders(respHeaders, isSensitive);
        return new Response(upstream.body, {
          status: upstream.status,
          statusText: upstream.statusText,
          headers: respHeaders,
        });
      } catch {
        const res = new Response(
          JSON.stringify({ detail: 'Service is temporarily unavailable. Please try again shortly.' }),
          { status: 503, headers: { 'Content-Type': 'application/json' } }
        );
        applySecurityHeaders(res.headers, true);
        return res;
      }
    }

    // 3. Serve static assets (with SPA fallback to /index.html)
    let assetRes = await env.ASSETS.fetch(request);
    if (assetRes.status === 404 && !path.includes('.')) {
      assetRes = await env.ASSETS.fetch(new Request(new URL('/', url.origin), { method: 'GET' }));
    }

    const headers = new Headers(assetRes.headers);
    applySecurityHeaders(headers, path === '/' || path.endsWith('.html'));
    if (path.startsWith('/assets/')) {
      headers.set('Cache-Control', 'public, max-age=31536000, immutable');
    } else if (/\.(png|ico|svg|webp|mp3)$/i.test(path)) {
      headers.set('Cache-Control', 'public, max-age=86400');
    } else if (assetRes.ok && (headers.get('Content-Type') || '').includes('text/html')) {
      headers.set('Cache-Control', 'no-cache');
    }

    return new Response(assetRes.body, {
      status: assetRes.status,
      statusText: assetRes.statusText,
      headers,
    });
  },
};

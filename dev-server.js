'use strict';

const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');

const ROOT_DIR = __dirname;
const VERCEL_CONFIG_PATH = path.join(ROOT_DIR, 'vercel.json');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.txt': 'text/plain; charset=utf-8',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2'
};

function loadVercelConfig() {
  try {
    return JSON.parse(fs.readFileSync(VERCEL_CONFIG_PATH, 'utf8'));
  } catch (_) {
    return { rewrites: [], redirects: [], headers: [] };
  }
}

function compileVercelPattern(sourcePattern) {
  const regexStr = String(sourcePattern || '')
    .replace(/\(\.\*\)/g, '(.*)');
  return new RegExp(`^${regexStr}$`);
}

function buildRouteRules(config) {
  const rewrites = (Array.isArray(config.rewrites) ? config.rewrites : []).map((r) => ({
    source: r.source,
    destination: r.destination,
    regex: compileVercelPattern(r.source)
  }));
  const redirects = (Array.isArray(config.redirects) ? config.redirects : []).map((r) => ({
    source: r.source,
    destination: r.destination || '/',
    permanent: Boolean(r.permanent),
    regex: compileVercelPattern(r.source)
  }));
  return { rewrites, redirects };
}

function applyVercelRewrites(pathname, searchParams, rules) {
  for (const rule of rules.rewrites) {
    const match = rule.regex.exec(pathname);
    if (!match) continue;
    let dest = rule.destination;
    for (let i = 1; i < match.length; i++) {
      dest = dest.replace(`$${i}`, match[i] || '');
    }
    const qIdx = dest.indexOf('?');
    if (qIdx !== -1) {
      const destPath = dest.slice(0, qIdx);
      const destQuery = new URLSearchParams(dest.slice(qIdx + 1));
      for (const [k, v] of destQuery.entries()) {
        searchParams.set(k, v);
      }
      return destPath;
    }
    return dest;
  }
  return pathname;
}

function normalizePathname(rawPath) {
  let decoded;
  try {
    decoded = decodeURIComponent(String(rawPath || '/'));
  } catch (_) {
    return null;
  }
  const unified = decoded.replace(/\\/g, '/').replace(/\/{2,}/g, '/');
  let normalized = path.posix.normalize(unified);
  if (!normalized.startsWith('/')) {
    normalized = `/${normalized}`;
  }
  return normalized;
}

function isBlockedPath(pathname, rules) {
  if (!pathname) return { blocked: false, destination: null };
  const candidates = [String(pathname)];
  const decodedNorm = normalizePathname(pathname);
  if (decodedNorm === null) {
    return { blocked: true, destination: '/' };
  }
  if (!candidates.includes(decodedNorm)) {
    candidates.push(decodedNorm);
  }

  const hardBlocked = [
    /^\/lib(\/|$)/,
    /^\/supabase(\/|$)/,
    /^\/tests(\/|$)/,
    /^\/data(\/|$)/,
    /^\/dev-server\.js$/,
    /^\/\.env(\.|$)/,
    /^\/uploads(\/|$)/,
    /^\/__pycache__(\/|$)/
  ];
  for (const cand of candidates) {
    if (cand.includes('..')) {
      return { blocked: true, destination: '/' };
    }
    if (hardBlocked.some((rx) => rx.test(cand))) {
      return { blocked: true, destination: '/' };
    }
    for (const rule of (rules && rules.redirects) || []) {
      if (rule.regex.test(cand)) {
        return { blocked: true, destination: rule.destination || '/' };
      }
    }
  }
  return { blocked: false, destination: null };
}

function attachResponseHelpers(res) {
  res.status = function status(code) {
    res.statusCode = code;
    return res;
  };
  res.json = function json(data) {
    if (!res.getHeader('Content-Type')) {
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
    }
    res.end(JSON.stringify(data));
    return res;
  };
  res.send = function send(body) {
    if (Buffer.isBuffer(body)) {
      res.end(body);
    } else if (typeof body === 'object' && body !== null) {
      if (!res.getHeader('Content-Type')) {
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
      }
      res.end(JSON.stringify(body));
    } else {
      res.end(String(body == null ? '' : body));
    }
    return res;
  };
  return res;
}

function applyBaselineSecurityHeaders(res, isApi) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('X-Frame-Options', 'DENY');
  if (isApi) {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
  }
}

function resolveStaticFile(pathname) {
  let rel = pathname === '/' ? '/index.html' : String(pathname || '/');
  if (rel === '/admin' || rel === '/admin/') {
    rel = '/admin.html';
  }
  const normalized = path.posix.normalize(rel);
  if (normalized.includes('..')) return null;

  const candidates = [path.join(ROOT_DIR, normalized)];
  if (!path.extname(normalized)) {
    const trimmed = normalized.replace(/\/+$/, '');
    if (trimmed) {
      candidates.push(path.join(ROOT_DIR, `${trimmed}.html`));
    }
  }

  for (const candidate of candidates) {
    const resolved = path.resolve(candidate);
    if (!resolved.startsWith(path.resolve(ROOT_DIR) + path.sep) && resolved !== path.resolve(ROOT_DIR)) {
      continue;
    }
    try {
      const stat = fs.statSync(resolved);
      if (stat.isFile()) {
        return resolved;
      }
    } catch (_) {
      // try next candidate
    }
  }
  return null;
}

function createAppServer() {
  const vercelConfig = loadVercelConfig();
  const rules = buildRouteRules(vercelConfig);

  return http.createServer(async (req, res) => {
    attachResponseHelpers(res);

    const rawReqUrl = String(req.url || '/');
    const safeReqUrl = rawReqUrl.startsWith('//') ? `/${rawReqUrl.replace(/^\/+/, '')}` : rawReqUrl;
    const parsedUrl = new URL(safeReqUrl, `http://${req.headers.host || '127.0.0.1'}`);
    const rawPathname = parsedUrl.pathname;
    const searchParams = parsedUrl.searchParams;

    const decodedPathname = normalizePathname(rawPathname);
    if (decodedPathname === null) {
      applyBaselineSecurityHeaders(res, false);
      res.status(400).json({ error: 'Malformed request path' });
      return;
    }

    // 1. Enforce blocked paths BEFORE rewrites on both raw and decoded+normalized paths
    const preBlock =
      isBlockedPath(rawPathname, rules).blocked
        ? isBlockedPath(rawPathname, rules)
        : isBlockedPath(decodedPathname, rules);
    if (preBlock.blocked) {
      applyBaselineSecurityHeaders(res, false);
      res.statusCode = 302;
      res.setHeader('Location', preBlock.destination || '/');
      res.end();
      return;
    }

    // 2. Apply Vercel rewrites
    const pathname = applyVercelRewrites(decodedPathname, searchParams, rules);

    // Populate req.query and normalized req.url
    const queryObj = {};
    for (const [k, v] of searchParams.entries()) {
      queryObj[k] = v;
    }
    req.query = queryObj;
    const qs = searchParams.toString();
    req.url = qs ? `${pathname}?${qs}` : pathname;

    // 3. Re-check blocked paths after rewrites
    const postBlock = isBlockedPath(pathname, rules);
    if (postBlock.blocked) {
      applyBaselineSecurityHeaders(res, false);
      res.statusCode = 302;
      res.setHeader('Location', postBlock.destination || '/');
      res.end();
      return;
    }

    // 3. Dispatch /api/* serverless handlers
    if (pathname.startsWith('/api/')) {
      applyBaselineSecurityHeaders(res, true);
      const apiName = pathname.slice('/api/'.length).replace(/\.js$/, '');
      if (!apiName || apiName.includes('/') || apiName.includes('..')) {
        res.status(404).json({ error: 'API route not found' });
        return;
      }
      const handlerPath = path.join(ROOT_DIR, 'api', `${apiName}.js`);
      if (!fs.existsSync(handlerPath)) {
        res.status(404).json({ error: `API endpoint /api/${apiName} not found` });
        return;
      }
      try {
        const handler = require(handlerPath);
        if (typeof handler !== 'function') {
          res.status(500).json({ error: `Invalid API handler for /api/${apiName}` });
          return;
        }
        await handler(req, res);
        if (!res.writableEnded) {
          res.end();
        }
      } catch (err) {
        if (!res.writableEnded) {
          const status = Number(err && err.statusCode) || 500;
          res.status(status).json({
            error: (err && err.message) || 'Internal server error'
          });
        }
      }
      return;
    }

    // 4. Serve static assets cleanly
    const isAdminPage = pathname === '/admin' || pathname === '/admin/' || pathname === '/admin.html';
    applyBaselineSecurityHeaders(res, isAdminPage);
    if (isAdminPage) {
      res.setHeader('X-Robots-Tag', 'noindex, nofollow');
    }
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      res.status(405).json({ error: 'Method not allowed' });
      return;
    }

    const filePath = resolveStaticFile(pathname);
    if (!filePath) {
      res.status(404).send('Not Found');
      return;
    }

    const ext = path.extname(filePath).toLowerCase();
    const contentType = MIME_TYPES[ext] || 'application/octet-stream';
    res.setHeader('Content-Type', contentType);
    if (pathname === '/sw.js') {
      res.setHeader('Cache-Control', 'no-cache, must-revalidate');
      res.setHeader('Service-Worker-Allowed', '/');
    } else if (pathname === '/manifest.webmanifest') {
      res.setHeader('Cache-Control', 'no-cache');
    }
    res.statusCode = 200;

    if (req.method === 'HEAD') {
      res.end();
      return;
    }

    const stream = fs.createReadStream(filePath);
    stream.on('error', () => {
      if (!res.headersSent) {
        res.status(500).send('File read error');
      } else {
        res.destroy();
      }
    });
    stream.pipe(res);
  });
}

function startServer(options = {}) {
  const port = Number(options.port !== undefined ? options.port : process.env.PORT || 3000);
  const host = options.host || process.env.HOST || '127.0.0.1';
  const server = createAppServer();
  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, host, () => {
      const addr = server.address();
      resolve({ server, port: addr.port, host: addr.address });
    });
  });
}

if (require.main === module) {
  startServer()
    .then(({ host, port }) => {
      console.log(`ArogyaMitra local server listening at http://${host}:${port}`);
    })
    .catch((err) => {
      console.error('Failed to start dev-server:', err);
      process.exit(1);
    });
}

module.exports = {
  createAppServer,
  startServer,
  loadVercelConfig,
  buildRouteRules,
  applyVercelRewrites,
  isBlockedPath
};

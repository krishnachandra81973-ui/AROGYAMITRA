'use strict';

const DEFAULT_TIMEOUT_MS = 12000;

function getConfig() {
  const url = String(process.env.SUPABASE_URL || '').trim().replace(/\/+$/, '');
  const serviceKey = String(process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
  const anonKey = String(process.env.SUPABASE_ANON_KEY || '').trim();
  const bucket = String(process.env.SUPABASE_STORAGE_BUCKET || 'prescriptions').trim() || 'prescriptions';
  return {
    url,
    serviceKey,
    anonKey,
    bucket
  };
}

function isConfigured() {
  const cfg = getConfig();
  return Boolean(cfg.url && cfg.serviceKey);
}

function buildHeaders(serviceKey, extra = {}) {
  return {
    apikey: serviceKey,
    Authorization: `Bearer ${serviceKey}`,
    ...extra
  };
}

function buildFilterQuery(options = {}) {
  const params = new URLSearchParams();
  if (options.columns) {
    params.set('select', options.columns);
  }
  if (options.filters && typeof options.filters === 'object') {
    for (const [col, val] of Object.entries(options.filters)) {
      if (val === undefined) continue;
      if (val && typeof val === 'object' && !Array.isArray(val)) {
        for (const [op, opVal] of Object.entries(val)) {
          if (opVal === undefined) continue;
          if (op === 'in' && Array.isArray(opVal)) {
            params.append(col, `in.(${opVal.join(',')})`);
          } else {
            params.append(col, `${op}.${opVal}`);
          }
        }
      } else if (val === null) {
        params.append(col, 'is.null');
      } else {
        params.append(col, `eq.${val}`);
      }
    }
  }
  if (options.order) {
    params.set('order', options.order);
  }
  if (options.limit !== undefined && options.limit !== null) {
    params.set('limit', String(options.limit));
  }
  if (options.offset !== undefined && options.offset !== null) {
    params.set('offset', String(options.offset));
  }
  if (options.onConflict) {
    params.set('on_conflict', options.onConflict);
  }
  const str = params.toString();
  return str ? `?${str}` : '';
}

async function requestJson(method, pathWithQuery, body, extraHeaders = {}, options = {}) {
  const cfg = getConfig();
  if (!cfg.url || !cfg.serviceKey) {
    const err = new Error('Supabase is not configured (missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY)');
    err.statusCode = 503;
    throw err;
  }
  const fetchFn = options.fetchImpl || globalThis.fetch;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), options.timeoutMs || DEFAULT_TIMEOUT_MS);
  try {
    const headers = buildHeaders(cfg.serviceKey, {
      'Content-Type': 'application/json',
      ...extraHeaders
    });
    const res = await fetchFn(`${cfg.url}${pathWithQuery}`, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
      signal: controller.signal
    });
    const text = await res.text();
    let parsed = null;
    if (text) {
      try {
        parsed = JSON.parse(text);
      } catch (_) {
        parsed = text;
      }
    }
    if (!res.ok) {
      const msg =
        (parsed && typeof parsed === 'object' && (parsed.message || parsed.error || parsed.hint)) ||
        `Supabase request failed with status ${res.status}`;
      const err = new Error(String(msg));
      err.statusCode = res.status >= 400 && res.status < 600 ? res.status : 502;
      err.details = parsed;
      throw err;
    }
    return parsed;
  } finally {
    clearTimeout(timer);
  }
}

async function select(table, options = {}) {
  const query = buildFilterQuery(options);
  const data = await requestJson('GET', `/rest/v1/${encodeURIComponent(table)}${query}`, undefined, {}, options);
  return Array.isArray(data) ? data : [];
}

async function insert(table, rows, options = {}) {
  const payload = Array.isArray(rows) ? rows : [rows];
  const query = buildFilterQuery(options);
  const data = await requestJson(
    'POST',
    `/rest/v1/${encodeURIComponent(table)}${query}`,
    payload,
    { Prefer: 'return=representation' },
    options
  );
  return Array.isArray(data) ? data : data ? [data] : [];
}

async function update(table, values, filters = {}, options = {}) {
  const query = buildFilterQuery({ ...options, filters });
  const data = await requestJson(
    'PATCH',
    `/rest/v1/${encodeURIComponent(table)}${query}`,
    values,
    { Prefer: 'return=representation' },
    options
  );
  return Array.isArray(data) ? data : data ? [data] : [];
}

async function upsert(table, rows, options = {}) {
  const payload = Array.isArray(rows) ? rows : [rows];
  const query = buildFilterQuery(options);
  const data = await requestJson(
    'POST',
    `/rest/v1/${encodeURIComponent(table)}${query}`,
    payload,
    { Prefer: 'resolution=merge-duplicates,return=representation' },
    options
  );
  return Array.isArray(data) ? data : data ? [data] : [];
}

async function del(table, filters = {}, options = {}) {
  const query = buildFilterQuery({ ...options, filters });
  const data = await requestJson(
    'DELETE',
    `/rest/v1/${encodeURIComponent(table)}${query}`,
    undefined,
    { Prefer: 'return=representation' },
    options
  );
  return Array.isArray(data) ? data : data ? [data] : [];
}

function encodeStoragePath(objectPath) {
  return String(objectPath || '')
    .split('/')
    .filter(Boolean)
    .map((seg) => encodeURIComponent(seg))
    .join('/');
}

async function uploadObject(bucketName, objectPath, buffer, contentType = 'application/octet-stream', options = {}) {
  const cfg = getConfig();
  if (!cfg.url || !cfg.serviceKey) {
    const err = new Error('Supabase Storage is not configured');
    err.statusCode = 503;
    throw err;
  }
  const bucket = bucketName || cfg.bucket;
  const encodedPath = encodeStoragePath(objectPath);
  const fetchFn = options.fetchImpl || globalThis.fetch;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), options.timeoutMs || DEFAULT_TIMEOUT_MS);
  try {
    const res = await fetchFn(
      `${cfg.url}/storage/v1/object/${encodeURIComponent(bucket)}/${encodedPath}`,
      {
        method: 'POST',
        headers: buildHeaders(cfg.serviceKey, {
          'Content-Type': contentType,
          'x-upsert': 'true'
        }),
        body: buffer,
        signal: controller.signal
      }
    );
    const text = await res.text();
    let parsed = null;
    try {
      parsed = text ? JSON.parse(text) : null;
    } catch (_) {
      parsed = text;
    }
    if (!res.ok) {
      const msg = (parsed && parsed.message) || (parsed && parsed.error) || `Storage upload failed (${res.status})`;
      const err = new Error(String(msg));
      err.statusCode = res.status >= 400 && res.status < 600 ? res.status : 502;
      throw err;
    }
    return {
      bucket,
      path: objectPath,
      key: (parsed && parsed.Key) || `${bucket}/${objectPath}`
    };
  } finally {
    clearTimeout(timer);
  }
}

async function downloadObject(bucketName, objectPath, options = {}) {
  const cfg = getConfig();
  if (!cfg.url || !cfg.serviceKey) {
    const err = new Error('Supabase Storage is not configured');
    err.statusCode = 503;
    throw err;
  }
  const bucket = bucketName || cfg.bucket;
  const encodedPath = encodeStoragePath(objectPath);
  const fetchFn = options.fetchImpl || globalThis.fetch;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), options.timeoutMs || DEFAULT_TIMEOUT_MS);
  try {
    const res = await fetchFn(
      `${cfg.url}/storage/v1/object/${encodeURIComponent(bucket)}/${encodedPath}`,
      {
        method: 'GET',
        headers: buildHeaders(cfg.serviceKey),
        signal: controller.signal
      }
    );
    if (!res.ok) {
      const err = new Error(`Storage object fetch failed (${res.status})`);
      err.statusCode = res.status === 404 ? 404 : 502;
      throw err;
    }
    const arr = await res.arrayBuffer();
    return {
      buffer: Buffer.from(arr),
      contentType: res.headers.get('content-type') || 'application/octet-stream'
    };
  } finally {
    clearTimeout(timer);
  }
}

async function deleteObject(bucketName, objectPath, options = {}) {
  const cfg = getConfig();
  if (!cfg.url || !cfg.serviceKey) {
    const err = new Error('Supabase Storage is not configured');
    err.statusCode = 503;
    throw err;
  }
  const bucket = bucketName || cfg.bucket;
  const encodedPath = encodeStoragePath(objectPath);
  const fetchFn = options.fetchImpl || globalThis.fetch;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), options.timeoutMs || DEFAULT_TIMEOUT_MS);
  try {
    const res = await fetchFn(
      `${cfg.url}/storage/v1/object/${encodeURIComponent(bucket)}/${encodedPath}`,
      {
        method: 'DELETE',
        headers: buildHeaders(cfg.serviceKey),
        signal: controller.signal
      }
    );
    if (!res.ok && res.status !== 404) {
      const err = new Error(`Storage object delete failed (${res.status})`);
      err.statusCode = 502;
      throw err;
    }
    return { deleted: res.status !== 404, bucket, path: objectPath };
  } finally {
    clearTimeout(timer);
  }
}

module.exports = {
  getConfig,
  isConfigured,
  buildFilterQuery,
  select,
  insert,
  update,
  upsert,
  delete: del,
  uploadObject,
  downloadObject,
  deleteObject
};

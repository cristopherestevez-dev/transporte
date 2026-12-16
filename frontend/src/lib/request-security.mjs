export const MAX_REQUEST_BYTES = 8 * 1024 * 1024;

export function validateProxyRequest(request, path, expectedOrigin) {
  const mutating = !['GET', 'HEAD'].includes(request.method);
  const origin = request.headers.get('origin');
  if (mutating && ((origin && origin !== expectedOrigin) || request.headers.get('sec-fetch-site') === 'cross-site')) return 403;
  if (!Array.isArray(path) || !path.length || path.some(segment => typeof segment !== 'string' || !segment || segment === '.' || segment === '..' || /[\\/\u0000-\u001f]/.test(segment))) return 400;
  if (Number(request.headers.get('content-length') || 0) > MAX_REQUEST_BYTES) return 413;
  if (mutating && request.body && request.headers.get('content-type')?.split(';')[0].trim().toLowerCase() !== 'application/json') return 415;
  return null;
}

export async function readProxyBody(request) {
  if (['GET', 'HEAD'].includes(request.method) || !request.body) return undefined;
  const reader = request.body.getReader();
  const chunks = [];
  let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > MAX_REQUEST_BYTES) {
        await reader.cancel();
        throw Object.assign(new Error('La solicitud supera el tamaño permitido'), { status: 413 });
      }
      chunks.push(value);
    }
  } finally { reader.releaseLock(); }
  return Buffer.concat(chunks).toString('utf8');
}

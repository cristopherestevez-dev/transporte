// RFC 5987 keeps accents while the ASCII fallback remains safe for HTTP headers.
export function inlineFileDisposition(name: string): string {
    const safe = String(name || 'documento.pdf').replace(/[\\/\r\n\x00-\x1f\x7f]/g, '_');
    const fallback = safe.replace(/[^\x20-\x7e]|["\\]/g, '_');
    const encoded = encodeURIComponent(safe).replace(/[!'()*]/g, character => '%' + character.charCodeAt(0).toString(16).toUpperCase());
    return `inline; filename="${fallback}"; filename*=UTF-8''${encoded}`;
}

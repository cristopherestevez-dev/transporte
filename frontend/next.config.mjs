const nextConfig = (phase) => ({
  distDir: process.env.NEXT_BUILD_DIR || (phase === 'phase-development-server' ? '.next-dev' : '.next'),
  poweredByHeader: false,
  productionBrowserSourceMaps: false,
  // The production VPS has one CPU; avoid several prerender workers competing for RAM.
  experimental: { cpus: 1 },
  async headers() {
    return [{ source: '/:path*', headers: [
      { key: 'X-Content-Type-Options', value: 'nosniff' },
      { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
      { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
      ...(process.env.NODE_ENV === 'production' ? [{ key: 'Strict-Transport-Security', value: 'max-age=31536000' }] : []),
      { key: 'Content-Security-Policy', value: "frame-ancestors 'self'; object-src 'none'; base-uri 'self'" },
    ] }];
  },
});
export default nextConfig;

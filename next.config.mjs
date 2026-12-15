/** @type {import('next').NextConfig} */
const nextConfig = {
  outputFileTracingRoot: import.meta.dirname,
  images: {
    formats: ['image/avif', 'image/webp'],
    qualities: [75, 88],
    // Uploaded media is served from /uploads on the same origin.
    remotePatterns: [],
  },
  experimental: {
    serverActions: { bodySizeLimit: '8mb' },
  },
  poweredByHeader: false,

  // The Media page became Journey. Anything already linking to /media — a
  // search result, a shared link — lands on the gallery instead of a 404.
  async redirects() {
    // The page has been called Media and is now called Gallery, but its
    // address has stayed /journey throughout, so both names point at it.
    return [
      { source: '/media', destination: '/journey', permanent: true },
      { source: '/gallery', destination: '/journey', permanent: true },
    ];
  },
};

export default nextConfig;

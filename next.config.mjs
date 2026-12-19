import createNextIntlPlugin from 'next-intl/plugin'

const withNextIntl = createNextIntlPlugin('./src/i18n/request.ts')

/** @type {import('next').NextConfig} */
const nextConfig = {
  // Kyrgyz is temporarily disabled — send old /ky links to the Russian page.
  async redirects() {
    return [
      { source: '/ky', destination: '/ru', permanent: false },
      { source: '/ky/:path*', destination: '/ru/:path*', permanent: false },
    ]
  },
  async rewrites() {
    const backendUrl = process.env.BACKEND_URL || 'http://172.20.10.2:8080'
    return [
      {
        source: '/go-backend/:path*',
        destination: `${backendUrl}/:path*`,
      },
      {
        source: '/uploads/:path*',
        destination: `${backendUrl}/uploads/:path*`,
      },
    ]
  },
  // Картинки уменьшает backend, а не Next.js — почему, см. utils/imageLoader.ts.
  // Те же ширины разрешены в backend/internal/handlers/image_resize.go.
  images: {
    loader: 'custom',
    loaderFile: './src/utils/imageLoader.ts',
    imageSizes: [96, 256, 384],
    deviceSizes: [640, 828, 1200, 1920],
  },
}

export default withNextIntl(nextConfig)

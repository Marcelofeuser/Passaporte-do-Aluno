import type { MetadataRoute } from 'next'

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'Passaporte do Aluno',
    short_name: 'Passaporte',
    description: 'Plataforma escolar que reúne a jornada do aluno em um só lugar.',
    start_url: '/dashboard',
    display: 'standalone',
    background_color: '#f7f8fb',
    theme_color: '#162d4c',
    lang: 'pt-BR',
    icons: [
      { src: '/favicon.svg', sizes: 'any', type: 'image/svg+xml' },
      { src: '/icon-192.png', sizes: '192x192', type: 'image/png' },
      { src: '/icon-512.png', sizes: '512x512', type: 'image/png' },
    ],
  }
}

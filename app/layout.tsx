import type { Metadata, Viewport } from 'next'
import { Geist_Mono, Inter } from 'next/font/google'
import './globals.css'

const inter = Inter({ subsets: ['latin'], variable: '--font-inter' })
const geistMono = Geist_Mono({ subsets: ['latin'], variable: '--font-geist-mono' })

export const metadata: Metadata = {
  title: {
    default: 'Passaporte do Aluno',
    template: '%s · Passaporte do Aluno',
  },
  description: 'Plataforma institucional de gestão escolar, histórico imutável e passaporte educacional.',
  appleWebApp: {
    capable: true,
    statusBarStyle: 'default',
    title: 'Passaporte',
  },
}

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 1,
  themeColor: '#162d4c',
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="pt-BR"
      className={[inter.variable, geistMono.variable, 'bg-background'].join(' ')}
    >
      <body className="min-h-dvh font-sans">{children}</body>
    </html>
  )
}

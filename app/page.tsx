import Link from 'next/link'
import { redirect } from 'next/navigation'
import {
  ArrowRight,
  Award,
  BookOpen,
  Building2,
  CalendarDays,
  CheckCircle2,
  GraduationCap,
  ShieldCheck,
  Sparkles,
  Users,
} from 'lucide-react'
import { Brand } from '@/components/brand'
import { buttonClasses } from '@/components/ui/button'
import { getSession } from '@/lib/session'

const PROFILES = [
  {
    id: 'school',
    label: 'Escola & Coordenação',
    icon: Building2,
    headline: 'Gestão acadêmica unificada e histórico protegido',
    description:
      'Centralize matrículas, turmas, transferências entre escolas, biblioteca, ocorrências e auditoria imutável em um só painel.',
    highlights: [
      'Transferência oficial preservando o histórico anterior intacto',
      'Trilha de auditoria e controle de acesso por perfil (RBAC + 2FA)',
      'Painel de conquistas, frequência, notas e documentos privados',
    ],
  },
  {
    id: 'teacher',
    label: 'Professor',
    icon: BookOpen,
    headline: 'Menos burocracia em sala, mais foco pedagógico',
    description:
      'Registre chamada diária, avaliações, atendimentos e carimbos de conquistas dos seus alunos com agilidade no dia a dia.',
    highlights: [
      'Visão direta das turmas e disciplinas atribuídas',
      'Registro rápido de conquistas com foto ou certificado',
      'Acompanhamento claro da evolução individual de cada estudante',
    ],
  },
  {
    id: 'family',
    label: 'Responsáveis',
    icon: Users,
    headline: 'A vida escolar do seu filho na palma da mão',
    description:
      'Acompanhe a agenda escolar, atendimentos, empréstimos da biblioteca e todas as conquistas em uma linha do tempo imprimível.',
    highlights: [
      'Passaporte de conquistas com filtros por ano e categoria',
      'Exportação em PDF pronta para guardar ou imprimir',
      'Alertas de calendário e devolução da biblioteca',
    ],
  },
  {
    id: 'student',
    label: 'Aluno',
    icon: GraduationCap,
    headline: 'Sua trajetória escolar registrada e valorizada',
    description:
      'Um passaporte educacional que acompanha o estudante ao longo dos anos letivos — mesmo quando muda de escola.',
    highlights: [
      'Carimbos de conquistas acadêmicas, esportivas, culturais e cidadãs',
      'Histórico preservado e contínuo por toda a vida escolar',
      'Agenda, leituras e compromissos organizados em um só lugar',
    ],
  },
] as const

const PASSPORT_STAMPS = [
  { label: 'Olimpíada de Matemática', category: 'Acadêmica', year: '2026' },
  { label: 'Clube de Leitura · 12 livros', category: 'Cultural', year: '2026' },
  { label: 'Monitoria Solidária', category: 'Cidadania', year: '2025' },
] as const

export default async function HomePage() {
  const session = await getSession()
  if (session?.user) redirect('/dashboard')

  return (
    <div className="flex min-h-dvh flex-col bg-background text-foreground">
      <header className="sticky top-0 z-20 border-b border-border/80 bg-background/90 backdrop-blur">
        <div className="mx-auto flex w-full max-w-6xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
          <Brand />
          <nav className="hidden items-center gap-6 text-sm font-medium text-muted-foreground md:flex">
            <a href="#perfis" className="transition-colors hover:text-foreground">
              Para cada perfil
            </a>
            <a href="#passaporte" className="transition-colors hover:text-foreground">
              O Passaporte
            </a>
            <a href="#seguranca" className="transition-colors hover:text-foreground">
              Segurança & Histórico
            </a>
          </nav>
          <Link href="/sign-in" className={buttonClasses('primary', 'sm')}>
            Acessar plataforma
            <ArrowRight className="size-4" aria-hidden="true" />
          </Link>
        </div>
      </header>

      <main className="flex-1">
        {/* Hero */}
        <section className="mx-auto grid w-full max-w-6xl items-center gap-10 px-4 py-12 sm:px-6 lg:grid-cols-12 lg:py-20">
          <div className="flex flex-col gap-5 lg:col-span-7">
            <div className="inline-flex w-fit items-center gap-2 rounded-full border border-border bg-card px-3 py-1 text-xs font-semibold text-primary shadow-xs">
              <Sparkles className="size-3.5 text-accent" aria-hidden="true" />
              Plataforma institucional de jornada escolar
            </div>

            <h1 className="text-4xl font-extrabold tracking-tight text-balance sm:text-5xl">
              Toda a jornada escolar, carimbada em um só passaporte.
            </h1>

            <p className="max-w-xl text-base leading-relaxed text-muted-foreground text-pretty sm:text-lg">
              O <strong className="font-semibold text-foreground">Passaporte do Aluno</strong> conecta escolas,
              coordenação, professores, responsáveis e estudantes — preservando conquistas, documentos e histórico
              escolar de forma contínua e auditável.
            </p>

            <div className="flex flex-col gap-3 pt-1 sm:flex-row sm:items-center">
              <Link href="/sign-in" className={buttonClasses('primary', 'md')}>
                Entrar com conta institucional
                <ArrowRight className="size-4" aria-hidden="true" />
              </Link>
              <a href="#perfis" className={buttonClasses('outline', 'md')}>
                Conhecer os perfis
              </a>
            </div>

            <p className="text-xs text-muted-foreground">
              Acesso exclusivo para instituições cadastradas. Solicite suas credenciais à secretaria da sua escola.
            </p>
          </div>

          {/* Cartão visual do Passaporte */}
          <div id="passaporte" className="lg:col-span-5">
            <div className="overflow-hidden rounded-2xl border border-primary/20 bg-primary text-primary-foreground shadow-xl">
              <div className="passport-guilloche border-b border-primary-foreground/15 px-6 py-5">
                <div className="flex items-center justify-between gap-3">
                  <span className="font-mono text-[11px] font-semibold tracking-widest text-primary-foreground/75 uppercase">
                    Passaporte Educacional
                  </span>
                  <span className="rounded-md border border-accent/60 bg-accent/20 px-2 py-0.5 font-mono text-[11px] font-bold tracking-wider text-accent uppercase">
                    Ativo · 2026
                  </span>
                </div>
                <div className="mt-4 flex items-center gap-4">
                  <div className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-primary-foreground/15 text-lg font-extrabold">
                    MA
                  </div>
                  <div className="min-w-0">
                    <p className="truncate text-lg font-bold">Marina Andrade</p>
                    <p className="truncate text-xs text-primary-foreground/75">
                      7º Ano B · Colégio Horizonte
                    </p>
                  </div>
                </div>
              </div>

              <div className="space-y-4 bg-card p-6 text-card-foreground">
                <div className="grid grid-cols-3 gap-2 text-center">
                  <div className="rounded-xl border border-border bg-secondary/40 px-2 py-2.5">
                    <p className="text-lg font-extrabold text-primary">98%</p>
                    <p className="text-[11px] text-muted-foreground">Frequência</p>
                  </div>
                  <div className="rounded-xl border border-border bg-secondary/40 px-2 py-2.5">
                    <p className="text-lg font-extrabold text-primary">14</p>
                    <p className="text-[11px] text-muted-foreground">Conquistas</p>
                  </div>
                  <div className="rounded-xl border border-border bg-secondary/40 px-2 py-2.5">
                    <p className="text-lg font-extrabold text-primary">PDF</p>
                    <p className="text-[11px] text-muted-foreground">Imprimível</p>
                  </div>
                </div>

                <div>
                  <p className="mb-2 flex items-center gap-1.5 text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                    <Award className="size-3.5 text-accent" aria-hidden="true" />
                    Carimbos recentes
                  </p>
                  <ul className="space-y-2">
                    {PASSPORT_STAMPS.map((stamp) => (
                      <li
                        key={stamp.label}
                        className="flex items-center justify-between gap-2 rounded-lg border border-border/80 bg-background px-3 py-2 text-sm"
                      >
                        <div className="min-w-0">
                          <p className="truncate font-semibold">{stamp.label}</p>
                          <p className="text-xs text-muted-foreground">{stamp.category}</p>
                        </div>
                        <span className="shrink-0 rounded-md bg-secondary px-2 py-0.5 font-mono text-xs font-semibold text-secondary-foreground">
                          {stamp.year}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Proposta de valor por perfil */}
        <section id="perfis" className="border-t border-border bg-card/60 py-14 sm:py-20">
          <div className="mx-auto w-full max-w-6xl px-4 sm:px-6">
            <div className="max-w-2xl">
              <p className="text-xs font-bold tracking-widest text-primary uppercase">
                Um acesso certo para cada papel
              </p>
              <h2 className="mt-2 text-3xl font-extrabold tracking-tight text-balance">
                Feito para toda a comunidade escolar trabalhar em sintonia.
              </h2>
              <p className="mt-3 text-muted-foreground text-pretty">
                Cada perfil vê exatamente o que precisa — com isolamento por escola, privacidade de arquivos e
                permissões auditadas.
              </p>
            </div>

            <div className="mt-10 grid gap-5 md:grid-cols-2">
              {PROFILES.map((profile) => {
                const Icon = profile.icon
                return (
                  <article
                    key={profile.id}
                    className="flex flex-col justify-between rounded-2xl border border-border bg-card p-6 shadow-xs"
                  >
                    <div>
                      <div className="flex items-center gap-3">
                        <span className="flex size-10 items-center justify-center rounded-xl bg-primary/10 text-primary">
                          <Icon className="size-5" aria-hidden="true" />
                        </span>
                        <span className="text-xs font-bold tracking-wider text-primary uppercase">
                          {profile.label}
                        </span>
                      </div>
                      <h3 className="mt-4 text-xl font-bold tracking-tight">{profile.headline}</h3>
                      <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{profile.description}</p>
                    </div>

                    <ul className="mt-5 space-y-2 border-t border-border pt-4">
                      {profile.highlights.map((item) => (
                        <li key={item} className="flex items-start gap-2 text-sm">
                          <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden="true" />
                          <span>{item}</span>
                        </li>
                      ))}
                    </ul>
                  </article>
                )
              })}
            </div>
          </div>
        </section>

        {/* Pilares de segurança e continuidade */}
        <section id="seguranca" className="mx-auto w-full max-w-6xl px-4 py-14 sm:px-6 sm:py-20">
          <div className="grid gap-6 rounded-2xl border border-border bg-card p-6 sm:p-8 lg:grid-cols-3">
            <div className="flex flex-col gap-2">
              <ShieldCheck className="size-6 text-primary" aria-hidden="true" />
              <h3 className="text-base font-bold">Histórico escolar imutável</h3>
              <p className="text-sm leading-relaxed text-muted-foreground">
                Após uma transferência entre instituições, os registros anteriores são protegidos diretamente no banco
                de dados contra alterações retroativas.
              </p>
            </div>
            <div className="flex flex-col gap-2">
              <Award className="size-6 text-primary" aria-hidden="true" />
              <h3 className="text-base font-bold">Conquistas com evidências privadas</h3>
              <p className="text-sm leading-relaxed text-muted-foreground">
                Fotos, certificados e documentos ficam em armazenamento privado e só são entregues a usuários
                autorizados da escola ou família.
              </p>
            </div>
            <div className="flex flex-col gap-2">
              <CalendarDays className="size-6 text-primary" aria-hidden="true" />
              <h3 className="text-base font-bold">Rotina escolar acompanhada</h3>
              <p className="text-sm leading-relaxed text-muted-foreground">
                Agenda letiva, biblioteca com alertas automáticos, atendimentos pedagógicos e frequência reunidos em
                um fluxo único.
              </p>
            </div>
          </div>

          <div className="mt-10 flex flex-col items-start justify-between gap-4 rounded-2xl bg-primary px-6 py-8 text-primary-foreground sm:flex-row sm:items-center sm:px-8">
            <div>
              <h2 className="text-2xl font-extrabold tracking-tight">Já possui acesso pela sua escola?</h2>
              <p className="mt-1 text-sm text-primary-foreground/80">
                Entre com seu e-mail institucional ou de responsável para abrir o painel.
              </p>
            </div>
            <Link
              href="/sign-in"
              className="inline-flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-lg bg-accent px-6 text-sm font-bold text-accent-foreground transition-opacity hover:opacity-90"
            >
              Entrar agora
              <ArrowRight className="size-4" aria-hidden="true" />
            </Link>
          </div>
        </section>
      </main>

      <footer className="border-t border-border py-6">
        <div className="mx-auto flex w-full max-w-6xl flex-col items-center justify-between gap-3 px-4 text-xs text-muted-foreground sm:flex-row sm:px-6">
          <p>© {new Date().getFullYear()} Passaporte do Aluno. Todos os direitos reservados.</p>
          <p>Suporte institucional: suporte@passaportedoaluno.com</p>
        </div>
      </footer>
    </div>
  )
}

# Passaporte do Aluno

Plataforma escolar para acompanhar toda a jornada do aluno, conectando escolas, equipes pedagógicas, responsáveis e estudantes com histórico escolar imutável e passaporte de conquistas.

## Áreas do produto

- **Escola:** dashboard executivo, estudantes, turmas, matrículas, transferências entre escolas, frequência, notas, passaporte de conquistas, carteirinha QR Code, portaria NFC/facial, mural de avisos, documentos com autenticidade, assistente pedagógico com IA (Gemini), relatórios CSV/PDF, biblioteca, calendário, atendimentos, ocorrências, professores, disciplinas e anos letivos.
- **Família e Aluno:** painel consolidado, passaporte QR Code, conquistas (timeline, filtros e PDF), boletim, histórico, documentos, agenda, atendimentos, biblioteca, acessos e assistente FAQ.
- **Administração:** gestão de escolas, auditoria imutável e segurança reforçada (2FA/TOTP).

## Tecnologias (Vercel + Neon)

- **Aplicação:** Next.js 16 (App Router) e React 19 hospedados na **Vercel**
- **Interface:** TypeScript e Tailwind CSS 4
- **Autenticação:** Better Auth (com plugin 2FA/TOTP)
- **Banco de dados:** **Neon PostgreSQL** com Drizzle ORM (`lib/db/schema.ts` e migrações `0001`–`0020` em `migrations/`)
- **Arquivos privados:** **Vercel Blob** (`@vercel/blob`, com fallback local em `.storage/` no dev)
- **Rotinas agendadas:** **Vercel Cron** (`vercel.json`) protegidos por `CRON_SECRET`
- **IA pedagógica:** **Gemini API** (`AI_API_KEY`)

## Desenvolvimento local

Requer Node.js 22+ e `pnpm`.

```bash
pnpm install
cp .env.example .env.local
pnpm db:migrate
pnpm dev
```

Configure `DATABASE_URL` (Neon) e `BETTER_AUTH_SECRET` antes de iniciar.

## Deploy na Vercel + Neon

1. Crie o projeto na **Vercel** importando `Marcelofeuser/Passaporte-do-Aluno` (branch `main`).
2. Conecte o banco **Neon PostgreSQL** definindo `DATABASE_URL` (use a URL `-pooler` com `sslmode=require`) e execute `pnpm db:migrate` para garantir que todas as migrations (`0001`–`0020`) estejam aplicadas.
3. Ative o **Vercel Blob** na aba *Storage* (gera `BLOB_READ_WRITE_TOKEN` automaticamente).
4. Configure `BETTER_AUTH_SECRET`, `CRON_SECRET`, `AI_API_KEY` (Gemini API) e, se usar domínio próprio, `BETTER_AUTH_URL`.
5. O arquivo `vercel.json` agenda automaticamente os dois crons diários (`/api/cron/library-alerts` e `/api/cron/calendar-alerts`).

## Verificações

```bash
pnpm typecheck
pnpm build
```

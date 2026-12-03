# Passaporte do Aluno

Plataforma escolar para acompanhar toda a jornada do aluno, conectando escolas, equipes pedagógicas, responsáveis e estudantes com histórico escolar imutável e passaporte de conquistas.

## Áreas do produto

- **Escola:** estudantes, turmas, matrículas, transferências entre escolas, frequência, notas, passaporte de conquistas, biblioteca, calendário, atendimentos, ocorrências, professores, disciplinas e anos letivos.
- **Família e Aluno:** passaporte de conquistas (com timeline, filtros e impressão em PDF), agenda, atendimentos e biblioteca.
- **Administração:** gestão de escolas, auditoria imutável e segurança reforçada (2FA/TOTP).

## Tecnologias (100% Railway)

- **Aplicação:** Next.js 16 (App Router, `output: 'standalone'`) e React 19
- **Interface:** TypeScript e Tailwind CSS 4
- **Autenticação:** Better Auth (com plugin 2FA/TOTP)
- **Banco de dados:** Railway PostgreSQL com Drizzle ORM (`lib/db/schema.ts` e migrações em `migrations/`)
- **Arquivos privados:** Railway Storage Bucket (S3 via `@aws-sdk/client-s3`) ou Railway Volume
- **Rotinas agendadas:** Railway Cron Jobs protegidos por `CRON_SECRET`
- **IA pedagógica:** Gemini API (`AI_API_KEY`)

## Desenvolvimento local

Requer Node.js compatível com Next.js 16 e `pnpm`.

```bash
pnpm install
cp .env.example .env.local
pnpm dev
```

Configure `DATABASE_URL` e `BETTER_AUTH_SECRET` antes de iniciar. Sem `STORAGE_BUCKET` configurado, os uploads privados são gravados localmente em `.storage/` (ou no diretório definido em `STORAGE_DIR` / `RAILWAY_VOLUME_MOUNT_PATH`).

## Deploy no Railway

1. Provisione o serviço **PostgreSQL** no Railway, vincule `DATABASE_URL` ao serviço web (a rede interna `*.railway.internal` é detectada automaticamente sem exigir SSL) e rode `pnpm db:migrate` (ou configure como *Pre-Deploy Command* no Railway) para aplicar as migrations `0008`–`0020` de forma idempotente.
2. Configure **Railway Storage Bucket** (`STORAGE_BUCKET`, `STORAGE_ENDPOINT`, `STORAGE_ACCESS_KEY_ID`, `STORAGE_SECRET_ACCESS_KEY`) ou anexe um **Railway Volume** definindo `STORAGE_DIR`.
3. Defina `BETTER_AUTH_SECRET`, `CRON_SECRET`, `AI_API_KEY` (Gemini API) e, se usar domínio próprio, `BETTER_AUTH_URL`.
4. O arquivo `railway.json` configura o build standalone (`pnpm build:railway`), o start (`pnpm start:railway`) e o healthcheck em `/api/health`.
5. Configure dois **Railway Cron Jobs** autenticados com `Authorization: Bearer $CRON_SECRET`:
   - `GET /api/cron/library-alerts` (`0 10 * * *`)
   - `GET /api/cron/calendar-alerts` (`0 11 * * *`)

## Verificações

```bash
pnpm typecheck
pnpm build
```

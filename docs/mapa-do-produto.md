# Passaporte do Aluno — Mapa de Funcionalidades e Estrutura do Projeto

Documento de referência da plataforma **Passaporte do Aluno** (`Marcelofeuser/Passaporte-do-Aluno`), consolidando todas as funcionalidades em produção na `main`, a arquitetura 100% Railway, o mapa completo de rotas (60 rotas), Server Actions, bibliotecas e migrações de banco de dados.

---

## 1. Visão Geral da Arquitetura (100% Railway)

```mermaid
flowchart LR
  User["Browser / Mobile\n(Escola · Professor · Família · Aluno)"] --> Next["Next.js 16 (App Router · Standalone)\nRailway Web Service"]
  Next --> Auth["Better Auth + 2FA/TOTP\n(lib/auth.ts)"]
  Next --> PG["Railway PostgreSQL\n(Drizzle ORM · lib/db)"]
  Next --> S3["Railway Storage Bucket (S3)\nou Railway Volume\n(lib/storage.ts)"]
  Next --> Gemini["Gemini API\n(AI_API_KEY · lib/ai/insights.ts)"]
  Cron["Railway Cron Jobs\n(CRON_SECRET)"] --> Next
  Gate["Catraca / Portaria NFC & Facial"] -->|"POST /api/access/webhook"| Next
```

- **Stack:** Next.js 16 (App Router, `output: 'standalone'`), React 19, TypeScript, Tailwind CSS 4, Drizzle ORM, `pg`, Better Auth (com 2FA/TOTP), `@aws-sdk/client-s3`, `qrcode`.
- **Infraestrutura:** 100% Railway (Web Service + PostgreSQL + Storage Bucket S3 ou Volume + Cron Jobs), zero dependências de Vercel, Neon, Supabase ou Lovable.
- **Healthcheck:** `GET /api/health` (valida conectividade com `SELECT 1` no PostgreSQL).
- **IA Pedagógica:** Gemini API (`AI_API_KEY` + `AI_MODEL=gemini-2.5-flash`) com fallback determinístico automático quando a chave não está definida.

---

## 2. Funcionalidades do Aplicativo

### 2.1 Identidade, Histórico & Passaporte do Aluno
- **Passaporte de Conquistas** (`/school/achievements`, `/family/achievements`, `/family/achievements/print`):
  - Registro *append-only* (imutável) de conquistas acadêmicas, esportivas, culturais e cidadãs.
  - Upload privado de evidências (imagens e PDFs), linha do tempo com filtros por ano/categoria, resumo estatístico e impressão em PDF.
- **Carteirinha Digital com QR Code** (`/school/passport`, `/family/passport`, `/school/passport/verify`):
  - Emissão de QR Code único (token de 192 bits), ativação/revogação da carteirinha e validação em tempo real com trilha de auditoria.
- **Transferência entre Escolas com Histórico Imutável** (`/school/transfers`):
  - O passaporte acompanha o aluno entre instituições; gatilhos SQL no PostgreSQL bloqueiam alterações retroativas feitas pela escola anterior.

### 2.2 Área da Escola & Coordenação (`/school`)
- **Dashboard Executivo** (`/school/dashboard`): indicadores consolidados de alunos, frequência, médias e alunos em risco.
- **Gestão Acadêmica:** Alunos (`/school/students`), Matrículas (`/school/enrollments`), Turmas (`/school/classes`), Professores (`/school/teachers`), Disciplinas (`/school/subjects`) e Anos Letivos (`/school/years`).
- **Diário, Notas e Frequência:**
  - **Diário e Notas** (`/school/grades`): avaliações, lançamento de notas, cálculo de médias e status (aprovado, recuperação, reprovado).
  - **Chamada e Frequência** (`/school/attendance`): presenças, faltas, atrasos, saídas antecipadas e alertas automáticos de limite de faltas.
- **Portaria e Controle de Acesso** (`/school/access`, `POST /api/access/webhook`):
  - Cadastro de dispositivos/catracas, credenciais NFC e biometria facial (com consentimento) e log em tempo real de entradas e saídas.
- **Comunicação e Mural de Avisos** (`/school/communication`):
  - Avisos gerais ou por turma, níveis de prioridade (`NORMAL`, `IMPORTANT`, `URGENT`) e confirmação de leitura pelas famílias.
- **Ocorrências Disciplinares** (`/school/occurrences`):
  - Tipos configuráveis, gravidade, histórico de acompanhamento e visibilidade opcional à família.
- **Biblioteca Escolar** (`/school/library`):
  - Acervo de livros, exemplares, empréstimos, devoluções e alertas diários automáticos via Cron.
- **Calendário, Agenda e Atendimentos** (`/school/calendar`, `/school/appointments`):
  - Dias letivos, eventos, provas, trabalhos e horários de atendimento para responsáveis.
- **Documentos e Declarações Oficiais** (`/school/documents`, `/verify/document`):
  - Emissão de Declaração de Matrícula, Comprovante de Frequência e Histórico Parcial com snapshot imutável e validação pública por código de autenticidade.
- **Assistente Pedagógico com IA (Gemini)** (`/school/ai`):
  - Detecção de risco pedagógico (notas + frequência + queda entre bimestres), sugestões de intervenção e geração de resumo executivo da turma para reunião de pais.
- **Relatórios e Exportações** (`/school/reports`):
  - Exportações auditadas em CSV e PDF imprimível (matrículas, notas consolidadas e assiduidade).
- **Usuários e Configurações** (`/school/users`, `/school/settings`):
  - Provisionamento institucional de contas por perfil e personalização da escola (dados e logotipo privado).

### 2.3 Área do Professor
- Acesso segmentado às suas turmas e disciplinas para lançar chamada, notas, ocorrências, atendimentos, avisos no mural e conquistas dos alunos vinculados.

### 2.4 Área da Família e do Aluno (`/family`)
- **Painel Consolidado** (`/family`, `/family/acompanhamento`): visão geral dos dependentes, frequência, notas, ocorrências, próximos eventos e mural de avisos com confirmação de leitura.
- **Passaporte Digital** (`/family/passport`): carteirinha com QR Code.
- **Conquistas** (`/family/achievements`, `/family/achievements/print`): linha do tempo filtrável e versão imprimível em PDF.
- **Boletim e Histórico Escolar** (`/family/report-card`, `/family/history`, `/print/report-card/[studentId]`): consulta e impressão.
- **Documentos** (`/family/documents`): emissão e impressão de declarações oficiais.
- **Agenda e Atendimentos** (`/family/agenda`, `/family/appointments`): provas, trabalhos, eventos e agendamento com a escola.
- **Biblioteca** (`/family/library`): empréstimos ativos e prazos de devolução.
- **Portaria / Acessos** (`/family/access`): histórico de entradas e saídas.
- **Assistente da Família (FAQ Inteligente)** (`/family/assistant`): respostas rápidas com dados reais do aluno (calendário, notas, biblioteca, portaria e matrícula).

### 2.5 Administração, Segurança & Multi-tenant
- **Isolamento multi-escola:** todas as consultas, ações e arquivos privados (`/api/files`) validam `school_id` e vínculo do usuário.
- **RBAC (7 perfis):** `SUPER_ADMIN`, `SCHOOL_ADMIN`, `COORDINATOR`, `TEACHER`, `LIBRARIAN`, `PARENT`, `STUDENT`.
- **Segurança:** cadastro público desabilitado, 2FA/TOTP obrigatório para Super Admin, bootstrap protegido (`/api/admin/super-admin-bootstrap`) e auditoria imutável (`/audit`).

---

## 3. Mapa Estrutural do Projeto

```text
Passaporte-do-Aluno/
├── .env.example                          # Variáveis 100% Railway + Gemini API (AI_API_KEY)
├── railway.json                          # Build standalone, start e healthcheck (/api/health)
├── next.config.ts                        # output: 'standalone' + headers de segurança
├── package.json                          # Scripts dev/build/build:railway/start:railway/typecheck
├── docs/
│   ├── mapa-do-produto.md                # Este documento (funcionalidades + mapa estrutural)
│   └── protecao-historico-escolar.md     # Regras de imutabilidade, transferências e 2FA
├── migrations/                           # Migrações SQL sequenciais (PostgreSQL)
│   ├── 0008_library.sql                  # Biblioteca e empréstimos
│   ├── 0009_calendar.sql                 # Calendário escolar e atendimentos
│   ├── 0010_enrollments.sql              # Matrículas e rematrículas
│   ├── 0011_student_attendance.sql       # Frequência diária
│   ├── 0012_student_passport.sql         # Passaporte do aluno e transferências
│   ├── 0013_student_history_immutability.sql  # Gatilhos SQL de imutabilidade do histórico
│   ├── 0014_super_admin_and_authenticator_security.sql # Blindagem Super Admin + TOTP
│   ├── 0015_student_achievements.sql     # Passaporte de conquistas (append-only)
│   ├── 0016_communication.sql            # Mural de avisos e confirmação de leitura
│   ├── 0017_access_control.sql           # Portaria (dispositivos, NFC/facial, logs)
│   ├── 0018_passport_qr_validation.sql   # Token QR da carteirinha e log de validações
│   ├── 0019_school_events.sql            # Agenda de provas, trabalhos e eventos
│   └── 0020_issued_documents.sql         # Documentos oficiais e códigos de autenticidade
├── scripts/security/
│   ├── history-schema-fixture.sql        # Fixture de teste de CI para histórico imutável
│   └── history-write-guards.sql          # Testes SQL automatizados dos gatilhos de proteção
├── app/
│   ├── page.tsx                          # Landing Page institucional (cartão + perfis)
│   ├── layout.tsx / globals.css / manifest.ts
│   ├── (auth)/                           # Autenticação e segurança
│   │   ├── sign-in/ · sign-up/ · forgot-password/ · reset-password/
│   │   ├── two-factor/                   # Verificação TOTP
│   │   └── account/security-setup/       # Troca obrigatória de senha + ativação 2FA
│   ├── (app)/                            # Área autenticada
│   │   ├── dashboard/ · notifications/ · profile/ · audit/
│   │   ├── admin/schools/                # Gestão global de escolas (SUPER_ADMIN)
│   │   ├── school/                       # Portal da Escola & Coordenação
│   │   │   ├── dashboard/                # Dashboard Executivo
│   │   │   ├── students/ · enrollments/ · transfers/
│   │   │   ├── classes/ · teachers/ · subjects/ · years/
│   │   │   ├── grades/ · attendance/ · occurrences/
│   │   │   ├── achievements/ · passport/ · documents/
│   │   │   ├── access/ · communication/ · calendar/ · appointments/ · library/
│   │   │   ├── ai/ · reports/ · users/ · settings/
│   │   └── family/                       # Portal da Família e do Aluno
│   │       ├── page.tsx                  # Painel consolidado + mural
│   │       ├── acompanhamento/ · passport/ · achievements/ (com print/)
│   │       ├── report-card/ · history/ · documents/
│   │       ├── agenda/ · appointments/ · library/ · access/ · assistant/
│   ├── print/                            # Views dedicadas para impressão / PDF
│   │   ├── document/[documentId]/
│   │   ├── report-card/[studentId]/
│   │   └── report/[report]/
│   ├── verify/document/                  # Validação pública de declarações escolares
│   ├── actions/                          # Server Actions (25 módulos por domínio)
│   │   ├── academic.ts · access.ts · account.ts · achievements.ts · ai.ts
│   │   ├── attendance.ts · calendar.ts · communication.ts · documents.ts
│   │   ├── document-verify.ts · enrollment.ts · family-faq.ts · grades.ts
│   │   ├── library.ts · occurrences.ts · passport.ts · passport-verify.ts
│   │   ├── reports.ts · school-events.ts · school-settings.ts · schools.ts
│   │   └── security.ts · students.ts · student-transfers.ts · users.ts
│   └── api/                              # Route Handlers REST
│       ├── health/route.ts               # Healthcheck Railway (SELECT 1)
│       ├── auth/[...all]/route.ts        # Better Auth handler
│       ├── files/route.ts                # Entrega autenticada de arquivos privados
│       ├── access/webhook/route.ts       # Webhook de portaria (NFC/Facial)
│       ├── admin/super-admin-bootstrap/route.ts # Bootstrap seguro de Super Admin
│       └── cron/
│           ├── library-alerts/route.ts   # Railway Cron: alertas da biblioteca
│           └── calendar-alerts/route.ts  # Railway Cron: alertas do calendário
├── components/
│   ├── brand.tsx                         # Identidade visual
│   ├── ui/                               # Primitivos (button, card, field)
│   ├── shell/                            # Navegação (app-nav, context-switcher, sign-out)
│   ├── auth/                             # Formulários de login, 2FA e recuperação
│   ├── admin/                            # Formulário de criação/gestão de escolas
│   ├── profile/                          # Formulários de perfil
│   └── school/                           # Componentes de domínio (passaporte, conquistas, chamada, etc.)
└── lib/
    ├── db/                               # index.ts (Pool pg/Railway) + schema.ts (Drizzle)
    ├── auth.ts / auth-client.ts / session.ts / rbac.ts / super-admin.ts
    ├── storage.ts                        # S3 (Railway Storage Bucket) + Railway Volume
    ├── ai/                               # insights.ts (Gemini API), pedagogy.ts, faq-topics.ts
    ├── navigation.ts / audit.ts / logger.ts / validation.ts / utils.ts
    └── *-queries.ts e domínios           # achievements, agenda, attendance, calendar, communication,
                                          # dashboard, documents, grades, library, occurrences,
                                          # report-card, reports, school-events, student-passport
```

---

## 4. Variáveis de Ambiente no Railway

| Variável | Obrigatória | Descrição |
|---|---|---|
| `DATABASE_URL` | Sim | Conexão Railway PostgreSQL (`*.railway.internal` detectada sem forçar SSL) |
| `BETTER_AUTH_SECRET` | Sim | Segredo de sessão (`openssl rand -base64 32`) |
| `BETTER_AUTH_URL` | Opcional | Domínio canônico (fallback automático para `RAILWAY_PUBLIC_DOMAIN`) |
| `TRUSTED_ORIGINS` | Opcional | Origens extras separadas por vírgula |
| `STORAGE_BUCKET`, `STORAGE_ENDPOINT`, `STORAGE_ACCESS_KEY_ID`, `STORAGE_SECRET_ACCESS_KEY` | Opcional | Railway Storage Bucket S3 (também aceita `BUCKET`, `ENDPOINT`, `ACCESS_KEY_ID`, `SECRET_ACCESS_KEY`) |
| `STORAGE_DIR` | Opcional | Caminho do Railway Volume (usado quando S3 não está configurado) |
| `CRON_SECRET` | Sim (prod) | Token Bearer para `/api/cron/library-alerts` e `/api/cron/calendar-alerts` |
| `AI_API_KEY` | Opcional | Chave da **Gemini API** (ativa IA no `/school/ai`; sem ela usa fallback determinístico) |
| `AI_MODEL` | Opcional | Modelo Gemini (padrão: `gemini-2.5-flash`) |

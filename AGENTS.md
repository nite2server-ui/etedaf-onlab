# AGENTS.md

Este documento define as diretrizes permanentes de engenharia, segurança e qualidade para qualquer agente ou modelo de IA trabalhando neste repositório.

---

## 1. Visão Geral da Arquitetura

O repositório segue uma arquitetura cliente-servidor desacoplada:

* `Reservas-ETEDAF-API-main/` — **Backend (API REST)** em Node.js + Express em camadas (`routes/`, `middleware/`, `validators/`, `controllers/`, `services/`, `repositories/`), persistência em Turso (`@libsql/client`), autenticação via JWT em cookies `httpOnly`, validação com Zod, rate limiting, logs estruturados com Pino, envio de e-mails transacionais via Resend e monitoramento com Sentry (`instrument.js`). Expõe rotas de autenticação (`/api/auth`), usuários (`/api/users`), salas (`/api/salas`), reservas de salas (`/api/class_reservations`), equipamentos (`/api/equipments`) e reservas de equipamentos (`/api/equipment_reservations`).
* `Reservas-ETEDAF-main/` — **Frontend Web e App Android** em Angular 22 (builder `application`/esbuild, TypeScript 6) + Ionic 9 + Capacitor 9, consumindo exclusivamente a API REST com envio de credenciais por cookie (`withCredentials: true`) e preservando a identidade visual retrô definida para o projeto. Hospeda o **Portal da Comunidade ETEDAF** na raiz web (`/`, iniciativa independente sem vínculo oficial/institucional com órgãos públicos, conforme diretrizes da Play Store, com 2 caixas paralelas: **On Lab** `/onlab/login` e **TAG** `https://tag.etedaf.com.br`) e todo o sistema **On Lab** sob `/onlab/*` (salas, equipamentos, minhas reservas, agendamentos e gestão).
* **Repositórios independentes no futuro:** `Reservas-ETEDAF-API-main/` e `Reservas-ETEDAF-main/` podem ser publicados em repositórios separados; portanto, seus arquivos de documentação individuais (`README.md`, `etedaf-api.md`, `etedaf-frontend.md`) devem permanecer atualizados e autocontidos.
* **Por que `/onlab/` (subpath) e não subdomínio:** a opção pelo subpath `/onlab/*` dentro do mesmo app Angular da raiz `/` (em vez de um subdomínio separado para o On Lab) foi uma decisão intencional para: (1) simplificar o acesso para os professores, (2) manter a mesma origem (`https://www.etedaf.com.br`) para cookies `httpOnly` e CORS, (3) usar um único deploy na Vercel e (4) evitar alterações complexas no app Android (Capacitor). Já o **TAG** (`https://tag.etedaf.com.br`) é um **projeto separado** da comunidade escolar (`NITE2SERVER/TAG-Tecnologia-de-Acesso-e-Gest-o`), acessado pela 2ª caixa paralela do portal `/` na mesma aba.
* **Raiz do repositório** — automação compartilhada de qualidade (`.editorconfig`, Prettier, Husky, `lint-staged`, Commitlint, Dependabot e pipeline unificado de CI com Gitleaks, lint, testes, build e Playwright + `axe-core`).
* **Histórico de decisões técnicas:** consulte [`CHANGELOG_DECISOES.md`](CHANGELOG_DECISOES.md) para entender o contexto, os riscos evitados e o motivo de cada correção estrutural antes de alterar guards, CORS, repositórios de slots ou textos do portal.

---

## 2. Forma de Trabalho Esperada

Ao executar qualquer tarefa:

1. Compreenda o objetivo e verifique o impacto em autenticação, autorização, dados e contratos entre frontend e backend.
2. Implemente o menor recorte necessário para resolver o problema sem introduzir regressões.
3. Escreva ou atualize testes proporcionais à mudança.
4. Execute lint, formatação, testes e build relevantes antes de concluir.
5. Utilize mensagens de commit no padrão **Conventional Commits** (validado pelo Commitlint).
6. Mantenha a documentação coerente quando houver mudança arquitetural ou de contrato.

---

## 3. Regras Obrigatórias

### Segurança e Autenticação
* Nunca exponha segredos, senhas, hashes, tokens, cookies ou payloads sensíveis em logs (utilize o logger Pino com `redact`), respostas de erro ou arquivos versionados.
* Nunca retorne `password` ou campos sensíveis em respostas da API; utilize os serializadores seguros do backend.
* Não armazene `access_token` ou `refresh_token` em `localStorage` ou `sessionStorage` no frontend; preserve o modelo de sessão baseado em cookies `httpOnly` com `withCredentials: true`.
* Toda rota administrativa deve exigir autenticação (`authenticate`) e verificação de papel (`adminOnly`) no backend, e proteção equivalente (`AuthGuard` + `AdminGuard`) no frontend.
* Nunca permita que um administrador altere o próprio papel, que o número de administradores aprovados fique abaixo de **2**, nem que a **administradora principal (`is_owner = 1`)** tenha seu papel de admin removido ou seja excluída por qualquer outro administrador (bloqueio `403` no backend e botão desabilitado na UI).
* Operações de criação e edição de reservas de salas e equipamentos devem validar conflitos de horário no backend (em transação atômica via `reservation_slots` / `equipment_reservation_slots`); edição e exclusão devem validar que o solicitante é o dono do recurso ou administrador.
* Em reservas de equipamentos, permita reservar apenas projetor, apenas caixa de som ou ambos (nunca nenhum item), bloqueie equipamentos em manutenção (`active !== 1`) e valide o tipo correto (`projector` vs. `speaker`).
* Valide payloads de entrada com schemas Zod e sanitize/escape dados de usuário antes de interpolá-los em templates HTML (como e-mails transacionais).
* Nunca quebre os fluxos essenciais: portal `/` (web) e entrada direta no app Android, login, logout, renovação de sessão, recuperação/redefinição de senha (token de uso único e redirect legado preservando `?token=`), links públicos exigidos pela Play Store (`/privacidade` e `/exclusao`), aprovação/rejeição de cadastros, alteração de papel, gestão de salas, gestão de equipamentos e reservas (salas e equipamentos).

### Qualidade, UX e Verificação
* Não deixe o repositório com lint, formatação, testes ou build quebrados.
* **Ambiente Node.js:** o projeto exige **Node.js 24**.
* **CORS vs. subpath `/onlab`:** mantenha `FRONTEND_URL` contendo **apenas a origem pura** (ex.: `https://www.etedaf.com.br`, sem `/onlab`) para não quebrar CORS, e use `FRONTEND_APP_PATH=/onlab` para compor os links de e-mail (`onlabUrl`). Preserve `normalizeOrigin()` e `parseAllowedOrigins()` em `config/appConfig.js` (que aceita múltiplas origens via `ALLOWED_ORIGINS` e inclui automaticamente a contraparte sem `www.` quando `FRONTEND_URL` usa `www.`).
* **Roteamento Web vs. Android:** mantenha `<base href="/" />` no `src/index.html`, `PortalGuard` na rota `/` (no app nativo via `Capacitor.isNativePlatform()`, pula o portal e redireciona para `/onlab/home` se autenticado ou `/onlab/login`, com `timeout(2500)` para não travar durante cold start da API), verificação silenciosa e **não-bloqueante** de sessão no `ngOnInit` de `LoginPage`, `RedirectFunction` (`redirectPreservingQuery`) no redirect legado de `/reset-password` para preservar `?token=...`, `start_url: "/onlab/login"` em `src/manifest.webmanifest` e rewrite SPA em `vercel.json`.
* **Comunicação institucional vs. Play Store:** preserve o aviso claro no portal `/` e em `/onlab/login` informando que se trata de iniciativa independente da comunidade escolar, sem vínculo oficial/institucional com órgãos públicos.
* **UX de Reserva de Equipamentos:** após selecionar uma data em `/onlab/reserva-equipamentos`, os 3 botões (`Escolher aulas`, `Cancelar reservas`, `Agendamentos efetuados`) devem permanecer **sempre visíveis**; `Escolher aulas` e `Cancelar reservas` abrem modais (`ModalController`) e `Agendamentos efetuados` exibe/oculta a tabela diária abaixo.
* No frontend (Ionic 9 + Angular 22 + TypeScript 6), importe `IonicModule` e controllers do entry point `@ionic/angular/lazy` enquanto o app utilizar NgModules, mantenha o mapeamento `paths` (`src/*`) no `tsconfig.json` (em vez do `baseUrl` depreciado) e preserve a configuração flat do ESLint (`eslint.config.mjs`).
* Utilize `NotificationService` (`IonToast` / `IonAlert`) no frontend em vez de `window.alert()` nativo.
* Antes de alterar políticas de CORS, CSP, cookies ou sessão, valide a compatibilidade entre ambiente local, produção web e WebView Android (Capacitor).
* Não execute alterações estruturais no banco **Turso** sem planejamento e aprovação humana explícita.
* **Ordem de entrega mobile (Android Studio):** a compilação nativa, testes no Android Studio e geração de `.aab` para a Play Store são a **última etapa** do projeto — só devem ser executados depois que todo o sistema (Frontend Web + API + banco Turso) estiver testado e funcionando conforme o esperado.

---

## 4. Áreas Sensíveis

Trate alterações nos seguintes módulos com cautela redobrada e validação explícita:

* **Backend:** `server.js`, `instrument.js`, `config/appConfig.js`, `db/schema.sql`, `db/migrate.js`, `db/seed.js`, `middleware/authMiddleware.js`, `middleware/rateLimiters.js`, `validators/schemas.js`, `services/tokenService.js`, `services/emailService.js`, `repositories/`, `routes/equipmentsRoutes.js`, `routes/equipmentReservationsRoutes.js`, `controllers/authController.js`, `controllers/userController.js`, `controllers/class_reservationsController.js`, `controllers/classController.js`, `controllers/equipmentController.js`, `controllers/equipmentReservationController.js`.
* **Frontend:** `src/main.ts`, `src/app/app.module.ts`, `src/app/app-routing.module.ts`, `src/app/services/auth.service.ts`, `src/app/interceptors/auth.interceptor.ts`, `src/app/guards/`, `src/app/pages/portal/`, `src/app/pages/reserva-equipamentos/`, `src/environments/`, `capacitor.config.ts`, `src/manifest.webmanifest`, `vercel.json`, `src/index.html` (CSP) e páginas de gestão, calendário e reservas.

---

## 5. Mudanças que Exigem Confirmação Humana

Solicite confirmação explícita antes de realizar:

* Alterações de schema, migrações ou criação de tabelas/índices no banco de dados **Turso**.
* Troca de framework, banco de dados, provedor de e-mail ou estratégia de autenticação/sessão.
* Alteração de URLs públicas ou variáveis de ambiente de produção.
* Remoção de funcionalidades administrativas ou de fluxos críticos de negócio.

---

## 6. Comandos de Validação

* **Raiz:** `npm run lint`, `npm run format:check`, `npm run knip:api`, `npm run knip:web`, `npm run test:api`, `npm run test:web`, `npm run test:e2e`.
* **Backend (`Reservas-ETEDAF-API-main`):** `npm run lint`, `npm run format:check`, `npm run test:ci`, `npm run test:vitest`, `npm run knip`.
* **Frontend (`Reservas-ETEDAF-main`):** `npm run lint`, `npm run format:check`, `npm run test:ci`, `npm run test:vitest`, `npm run build`, `npm run test:e2e`.
  * *Nota para Karma (`test:ci`) sem Google Chrome instalado:* aponte `CHROME_BIN` para o binário do Chromium instalado pelo Playwright (ex.: `~/.cache/ms-playwright/chromium-*/chrome-linux64/chrome`).

---

## 7. Boas Práticas e Recomendações Extras para o Novo Projeto

Recomendações de arquitetura e segurança para evolução futura ou reaproveitamento em novos projetos:

* **Uso único do link de redefinição (Single-Use Token):** Incluir o fingerprint da senha atual no payload do token de reset (ou armazenar o hash do token no banco marcando-o como consumido) para invalidar o link imediatamente após o primeiro uso, mesmo antes da expiração.
* **Proteção contra abuso (Rate Limiting):** Aplicar limite de requisições por IP e por e-mail em rotas sensíveis (como `/login` e `/forgot-password`) para mitigar força bruta e disparo em massa de e-mails.
* **Proteção contra enumeração de contas:** Manter respostas genéricas e consistentes em fluxos como recuperação de senha para não revelar quais e-mails estão cadastrados.
* **Domínio de e-mail autenticado:** Configurar registros DNS (`SPF`, `DKIM` e `DMARC`) no provedor de e-mail transacional antes de publicar em produção.
* **Cobertura de testes de ponta a ponta:** Garantir testes automatizados cobrindo autenticação, autorização por papel, detecção de conflito de reservas, acessibilidade e fluxos críticos de recuperação de senha.

---

## 8. Migrações e Evoluções no Banco Turso

O schema evolutivo (`db/schema.sql`) e o script idempotente (`db/migrate.js`) já implementam no código e no ambiente de testes:

* **Normalização atômica de horários (`reservation_slots`):** tabela filha `reservation_slots (reservation_id, class_id, date, slot)` com constraint `UNIQUE(class_id, date, slot)` e transações em `reservationRepository.js` para eliminar condições de corrida (*race conditions*).
* **Índices de performance:** `idx_reservations_class_date`, `idx_reservations_teacher`, `idx_refresh_tokens_token`, `idx_refresh_tokens_expires`, `idx_users_email` (UNIQUE) e `idx_reservation_slots_res`.
* **Status/Manutenção de salas em `classes`:** colunas `active INTEGER NOT NULL DEFAULT 1` e `description TEXT`.
* **Trilha de auditoria em reservas:** colunas `updated_at`, `updated_by` em `class_reservations` e tabela `reservation_cancellations`.
* **Proteção de administradora principal (`users.is_owner`):** coluna `is_owner INTEGER NOT NULL DEFAULT 0` em `users` (`1` para a administradora principal; impede rebaixamento ou exclusão por outros admins).
* **Reserva de equipamentos (projetores e caixas de som):** tabelas `equipments`, `equipment_reservations` (com `CHECK (projector_id IS NOT NULL OR speaker_id IS NOT NULL)`), `equipment_reservation_slots` (`UNIQUE(equipment_id, date, slot)` para controle atômico de conflitos), `equipment_reservation_cancellations` e índices `idx_equipments_type_active`, `idx_eq_reservations_date`, `idx_eq_reservations_teacher`, `idx_eq_reservation_slots_res` e `idx_eq_reservation_slots_eq_date`. Seed inicial idempotente com `P1`–`P4` e `C1`–`C3` em `db/seed.js`.
* **Atenção para produção:** ao aplicar estas alterações no banco Turso de produção, execute `npm --prefix Reservas-ETEDAF-API-main run db:migrate` em janela de manutenção com backup prévio e confirmação humana explícita.

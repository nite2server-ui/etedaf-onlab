# Registro Técnico de Mudanças, Riscos e Decisões (`CHANGELOG_DECISOES.md`)

Este documento registra as alterações técnicas realizadas na revisão pós-merge (commit `02d8f8d` sobre `2cdccb9`/`c9b2a41`), explicando **o que mudou**, **como estava antes**, **qual era o perigo ou risco real** e **o que não deve ser revertido**.

Ele existe para dar contexto completo a futuras IAs e desenvolvedores sem poluir o [`AGENTS.md`](AGENTS.md) com histórico pontual.

---

## 1. Remoção do `GuestGuard` bloqueante e proteção de cold start no `PortalGuard`

* **Arquivos alterados:**
  * `Reservas-ETEDAF-main/src/app/app-routing.module.ts`
  * `Reservas-ETEDAF-main/src/app/pages/login/login.page.ts`
  * `Reservas-ETEDAF-main/src/app/pages/login/login.page.spec.ts`
  * `Reservas-ETEDAF-main/src/app/guards/portal.guard.ts`
  * `Reservas-ETEDAF-main/src/app/guards/portal.guard.spec.ts`
  * *(Removidos)* `Reservas-ETEDAF-main/src/app/guards/guest.guard.ts` e `guest.guard.spec.ts`
* **Como estava antes:**
  * A rota `/onlab/login` usava `canActivate: [GuestGuard]`, que chamava `authService.ensureCurrentUser()` **antes** de renderizar a página.
  * No app Android (`Capacitor.isNativePlatform()`), `PortalGuard` na rota `/` fazia a mesma chamada sem nenhum limite de tempo (`timeout`).
* **Qual era o perigo:**
  * No plano gratuito do **Render**, a API hiberna e leva **30 a 50 segundos** para acordar (*cold start*).
  * Com `GuestGuard` bloqueando a rota, qualquer visitante não autenticado clicando em **On Lab** — ou abrindo o app Android — ficaria **preso em uma tela branca/travada** esperando `GET /api/auth/me` e, após o `401`, ainda `POST /api/auth/refresh-token`.
  * Além disso, cada visitante novo gerava **2 erros `401` de rede** antes do primeiro paint, degradando performance (LCP).
* **Solução adotada:**
  * `GuestGuard` foi removido; `/onlab/login` agora **renderiza imediatamente**.
  * `LoginPage.ngOnInit()` dispara uma verificação silenciosa e **não-bloqueante** de sessão. Se o usuário já estiver autenticado (e ainda estiver em `/onlab/login`), redireciona automaticamente para o `?redirect=/onlab/...` seguro ou `/onlab/home`.
  * `PortalGuard` (somente no app nativo Android) agora aplica `timeout(2500)` antes do `catchError`: se a API demorar mais de 2,5s para responder, cai imediatamente em `/onlab/login` (onde a checagem silenciosa ainda pode redirecionar caso a sessão exista).
* **Não reverta:** nunca recoloque um guard síncrono/bloqueante em `/onlab/login` nem remova a guarda `this.router.url.startsWith('/onlab/login')` (ela evita sobrescrever uma navegação iniciada pelo `LoginFormComponent` durante o envio manual do formulário).

---

## 2. Isolamento de erros por aba em `MinhasReservasPage`

* **Arquivos alterados:**
  * `Reservas-ETEDAF-main/src/app/pages/minhas-reservas/minhas-reservas.page.ts`
  * `Reservas-ETEDAF-main/src/app/pages/minhas-reservas/minhas-reservas.page.html`
  * `Reservas-ETEDAF-main/src/app/pages/minhas-reservas/minhas-reservas.page.spec.ts`
* **Como estava antes:**
  * `carregarMinhasReservas()` usava `forkJoin({ salas, equipamentos })` sem `catchError` individual e compartilhava um único campo `errorMessage`.
* **Qual era o perigo:**
  * No RxJS, quando **qualquer** Observable dentro de `forkJoin` emite erro, todo o `forkJoin` falha e descarta as demais respostas.
  * Assim, qualquer instabilidade em `/api/equipment_reservations` (ex.: tabela ausente antes de migração ou erro pontual) **derrubava também a aba de Salas**, impedindo professores de visualizar ou cancelar reservas de salas válidas.
* **Solução adotada:**
  * Cada requisição dentro do `forkJoin` agora tem seu próprio `catchError`, retornando `[]` e preenchendo um estado de erro específico (`salasError` ou `equipamentosError`).
  * O template exibe a mensagem de falha e o botão **Tentar novamente** isoladamente dentro da aba afetada.
* **Não reverta:** manter falhas de equipamentos e de salas sempre desacopladas.

---

## 3. CORS com múltiplas origens (`ALLOWED_ORIGINS` e contraparte apex de `www.`)

* **Arquivos alterados:**
  * `Reservas-ETEDAF-API-main/config/appConfig.js`
  * `Reservas-ETEDAF-API-main/.env.example`
  * `Reservas-ETEDAF-API-main/tests/smoke.vitest.js`
* **Como estava antes:**
  * `getAllowedOrigins()` liberava apenas **uma** origem literal (`FRONTEND_URL`) além dos endereços locais.
* **Qual era o perigo:**
  * Com `FRONTEND_URL=https://www.etedaf.com.br`, se qualquer usuário acessasse `https://etedaf.com.br` (sem `www`) sem redirect 308 na Vercel — ou via domínio de preview — o navegador bloqueava login e chamadas autenticadas por **CORS**.
  * Além disso, incluir `/onlab` em `FRONTEND_URL` quebraria a validação do header HTTP `Origin` (que nunca contém path).
* **Solução adotada:**
  * Mantidos `normalizeOrigin()` e `FRONTEND_APP_PATH=/onlab` separados (gerando `onlabUrl` apenas para links de e-mail do Resend).
  * Adicionado o helper puro `parseAllowedOrigins(raw, primaryOrigin)`: aceita uma lista separada por vírgula via `ALLOWED_ORIGINS` (opcional) e inclui automaticamente a contraparte sem `www.` quando `FRONTEND_URL` utiliza `www.`.
  * Cobertura unitária adicionada em `tests/smoke.vitest.js`.
* **Não reverta:** `FRONTEND_URL` deve permanecer sempre apenas a origem pura (sem `/onlab`).

---

## 4. Limpeza explícita de slots em `deleteById` (`reservation_slots` e `equipment_reservation_slots`)

* **Arquivos alterados:**
  * `Reservas-ETEDAF-API-main/repositories/reservationRepository.js`
  * `Reservas-ETEDAF-API-main/repositories/equipmentReservationRepository.js`
  * `Reservas-ETEDAF-API-main/tests/integration.app.test.js`
* **Como estava antes:**
  * Os métodos `deleteById()` removiam apenas o registro da tabela pai (`class_reservations` / `equipment_reservations`), confiando unicamente em `ON DELETE CASCADE` para apagar os registros filhos nas tabelas de slots.
* **Qual era o perigo:**
  * O cliente libSQL em `config/dbTurso.js` não executa explicitamente `PRAGMA foreign_keys = ON`.
  * Em SQLite local ou qualquer conexão onde foreign keys não estejam habilitadas por padrão, a exclusão deixaria **slots órfãos** com constraint `UNIQUE(class_id/equipment_id, date, slot)`, bloqueando permanentemente um horário ou equipamento que já havia sido cancelado.
* **Solução adotada:**
  * Dentro da mesma `db.transaction('write')`, antes de remover a reserva pai, agora são executados explicitamente:
    * `DELETE FROM reservation_slots WHERE reservation_id = ?`
    * `DELETE FROM equipment_reservation_slots WHERE reservation_id = ?`
  * Adicionado teste em `tests/integration.app.test.js` garantindo que os slots são removidos e que o equipamento/horário pode ser reservado novamente logo após a exclusão.
* **Não reverta:** manter exclusão explícita dos slots dentro da transação (defesa em profundidade mesmo quando FKs estiverem ativas).

---

## 5. Alinhamento do texto do Portal (`/`) às diretrizes da Google Play Store e budget de CSS

* **Arquivos alterados:**
  * `Reservas-ETEDAF-main/src/app/pages/portal/portal.page.html`
  * `Reservas-ETEDAF-main/src/app/pages/portal/portal.page.scss`
  * `Reservas-ETEDAF-main/src/index.html`
* **Como estava antes:**
  * A página inicial `/` exibia `"Portal Institucional"`, `"portal digital da escola"` e `"Sobre a ETEDAF"` como se fosse um site oficial da instituição.
  * Já `/onlab/login` continha o aviso obrigatório da Play Store: *"Este aplicativo não possui vínculo, afiliação ou endosso de nenhuma instituição pública."*
* **Qual era o perigo:**
  * A contradição direta entre `/` e `/onlab/login` criava risco de **rejeição ou suspensão na Google Play Store** pela política de representação oficial/governamental (que exige documentação institucional formal quando o app se apresenta como canal oficial).
  * Ao adicionar o novo bloco visual de aviso em `portal.page.scss`, o arquivo inicialmente excedeu o budget de `2.00 kB` do Angular (`2.13 kB`).
* **Solução adotada:**
  * O portal foi reposicionado como **Comunidade Escolar ETEDAF / ETEDAF · Projetos Digitais**: deixa claro que foi criado por pessoas da comunidade escolar para facilitar o acesso às plataformas digitais, mas inclui aviso explícito (`.portal-disclaimer`) de iniciativa independente sem vínculo oficial/institucional com órgãos públicos.
  * `<title>` e `<meta name="description">` em `src/index.html` foram atualizados para refletir esse posicionamento e incluir equipamentos.
  * `portal.page.scss` foi enxugado para ficar abaixo de `2.00 kB` (**0 warnings** no `ng build`).
* **Não reverta:** não reintroduzir termos como `"Portal Institucional"` ou `"site oficial"` no portal `/` ou nos metadados.

---

## 6. Decisões arquiteturais mantidas e governança da documentação

* **Subpath `/onlab/*` no mesmo app Angular/Vercel:** decisão mantida conscientemente por simplificar acesso para professores, manter a mesma origem para cookies `httpOnly` e CORS, exigir um único deploy na Vercel e evitar mudanças complexas no Capacitor/Android. A raiz `/` funciona como hub leve de usabilidade e divulgação (inclusive caso pais esqueçam o subdomínio do TAG).
* **Subdomínio e repositório correto do TAG:**
  * URL oficial no portal: **`https://tag.etedaf.com.br`** (substituindo o antigo plano `almoco.etedaf.com.br` por decisão da gestão do projeto).
  * Repositório correto: **`NITE2SERVER/TAG-Tecnologia-de-Acesso-e-Gest-o`**. A referência anterior a `NFChildrenSchool` foi um equívoco (referia-se a um projeto incompleto antigo) e foi corrigida em toda a documentação.
* **Limpeza do `AGENTS.md`:**
  * A antiga Seção 9 temporária (handoff com hashes de commit, contagens de testes, status de PRs do Dependabot e `source ~/.bashrc`) foi removida do [`AGENTS.md`](AGENTS.md) para respeitar a regra de manter ali apenas diretrizes **permanentes e atemporais**.
  * Notas operacionais de implantação foram consolidadas no [`README.md`](README.md) e lacunas de listagem de rotas/repositórios de equipamentos e `ALLOWED_ORIGINS` foram corrigidas em `Reservas-ETEDAF-API-main/README.md`, `etedaf-api.md`, `Reservas-ETEDAF-main/README.md` e `etedaf-frontend.md`.

---

## 7. Estado do Banco Turso (Teste vs. Produção)

* **Banco de TESTE (`etedaf-reservas-teste-...`):**
  * `db:migrate` e `db:seed` já foram executados e verificados com sucesso.
  * Confirmadas as **4 novas tabelas** (`equipments`, `equipment_reservations`, `equipment_reservation_slots`, `equipment_reservation_cancellations`), as **6 salas ativas** (`LabMóvel`, `Laboratório de Informática`, `Auditório`, `Espaço CRIA`, `Laboratório de Ciências`, `Segurança do Trabalho`) e os **7 equipamentos** (`P1`–`P4` projetores e `C1`–`C3` caixas de som).
* **Banco de PRODUÇÃO:**
  * **Ainda não migrado por segurança.** Antes de executar `npm --prefix Reservas-ETEDAF-API-main run db:migrate` em produção, realizar **backup prévio**, janela de manutenção e obter **aprovação humana explícita**.
  * *Nenhum segredo, senha, token ou DSN deve ser registrado neste arquivo.*

---

## 8. Liberação de headers do Sentry e `X-Session-Retry` no CORS da API

* **Arquivos alterados:**
  * `Reservas-ETEDAF-API-main/server.js`
  * `Reservas-ETEDAF-API-main/tests/integration.app.test.js`
* **Como estava antes:**
  * A configuração de CORS em `server.js` permitia apenas `allowedHeaders: ['Content-Type', 'Authorization']`.
* **Qual era o perigo:**
  * O frontend injeta `sentry-trace` e `baggage` via `tracePropagationTargets` do Sentry (`src/main.ts`) e envia `X-Session-Retry` no retry de sessão do `AuthInterceptor`.
  * Em chamadas cross-origin (`https://etedaf-onlab.vercel.app` / `https://etedaf.com.br` → `https://etedaf-onlab.onrender.com`), o navegador bloqueava o preflight `OPTIONS` antes do `POST /api/auth/login` chegar à API, devolvendo `status = 0` e exibindo `"Sem conexão com o servidor. Tente novamente mais tarde."`.
* **Solução adotada:**
  * Adicionados `'X-Session-Retry'`, `'sentry-trace'` e `'baggage'` à lista `allowedHeaders` do middleware `cors()` em `server.js`.
  * Adicionado teste de regressão em `tests/integration.app.test.js` validando o preflight `OPTIONS /api/auth/login` com esses headers.
* **Não reverta:** manter `X-Session-Retry`, `sentry-trace` e `baggage` sempre liberados em `allowedHeaders`.

---

## 9. Hardening Completo Pós-Auditoria — Ondas 0 a 3 (28/12/2026)

* **Onda 0 (Segurança, LGPD e Wi-Fi escolar):**
  * Removida a rota legada `PUT /api/auth/update-user` (não usada pelo frontend e que permitia contornar `is_owner = 1`).
  * `DELETE /api/users/reject/:id` restrito exclusivamente a usuários pendentes (`approved === 0`).
  * Adicionada coluna idempotente `users.active INTEGER NOT NULL DEFAULT 1` (`schema.sql` e `migrate.js`) com rotas dedicadas `PUT /api/users/:id/deactivate`, `PUT /api/users/:id/reactivate` e `POST /api/users/:id/anonymize` (LGPD), preservando `FOREIGN KEY` de reservas históricas e protegendo `is_owner = 1` + mínimo de 2 admins ativos.
  * `rateLimiters.js` dividido em `loginLimiter` (`skipSuccessfulRequests: true`, chave `IP + e-mail`) e `registerLimiter`, evitando bloqueio em massa no Wi-Fi único (NAT) da escola.
  * Sentry Web configurado com `maskAllText: true`, `blockAllMedia: true`, `replaysSessionSampleRate: 0.0` e limpeza de parâmetros sensíveis (`?token=`) em `beforeSend`/`beforeSendTransaction`/`beforeBreadcrumb`.
  * Política de Privacidade (`/onlab/privacidade`) e Exclusão (`/onlab/exclusao`) atualizadas com operadores de infraestrutura e fluxo LGPD; `MIGRACAO_PRODUCAO.md` higienizado para repositório público seguro.
* **Onda 1 (Sessão Safari/iPhone, Refresh Tokens e Blindagem de API):**
  * Adicionado proxy `/api/:path*` → Render e cabeçalhos de segurança em `Reservas-ETEDAF-main/vercel.json`; Web em produção passa a chamar `/api` no mesmo domínio (`SameSite` first-party para iPhone/Safari), enquanto Android Capacitor continua chamando a URL absoluta do Render.
  * `tokenService.js` padronizado com timestamp UTC SQL (`YYYY-MM-DD HH:MM:SS`) e rotação atômica `DELETE ... RETURNING`, suportando múltiplas sessões simultâneas (celular + PC).
  * Controllers encaminham erros inesperados para `next(err)` (alimentando Sentry e Pino); `seed.js` bloqueia `NODE_ENV=production`; `appConfig.js` valida segredos no boot e restringe CORS de produção; `GET /health/ready` testa o banco Turso; schemas validam datas civis reais, enum oficial de aulas e janela semanal sem passado (`hoje` até `sexta-feira`), com `createdAt` gerado no servidor e teto `LIMIT` nas listagens.
* **Onda 2 (UX, Acessibilidade WCAG AA, Limpeza e SQLite Real):**
  * `date.util.ts` atualizado para janela semanal bloqueando dias passados sem drift UTC.
  * Login com botão mostrar/ocultar senha, `autocomplete` e mensagens claras para conta pendente/desativada e cold start (`502`/`504`).
  * `CalendarioPage` com `switchMap` anti-corrida, estados de loading/erro e resumo de aulas ocupadas com o nome do professor; `MinhasReservasPage` separada em *Próximas* e *Anteriores* (sem cancelar passado); `ReservaSalaPage` com estados separados de carregamento/erro/vazio; CSV com proteção contra *Formula Injection*; contraste `--ion-color-medium` elevado para `#595d66`; `env(safe-area-inset-top)` na toolbar; `prefers-reduced-motion` no carrossel; `axe-core` estendido para violações `critical` + `serious`.
  * Removidos `android/app/debug-v2/`, `.agents/` (skill de React) e rascunhos de logo não referenciados; adicionada suíte `tests/sqlite.real.test.js` rodando contra SQLite/LibSQL real temporário.
* **Onda 3 (Android / Capacitor 9 / Play Store API 36+):**
  * Atualizados `android/variables.gradle` (`minSdk 26`, `compileSdk 37`, `targetSdk 37`, AndroidX), `android/build.gradle` (AGP `9.4.1`), `android/gradle/wrapper/gradle-wrapper.properties` (Gradle `9.8.2`) e `android/app/build.gradle` (`versionCode 9`, `versionName "2.4"`), com `npx cap sync android` validado.
* **Atenção antes do deploy em produção:** rodar `npm --prefix Reservas-ETEDAF-API-main run db:migrate` no banco Turso oficial (após backup) para adicionar a coluna `users.active` de forma idempotente.

# ETEDAF Frontend Spec

## Visão geral

O frontend da ETEDAF (`Reservas-ETEDAF-main`, nome **On Lab**) é a interface web e o aplicativo Android (Capacitor) do sistema de reservas. Ele consome a API REST do projeto com cookies `httpOnly` e é publicado na Vercel (web) e preparado para a Google Play Store (Android).

## Objetivo

Oferecer uma interface acessível, responsiva e fiel à estética retrô da instituição para:
- autenticação, cadastro e recuperação/redefinição de senha;
- visualização, criação, edição e cancelamento de reservas;
- consulta de agendamentos com filtros e exportação CSV;
- gestão administrativa de usuários e salas (incluindo status de manutenção).

## Stack atual

- **Angular 22** (builder `application`/esbuild) + **TypeScript 6**
- **Ionic 9** (imports de `@ionic/angular/lazy` enquanto baseado em NgModules)
- **Capacitor 9** (`appId: br.com.etedaf.reservas`, Android)
- **date-fns 4** (manipulação de datas)
- **Sentry** (`@sentry/angular` — erros, tracing e Session Replay)
- **ESLint 9** (flat config `eslint.config.mjs` + `angular-eslint@22`) + **Prettier**
- **Vitest 5**, **Karma/Jasmine** e **Playwright + `axe-core`**

## Escopo atual

- portal da comunidade escolar ETEDAF na raiz web (`/`, iniciativa independente sem vínculo oficial/institucional com órgãos públicos) com acesso paralelo a **On Lab** (`/onlab/login`) e **TAG** (`https://tag.etedaf.com.br`, projeto separado `NITE2SERVER/TAG-Tecnologia-de-Acesso-e-Gest-o`), enquanto o app Android pula o portal via `PortalGuard` indo direto para `/onlab/home` (se autenticado) ou `/onlab/login` (com `timeout(2500)` no cold start). A escolha por subpath `/onlab/*` (em vez de subdomínio) mantém mesma origem para cookies `httpOnly`/CORS, deploy único na Vercel e simplicidade no Capacitor;
- login (`/onlab/login`, renderização imediata com verificação de sessão silenciosa não-bloqueante) com suporte seguro a `?redirect=/onlab/...`;
- cadastro com validação completa e recuperação/redefinição de senha (`/onlab/reset-password`);
- seleção de sala ativa (`/onlab/reserva-sala`) e calendário semanal (`/onlab/home/reserva-sala/:id/calendario`);
- **Reserva de Equipamentos** (`/onlab/reserva-equipamentos`) com 3 ações fixas (`Escolher aulas`, `Cancelar reservas`, `Agendamentos efetuados`), modais de reserva/cancelamento e tabela diária (`Aula`, `Projetor`, `Caixa`, `Professor`);
- painel **Minhas Reservas** (`/onlab/minhas-reservas`) com abas Salas e Equipamentos e cancelamento rápido;
- consulta de **Agendamentos** (`/onlab/agendamentos`) com navegação mensal, busca e exportação CSV;
- área administrativa (`/onlab/gestao`, protegida por `AuthGuard` + `AdminGuard`): professores pendentes, cadastrados, **Gerenciar Salas** (`/onlab/gestao/gerenciar-salas`, com alternância Ativa / Em manutenção) e **Gerenciar Equipamentos** (`/onlab/gestao/gerenciar-equipamentos`);
- redirects de compatibilidade das URLs antigas sem `/onlab` para `/onlab/*` e `vercel.json` com rewrite SPA;
- feedback padronizado com `NotificationService` (`IonToast` / `IonAlert`);
- verificação de atualização obrigatória no Android (`AppUpdateService`).

## Fora de escopo

- internacionalização;
- dashboards analíticos;
- permissões finas além de `admin` e `teacher`.

## Arquitetura

- `src/main.ts` e `src/app/app.module.ts`: bootstrap e configuração do app/Sentry
- `src/app/services/`: comunicação com a API, notificações e atualização Android
- `src/app/interceptors/`: envio de cookies (`withCredentials: true`) e renovação automática em respostas `401`
- `src/app/guards/`: proteção de entrada (`PortalGuard`), autenticação (`AuthGuard`) e papel (`AdminGuard`)
- `src/app/pages/`: páginas de rota (públicas, reservas e gestão)
- `src/environments/`: URLs e configuração Sentry por ambiente
- `src/index.html`: CSP
- `capacitor.config.ts` e `android/`: configuração e projeto nativo Capacitor
- `proxy.conf.json`: proxy `/api` → `http://localhost:5000` em desenvolvimento local

## Modelo de sessão

- autenticação baseada exclusivamente em cookies `httpOnly` (`withCredentials: true`);
- frontend **não** persiste `access_token` ou `refresh_token` em `localStorage` ou `sessionStorage`;
- usuário atual é carregado a partir de `/api/auth/me`;
- renovação automática de sessão no `AuthInterceptor` em respostas `401`.

## Requisitos funcionais

1. Usuário autenticado deve navegar normalmente pelo fluxo de reservas e ver apenas salas ativas ao reservar.
2. Usuário admin deve acessar gestão de professores e salas (incluindo alternância Ativa / Em manutenção).
3. Usuário comum não deve acessar rotas administrativas.
4. Recuperação/redefinição de senha deve permanecer acessível e funcional.
5. Feedback ao usuário deve usar `NotificationService` (sem `window.alert()`).
6. O frontend deve operar contra backend local em desenvolvimento via proxy (`/api`).
7. No Android, o app deve respeitar a política de versão mínima retornada por `/api/app/bootstrap`.

## Requisitos não funcionais

- build de produção (`ng build`), lint, formatação e testes devem passar;
- sessão deve sobreviver a refresh de página via cookies;
- acessibilidade validada nos fluxos críticos via Playwright + `axe-core`;
- compatibilidade de CORS, CSP e cookies entre local, produção web e WebView Android (`https://localhost`).

## Ambientes

- `environment.ts`: `apiUrl: '/api'` (proxy local em `proxy.conf.json` → `http://localhost:5000`)
- `environment.prod.ts`: `apiUrl: 'https://etedaf-onlab.onrender.com/api'`

## Estratégia de testes

- `npm run test:vitest`: testes unitários/smoke (Vitest 5)
- `npm run test:ci`: testes de componentes, guards, interceptors e serviços (Karma/Jasmine)
- `npm run test:e2e`: testes ponta a ponta e acessibilidade (Playwright + `axe-core`)

## Estratégia de deploy

- **Web:** código hospedado no GitHub e publicado na Vercel (com CI no GitHub Actions validando lint, testes, acessibilidade e build).
- **Android (etapa final):** somente após Web + API + banco Turso estarem totalmente validados, sincronizar (`npm run build:android`), testar no emulador/aparelho real e gerar o `.aab` assinado no Android Studio conforme [android-release.md](android-release.md).

## Riscos e pendências atuais

- re-sincronizar e testar o projeto Android após o upgrade para Angular 22 / Ionic 9 / Capacitor 9;
- validar em aparelho real a restauração de sessão e os fluxos críticos antes de promover na Play Store;
- manter o mapeamento `paths` (`src/*`) no `tsconfig.json` (sem `baseUrl` depreciado) e imports `@ionic/angular/lazy` enquanto o app usar NgModules.

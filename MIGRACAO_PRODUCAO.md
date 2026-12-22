# Guia de Migração para Produção (`MIGRACAO_PRODUCAO.md`)

Este documento consolida todas as decisões arquiteturais e o passo a passo exato para migrar o sistema **ETEDAF / On Lab** para as **contas oficiais do cliente** (GitHub, Turso, Render, Vercel e Resend).

> **Para a próxima IA / desenvolvedor na nova conta:** leia primeiro [`AGENTS.md`](AGENTS.md) e [`CHANGELOG_DECISOES.md`](CHANGELOG_DECISOES.md) junto com este arquivo. **Nunca** versione arquivos `.env`, senhas, tokens ou DSNs, e **sempre** peça confirmação humana explícita antes de executar alterações estruturais em bancos de produção ou remover domínios.

---

## Decisões Arquiteturais Fechadas

| Plataforma | Decisão oficial | Motivo / Observação |
| :--- | :--- | :--- |
| **GitHub** | **Monorepo único** (API + Frontend juntos) | Usar **Root Directory** no Render e na Vercel **não** deixa o site nem a API mais pesados em produção: a Vercel compila e publica apenas `Reservas-ETEDAF-main/www/`, e o Render instala e executa apenas `Reservas-ETEDAF-API-main/`. Mantém CI, lint, Commitlint e mudanças API+Web sincronizados em um único lugar. |
| **Turso** | Novo banco na conta oficial | Migrar **apenas a tabela `users`** do banco antigo (preservando os hashes `bcrypt`). **Não** precisa dos `JWT_SECRET` / `JWT_RESET_SECRET` antigos — gere chaves novas por segurança. **Não** usar as senhas fictícias do `seed.js` (`Admin@1234` / `Professor@1234`). |
| **Render** | **Continua sendo usado** para a API REST | Hospeda `Reservas-ETEDAF-API-main` (Node.js 24 / Express) e mantém todos os segredos (`TURSO_AUTH_TOKEN`, `JWT_SECRET`, `JWT_RESET_SECRET`, `RESEND_API_KEY`) isolados do frontend. |
| **Vercel** | Nova conta oficial gerencia o **DNS** de `etedaf.com.br` e hospeda **2 projetos separados** | Nameservers `ns1.vercel-dns.com` / `ns2.vercel-dns.com` permanecem no Registro.br. Projeto 1 (**On Lab + portal `/`**) usa `www.etedaf.com.br` e `etedaf.com.br`; Projeto 2 (**TAG**, repositório `NITE2SERVER/TAG-Tecnologia-de-Acesso-e-Gest-o`) usará `tag.etedaf.com.br` quando estiver pronto — totalmente separado do app da Play Store. |
| **Resend** | Nova conta oficial | E-mails transacionais via subdomínio autenticado (ex.: `reset.etedaf.com.br`) com registros `SPF`, `DKIM` e `DMARC` cadastrados no DNS da nova conta Vercel. |
| **Sentry** | *(Opcional)* Nova conta oficial | Substituir DSNs de teste pelos projetos Sentry oficiais quando estiverem prontos (ou deixar `SENTRY_DSN` vazio inicialmente na API). |

---

## Ordem de Execução

> **Fase 0 (GitHub)** → **Fase 1 (Turso + migrar `users`)** → **Fase 2 (Resend)** → **Fase 3 (Render / API)** → **Fase 4 (URL da nova API no Frontend)** → **Fase 5 (Vercel / URL `.vercel.app`)** → **Fase 6 (Transferência de DNS `etedaf.com.br`)** → **Fase 7 (Android / Play Store)**

---

## Fase 0 — Migração do Repositório para o GitHub Oficial (Remote `oficial`)

1. Na **nova conta oficial do GitHub**, crie um repositório **vazio** (ex.: `etedaf-onlab`), **sem** marcar *Add a README file*, *.gitignore* ou *License*.
2. No computador onde está o repositório atual (`app-etedaf-teste`), conecte o **segundo endereço remoto** chamado **`oficial`** e envie o histórico completo:

```bash
cd /home/apriginh0/Documentos/ETEDAF/app-etedaf-teste

# Carregue o Node.js 24 (se estiver usando nvm)
source ~/.bashrc
node -v

# Adicione o repositório da nova conta oficial com o nome "oficial"
git remote add oficial https://github.com/<NOVA-CONTA>/<REPO-OFICIAL>.git

# Confira os dois endereços remotos (origin = testes, oficial = produção)
git remote -v

# Envie a branch main inteira para a conta oficial
git push -u oficial main
```

> **Erro de permissão com duas contas GitHub (`Permission to ... denied to <outra-conta>`):**
> Isso acontece porque o Git/GitHub CLI ainda está autenticado na conta de testes (`daaccogito-crypto`). Para autenticar e enviar como a conta oficial (`nite2server-ui`):
>
> **Opção A — GitHub CLI (`gh`) (mais simples):**
> ```bash
> # 1. Faça login na nova conta oficial (sem remover a antiga)
> gh auth login
>
> # 2. Alterne para a conta oficial e sincronize com o Git
> gh auth switch --user nite2server-ui
> gh auth setup-git
>
> # 3. Envie o repositório para o remote oficial
> git push -u oficial main
>
> # (Opcional) Depois, para voltar à conta de testes:
> gh auth switch --user daaccogito-crypto
> ```
>
> **Opção B — Chave SSH dedicada para a conta oficial (sem ficar trocando login):**
> Crie uma chave `~/.ssh/id_ed25519_oficial`, cadastre a chave pública em *GitHub (conta oficial) → Settings → SSH and GPG keys*, adicione um alias `Host github-oficial` em `~/.ssh/config` apontando para essa chave e troque a URL do remote:
> ```bash
> git remote set-url oficial git@github-oficial:nite2server-ui/etedaf-onlab.git
> git push -u oficial main
> ```
>
> **Opção C — Token (PAT) direto no push:**
> Gere um *Personal Access Token* (classic, escopo `repo`) na conta `nite2server-ui` e remova momentaneamente a credencial automática ou informe o usuário `nite2server-ui` e o token no lugar da senha.

3. **Como manter atualizado no dia a dia:**
   * **Fluxo staging → produção (2 remotes):** teste novidades na conta de testes (`git push origin main`). Quando estiver validado e aprovado, atualize a conta oficial com:
     ```bash
     git push oficial main
     ```
   * **Fluxo direto na conta oficial:** em um novo computador/sessão, basta fazer `git clone https://github.com/<NOVA-CONTA>/<REPO-OFICIAL>.git` e trabalhar diretamente nele.
4. Confirme no GitHub oficial que **nenhum arquivo `.env`** aparece no repositório.

---

## Fase 1 — Banco Turso Oficial e Migração Segura da Tabela `users` *(CONCLUÍDA)*

> **Status:** concluída no banco oficial `etedaf-reservas-prod-nite2server-ui` (`aws-sa-east-1`, São Paulo): `db:migrate` aplicado (10 tabelas + índices, incluindo `users.is_owner`), 54 usuários migrados do banco antigo (somente leitura na origem, hashes `bcrypt` preservados, `refresh_tokens` não migrada), **Savita Leal (`id = 4`)** marcada como administradora principal (`is_owner = 1`), 6 salas ativas e 7 equipamentos (`P1`–`P4`, `C1`–`C3`) populados. Os comandos abaixo ficam mantidos apenas como referência/documentação.

### 1.1 Criar o banco na conta oficial do Turso
1. Crie a conta oficial no [Turso](https://turso.tech/) com o e-mail do cliente.
2. Crie o banco de produção (ex.: `etedaf-reservas-prod`).
3. Gere `TURSO_DATABASE_URL` e `TURSO_AUTH_TOKEN` (permissão de leitura e escrita).

### 1.2 Aplicar o schema oficial (`db:migrate`)
Com as variáveis da conta oficial carregadas apenas na sessão do terminal (sem salvar segredos no Git):

```bash
cd /home/apriginh0/Documentos/ETEDAF/app-etedaf-teste
TURSO_DATABASE_URL="libsql://<BANCO-OFICIAL>" \
TURSO_AUTH_TOKEN="<TOKEN-OFICIAL>" \
npm --prefix Reservas-ETEDAF-API-main run db:migrate
```

Isso cria de forma idempotente todas as **10 tabelas** e índices (`users`, `refresh_tokens`, `classes`, `class_reservations`, `reservation_slots`, `reservation_cancellations`, `equipments`, `equipment_reservations`, `equipment_reservation_slots`, `equipment_reservation_cancellations`).

### 1.3 Migrar **apenas a tabela `users`** do Turso antigo
* As senhas em `users.password` são hashes **bcrypt** (o *salt* fica dentro do próprio hash).
* O login (`bcryptjs.compare`) **não depende** de `JWT_SECRET` nem de `JWT_RESET_SECRET` antigos. Todos os professores e admins continuarão entrando com a **mesma senha de antes**.
* **Não** migrar `refresh_tokens` (deixar vazia para encerrar sessões antigas com segurança).

Execute um script temporário em memória (não salvar credenciais em arquivo versionado):

```bash
cd /home/apriginh0/Documentos/ETEDAF/app-etedaf-teste/Reservas-ETEDAF-API-main
OLD_TURSO_URL="libsql://<BANCO-ANTIGO>" \
OLD_TURSO_TOKEN="<TOKEN-ANTIGO>" \
NEW_TURSO_URL="libsql://<BANCO-OFICIAL>" \
NEW_TURSO_TOKEN="<TOKEN-OFICIAL>" \
node -e "
const { createClient } = require('@libsql/client');
(async () => {
  const oldDb = createClient({ url: process.env.OLD_TURSO_URL, authToken: process.env.OLD_TURSO_TOKEN });
  const newDb = createClient({ url: process.env.NEW_TURSO_URL, authToken: process.env.NEW_TURSO_TOKEN });
  const { rows } = await oldDb.execute('SELECT id, name, email, password, role, approved FROM users ORDER BY id');
  let inserted = 0;
  for (const u of rows) {
    const res = await newDb.execute({
      sql: 'INSERT OR IGNORE INTO users (id, name, email, password, role, approved) VALUES (?, ?, ?, ?, ?, ?)',
      args: [u.id, u.name, u.email, u.password, u.role, u.approved],
    });
    inserted += Number(res.rowsAffected || 0);
  }
  const admins = await newDb.execute(\"SELECT COUNT(*) AS total FROM users WHERE role = 'admin' AND approved = 1\");
  console.log({ totalOrigem: rows.length, inseridos: inserted, adminsAprovados: Number(admins.rows[0]?.total || 0) });
  if (Number(admins.rows[0]?.total || 0) < 2) {
    console.warn('ATENCAO: o sistema exige no minimo 2 administradores aprovados!');
  }
})().catch((err) => { console.error(err); process.exit(1); });
"
```

### 1.4 Popular salas e equipamentos iniciais (**sem** contas fictícias do `seed.js`)
Não rode `npm run db:seed` em produção se `users` estiver vazio (pois ele cria `admin1`/`admin2`/`professor` com senhas padrão). Como `users` já foi migrado, você pode rodar `db:seed` apenas se confirmar antes que `SELECT COUNT(*) FROM users` é `> 0`, **ou** inserir diretamente de forma idempotente as **6 salas** e **7 equipamentos**:

```bash
cd /home/apriginh0/Documentos/ETEDAF/app-etedaf-teste/Reservas-ETEDAF-API-main
NEW_TURSO_URL="libsql://<BANCO-OFICIAL>" \
NEW_TURSO_TOKEN="<TOKEN-OFICIAL>" \
node -e "
const { createClient } = require('@libsql/client');
(async () => {
  const db = createClient({ url: process.env.NEW_TURSO_URL, authToken: process.env.NEW_TURSO_TOKEN });
  const rooms = [
    ['LabMóvel', 'Laboratório móvel com notebooks'],
    ['Laboratório de Informática', 'Computadores de mesa e projetor'],
    ['Auditório', 'Espaço para apresentações e palestras'],
    ['Espaço CRIA', 'Espaço de inovação e projetos'],
    ['Laboratório de Ciências', 'Laboratório para aulas práticas de ciências'],
    ['Segurança do Trabalho', 'Sala/laboratório técnico de Segurança do Trabalho'],
  ];
  for (const [name, description] of rooms) {
    const found = await db.execute({ sql: 'SELECT id FROM classes WHERE name = ?', args: [name] });
    if (!found.rows.length) {
      await db.execute({ sql: 'INSERT INTO classes (name, active, description) VALUES (?, 1, ?)', args: [name, description] });
    }
  }
  const equipments = [
    ['P1', 'Projetor 1', 'projector', 'Projetor multimídia 1'],
    ['P2', 'Projetor 2', 'projector', 'Projetor multimídia 2'],
    ['P3', 'Projetor 3', 'projector', 'Projetor multimídia 3'],
    ['P4', 'Projetor 4', 'projector', 'Projetor multimídia 4'],
    ['C1', 'Caixa de Som 1', 'speaker', 'Caixa de som portátil 1'],
    ['C2', 'Caixa de Som 2', 'speaker', 'Caixa de som portátil 2'],
    ['C3', 'Caixa de Som 3', 'speaker', 'Caixa de som portátil 3'],
  ];
  for (const [code, name, type, description] of equipments) {
    const found = await db.execute({ sql: 'SELECT id FROM equipments WHERE UPPER(code) = UPPER(?)', args: [code] });
    if (!found.rows.length) {
      await db.execute({ sql: 'INSERT INTO equipments (code, name, type, active, description) VALUES (?, ?, ?, 1, ?)', args: [code, name, type, description] });
    }
  }
  const totalRooms = await db.execute('SELECT COUNT(*) AS total FROM classes');
  const totalEq = await db.execute('SELECT COUNT(*) AS total FROM equipments');
  console.log({ salas: Number(totalRooms.rows[0].total), equipamentos: Number(totalEq.rows[0].total) });
})().catch((err) => { console.error(err); process.exit(1); });
"
```

---

## Fase 2 — E-mail Transacional (Resend — Conta Oficial)

1. Crie a conta oficial no [Resend](https://resend.com/) e gere uma `RESEND_API_KEY`.
2. Cadastre o domínio/subdomínio de envio (ex.: `reset.etedaf.com.br`).
3. Copie os registros DNS fornecidos pelo Resend (`SPF`, `DKIM`, `DMARC`) para cadastrá-los no painel de DNS da **nova conta Vercel** (na Fase 6, logo após a transferência do domínio) e aguarde o status **Verified**.

---

## Fase 3 — Backend / API no Render (Conta Oficial) *(CONCLUÍDA)*

> **Status:** serviço oficial no ar em **`https://etedaf-onlab.onrender.com`** (`/health` 200 OK, CORS validado para `etedaf-onlab.vercel.app`, `www.etedaf.com.br` e `etedaf.com.br`, conexão com Turso de produção confirmada). Os passos abaixo ficam como referência.

1. Crie um **Web Service** na nova conta do [Render](https://render.com/) conectado ao repositório oficial no GitHub:
   * **Root Directory:** `Reservas-ETEDAF-API-main`
   * **Runtime:** Node (`NODE_VERSION=24`)
   * **Build Command:** `npm ci`
   * **Start Command:** `npm start`
   * **Health Check Path:** `/health`
2. Gere **dois segredos JWT novos e distintos**:
   ```bash
   openssl rand -hex 32   # use para JWT_SECRET
   openssl rand -hex 32   # use para JWT_RESET_SECRET
   ```
3. Configure as variáveis de ambiente no Render:
   * `NODE_ENV=production`
   * `LOG_LEVEL=info`
   * `FRONTEND_URL=https://www.etedaf.com.br` *(**apenas origem pura, sem `/onlab`**!)*
   * `ALLOWED_ORIGINS=https://etedaf.com.br,https://www.etedaf.com.br,https://<PROJETO>.vercel.app` *(remover a URL `.vercel.app` após a Fase 6)*
   * `FRONTEND_APP_PATH=/onlab`
   * `JWT_SECRET=<novo-segredo-1>`
   * `JWT_RESET_SECRET=<novo-segredo-2>`
   * `JWT_EXPIRES_IN=15m`
   * `REFRESH_TOKEN_EXPIRES_IN=15d`
   * `RESET_TOKEN_EXPIRES_IN=1h`
   * `TURSO_DATABASE_URL=<url-do-banco-oficial>`
   * `TURSO_AUTH_TOKEN=<token-do-banco-oficial>`
   * `RESEND_API_KEY=<chave-oficial-resend>`
   * `EMAIL_FROM=suporte@reset.etedaf.com.br`
   * `ANDROID_MINIMUM_SUPPORTED_VERSION=2.2` *(ajuste conforme a versão mínima desejada)*
   * `ANDROID_LATEST_VERSION=2.3`
   * `ANDROID_STORE_URL=https://play.google.com/store/apps/details?id=br.com.etedaf.reservas`
   * `ANDROID_UPDATE_MESSAGE=Uma nova versão do aplicativo está disponível. Atualize para continuar usando o sistema.`
   * `SENTRY_DSN=<dsn-oficial-api>` *(ou deixe vazio inicialmente)*
4. Valide após o deploy: `https://<NOVA-URL-RENDER>/health` deve retornar `{"status":"ok"}`.

---

## Fase 4 — Atualizar a URL da Nova API no Frontend *(CONCLUÍDA)*

A URL oficial **`https://etedaf-onlab.onrender.com`** foi configurada nos **4 arquivos** do frontend:

1. [`Reservas-ETEDAF-main/src/environments/environment.prod.ts`](Reservas-ETEDAF-main/src/environments/environment.prod.ts) — `apiUrl` (e `sentryDsn` oficial de `etedaf-onlab-web`).
2. [`Reservas-ETEDAF-main/src/index.html`](Reservas-ETEDAF-main/src/index.html) — `connect-src` na CSP, `preconnect` e `dns-prefetch`.
3. [`Reservas-ETEDAF-main/src/main.ts`](Reservas-ETEDAF-main/src/main.ts) — `tracePropagationTargets` do Sentry.
4. [`Reservas-ETEDAF-main/capacitor.config.ts`](Reservas-ETEDAF-main/capacitor.config.ts) — `server.allowNavigation`.

> **Dica de engenharia (opcional):** se configurar um subdomínio próprio **`api.etedaf.com.br`** no DNS da Vercel apontando (CNAME) para o Render, migrations futuras de provedor ou conta da API exigem apenas trocar o DNS, sem recompilar o site ou o app Android.

Após editar, rode `npm run lint`, `npm run format:check`, `npm --prefix Reservas-ETEDAF-main run build`, faça commit e `git push oficial main`.

---

## Fase 5 — Frontend na Nova Conta Vercel (2 Projetos Separados)

### Projeto 1 — Portal `/` + On Lab (`/onlab/*`) *(VALIDAÇÃO CONCLUÍDA)*

> **Status:** validado em **`https://etedaf-onlab.vercel.app`** — cookie `httpOnly` mantendo sessão ativa após `F5`, **Savita Leal** exibida como **Admin Principal**, e fluxos de **Salas** e **Equipamentos** funcionando normalmente.

1. Na nova conta da [Vercel](https://vercel.com/), importe o repositório oficial do GitHub com:
   * **Root Directory:** `Reservas-ETEDAF-main`
   * **Build Command:** `npm run build`
   * **Output Directory:** `www`
   * **Node.js Version:** `24.x`
   * O arquivo [`Reservas-ETEDAF-main/vercel.json`](Reservas-ETEDAF-main/vercel.json) já garante o rewrite SPA para `/onlab/*`.
2. **Valide tudo na URL temporária `https://<PROJETO>.vercel.app`** antes de mover o domínio:
   * Portal `/` (duas caixas: **On Lab** e **TAG**, aviso independente conforme Play Store).
   * `/onlab/login` abrindo imediatamente (sem tela branca de cold start).
   * Login com uma **conta real migrada** do Turso antigo (mesma senha).
   * Refresh de página (`F5`) mantendo sessão via cookie `httpOnly`.
   * Reserva de Sala, Reserva de Equipamentos (só projetor / só caixa / ambos / tabela do dia), Minhas Reservas (abas Salas e Equipamentos isoladas) e Gestão (Usuários, Salas, Equipamentos).
   * Envio real de e-mail via Resend (após Fase 6 / DNS verificado).

### Projeto 2 — TAG (`tag.etedaf.com.br`) — *quando estiver pronto*
1. Criar um **2º projeto separado** na mesma nova conta Vercel conectado ao repositório **`NITE2SERVER/TAG-Tecnologia-de-Acesso-e-Gest-o`**.
2. Em *Project → Settings → Domains*, adicionar `tag.etedaf.com.br`.
   * Como é um projeto separado, o TAG **não ocupa nenhum espaço** no app Android do On Lab publicado na Play Store.

---

## Fase 6 — Transferência do Domínio `etedaf.com.br` (DNS na Nova Conta Vercel)

Como o DNS já usa os nameservers da Vercel (`ns1.vercel-dns.com` / `ns2.vercel-dns.com`) no Registro.br e você tem acesso total a ambas as contas, **não é necessário alterar nada no Registro.br**.

### 6.1 Análise dos registros DNS atuais (`DNS_Records.jpeg`)

| Registro atual (Name / Type / Value) | O que é | O que fazer na conta nova |
| :--- | :--- | :--- |
| `(raiz)` · `TXT` · `google-site-verification=xJzji58lYh6GRTayqqA...` | Verificação de propriedade do domínio no Google (Search Console / Play Console) | **Único registro que vale copiar por inteiro** (valor completo, sem truncar), caso ainda seja usado nos serviços do Google. |
| `send.reset` · `MX` · `feedback-smtp.sa-east-1.amazonses.com.` (Prioridade `10`) | Roteamento do Resend antigo (`reset.etedaf.com.br`) | **Não copiar.** Cadastrar o novo valor exibido pela nova conta do Resend. |
| `send.reset` · `TXT` · `v=spf1 include:amazonses.com ~all` | SPF do Resend antigo | **Não copiar.** Cadastrar o novo valor exibido pela nova conta do Resend. |
| `resend._domainkey.reset` · `TXT` · `p=MIGfMA0GCSqGSIb3DQEBAQUAA4GNADC...` | Chave DKIM do Resend antigo | **Não copiar** — a chave DKIM muda na nova conta. Cadastrar o valor novo gerado pelo Resend. |
| `*` · `ALIAS` · `cname.vercel-dns-017.com.` | Roteamento curinga automático da Vercel | **Não recriar manualmente.** A Vercel gerencia sozinha. |
| `(raiz)` · `ALIAS` · `7ccee17536d3e30a.vercel-dns-017.com` | Roteamento automático da raiz pela Vercel | **Não recriar manualmente.** A Vercel gerencia sozinha. |
| `(raiz)` · `CAA` · `0 issue "pki.goog"` / `"sectigo.com"` / `"letsencrypt.org"` | Autoridades certificadoras autorizadas para emitir SSL | **Dispensa recriação manual.** Se vierem junto no *Transfer*, não atrapalham. |
| *(Ausência de `MX` na raiz)* | Não há e-mail corporativo em `etedaf.com.br` | Ótima notícia: a transferência **não derruba** caixas de e-mail. |

### 6.2 Passo a passo da transferência entre contas Vercel

1. **Backup mínimo:** na **conta Vercel antiga**, em *Account/Team → Domains → `etedaf.com.br` → DNS Records*, copie apenas o **valor completo** do `TXT` `google-site-verification=...`. (Os demais registros não precisam ser anotados manualmente.)
2. **Mover o domínio para a nova conta Vercel** (escolha uma opção):
   * **Opção A — `Transfer` direto (mais simples e segura):** na conta Vercel antiga, vá em *Account/Team → Domains → `etedaf.com.br` → Settings → Transfer* e envie o domínio para a nova conta/time. Geralmente mantém a zona DNS e reduz o tempo fora do ar a quase zero.
   * **Opção B — Remover da antiga e adicionar na nova:** se não houver opção de *Transfer* entre contas pessoais/times, remova `etedaf.com.br` e `www.etedaf.com.br` de *Project → Settings → Domains* e depois da aba *Account/Team → Domains* da conta antiga; em seguida, adicione `etedaf.com.br` na nova conta Vercel.
3. **Vincular ao Projeto 1 (On Lab + portal `/`):**
   * Na nova conta Vercel, vá em **Projeto 1 (`etedaf-onlab`) → Settings → Domains → Add**.
   * Adicione `www.etedaf.com.br` (principal) e `etedaf.com.br` (com redirect `308` para `www.etedaf.com.br`).
4. **Conferir nameservers no Registro.br:** devem permanecer apontando para `ns1.vercel-dns.com` e `ns2.vercel-dns.com`.
5. **Garantir o registro do Google (se usado):** na nova conta Vercel, em *Account/Team → Domains → `etedaf.com.br` → DNS Records*, confira se o `TXT` `google-site-verification=...` continua lá (se não veio, adicione novamente com o valor completo).
6. **Como gerar o subdomínio `tag.etedaf.com.br`:**
   * **Não** é necessário criar registro DNS na mão.
   * Na nova conta Vercel, abra o **Projeto 2 (`tag-tecnologia-de-acesso-e-gestao`) → Settings → Domains → Add** e digite `tag.etedaf.com.br`.
   * Como a zona `etedaf.com.br` já está na mesma conta Vercel, ela cria o registro DNS e emite o certificado SSL automaticamente.
7. **Como funciona `reset.etedaf.com.br` (Resend):**
   * `reset.etedaf.com.br` **não** é um site nem um domínio de projeto na Vercel — não deve ser adicionado em *Project → Settings → Domains*.
   * Ele existe apenas como registros DNS para autenticação de envio de e-mails.
   * Na **nova conta do Resend**, cadastre/transfira `reset.etedaf.com.br` e copie os registros novos exibidos (`MX` de `send.reset`, `TXT` SPF de `send.reset`, `TXT` DKIM de `resend._domainkey.reset` e eventual `DMARC` se o Resend indicar).
   * Cadastre-os na **nova conta Vercel** em *Account/Team → Domains → `etedaf.com.br` → DNS Records* (remova antes os antigos da equipe anterior, se tiverem vindo pelo *Transfer*).
   * Aguarde o status **Verified** no Resend e confirme se `RESEND_API_KEY` está preenchida no Render.
8. **Validar HTTPS, rotas e e-mail:**
   * `https://www.etedaf.com.br` (portal)
   * `https://etedaf.com.br` (redireciona para `www`)
   * `https://www.etedaf.com.br/onlab/login`
   * `https://www.etedaf.com.br/onlab/privacidade` e `/onlab/exclusao` (links da Play Store)
   * `https://tag.etedaf.com.br` (Projeto 2 — TAG)
   * Fluxo real de e-mail (*Esqueci minha senha* / aprovação de cadastro)
9. **Limpeza de CORS no Render:** remova a URL temporária `https://etedaf-onlab.vercel.app` de `ALLOWED_ORIGINS`, deixando apenas `https://etedaf.com.br,https://www.etedaf.com.br`.

---

## Fase 7 — Última Etapa: App Android (Play Store)

Somente **depois** que Turso + Render + Resend + Vercel + `etedaf.com.br` estiverem 100% validados:

1. Confirmar que `environment.prod.ts`, `index.html` e `capacitor.config.ts` já apontam para a **nova API**.
2. Incrementar `versionCode` e ajustar `versionName` em `Reservas-ETEDAF-main/android/app/build.gradle`.
3. Rodar `npm --prefix Reservas-ETEDAF-main run build:android`.
4. Testar em emulador/aparelho real (confirmando abertura direta em `/onlab/home` se logado ou `/onlab/login`, **nunca** exibindo o portal `/`).
5. Gerar o `.aab` assinado com a **mesma keystore** usada nas versões anteriores no Android Studio (detalhes em [`Reservas-ETEDAF-main/android-release.md`](Reservas-ETEDAF-main/android-release.md)).
6. Publicar primeiro em **Teste interno** no Google Play Console e validar antes de promover para **Produção**.

---

## Melhorias Futuras (Backlog Pós-Migração)

### Excluir / desativar professores cadastrados (`Gestão → Professores Cadastrados`)
* **Contexto:** hoje a lista de professores aprovados não oferece botão para remover/desativar docentes que saíram da escola (evitando crescimento indefinido da lista ao longo dos anos).
* **Diretrizes técnicas recomendadas:**
  * Preferir **desativação lógica** (`active = 0` / *soft delete*) ou permitir exclusão física apenas quando não houver reservas vinculadas — preservando o histórico e respeitando as chaves estrangeiras `FOREIGN KEY (teacherId/teacher_id) REFERENCES users(id)` em `class_reservations` e `equipment_reservations`.
  * Ao remover ou desativar um usuário, revogar imediatamente todos os seus `refresh_tokens` e impedir novos logins.
  * Manter as travas de segurança existentes: bloqueio de auto-exclusão, proteção da administradora principal (`is_owner = 1`, **Savita Leal**) e mínimo de **2 administradores ativos** (`MIN_APPROVED_ADMINS = 2`).
  * Criar uma rota dedicada (ex.: `DELETE /api/users/:id` ou `PATCH /api/users/:id/status`), **sem** reutilizar `DELETE /api/users/reject/:id` (pois essa rota dispara e-mail com mensagem de *"cadastro rejeitado"*).

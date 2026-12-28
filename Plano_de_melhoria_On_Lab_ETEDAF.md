# Plano de melhoria feito pelo Claude: On Lab / ETEDAF

Revisão do repositório `nite2server-ui/etedaf-onlab` (commit `e9da380`), 28/12/2026. Nada foi executado nem alterado.

## Veredito

A base é boa e **não precisa ser reescrita**. A API é separada em camadas, o banco impede reserva dupla com restrição única, a sessão usa cookies `httpOnly` e já existem CI, testes e documentação.

Os riscos estão em seis pontos, que devem vir antes de qualquer funcionalidade nova:

1. O app Android não está em condições de gerar uma nova versão para a Play Store.
2. O login na web provavelmente falha em iPhone.
3. Há uma brecha que permite rebaixar a administradora principal.
4. As regras de reserva existem na tela, mas não no servidor.
5. O limite de tentativas de login pode bloquear a escola inteira.
6. Há exposição de dados pessoais, e a política de privacidade não corresponde ao sistema.

**Legenda:** P0 = fazer já. P1 = próximo ciclo. P2 = evolução. O esforço é relativo: P (pequeno), M (médio), G (grande).

## P0: corrigir antes de tudo

### 1. Android desatualizado (Mobile, esforço M)

- **Problema:** o projeto mira a API 35. Desde 31/08/2026 a Play Store exige [API 36 para apps e atualizações](https://support.google.com/googleplay/android-developer/answer/11926878).
- **Agravante:** o JavaScript já está no Capacitor 9.2, mas a pasta `android/` continua com `minSdk 23`, `compileSdk 35`, AGP 8.9 e Gradle 8.12. O [Capacitor 9 pede](https://capacitorjs.com/docs/updating/9-0) `minSdk 26`, SDK 37 e AGP 9. A compilação tende a falhar.
- **Ação:** completar a migração nativa e testar em aparelho real.
- **Decisão necessária:** o Capacitor 9 deixa de atender Android 6 e 7. Se houver professores nesses aparelhos, avaliar o Capacitor 8 com alvo 36.

### 2. Sessão em iPhone e Safari (Arquitetura, esforço M)

- **Problema:** o site está em `etedaf.com.br` e a API em `onrender.com`. O cookie de sessão é, portanto, de terceiro (`SameSite=None`), e o Safari bloqueia esse tipo de cookie.
- **Ação:** primeiro, confirmar num iPhone. Depois, fazer a web chamar `/api` no próprio domínio, com um rewrite na Vercel para o Render. O app Android pode continuar usando o endereço atual.
- **Cuidado:** ajustar `vercel.json`, `environment.prod.ts`, CSP e `trust proxy`, para o limite de tentativas não enxergar todos os usuários como um só IP.

### 3. Brecha de autorização (Segurança, esforço P)

- **Problema:** `PUT /api/auth/update-user` não verifica `is_owner`. Com três ou mais administradores, qualquer um deles pode rebaixar ou desaprovar a administradora principal.
- **Ação:** remover a rota, que o frontend não usa, e criar um teste que garanta isso.

### 4. Regras de reserva só na tela (Backend, esforço M)

- **Problema:** a API aceita qualquer data (passada ou daqui a anos) e qualquer texto como horário. `Aula 1` e `Aula 01` passam como horários diferentes e furam o controle de conflito. A data de criação vem do cliente.
- **Ação:** validar no servidor a lista de aulas, a data real e a janela permitida. Gerar os carimbos de data no servidor. Antes de ativar, verificar se já há dados fora do padrão.

### 5. Bloqueio de login na escola (Backend, esforço P)

- **Problema:** login e cadastro dividem um limite de 20 tentativas a cada 15 minutos por IP, contando também os logins corretos. Na mesma rede Wi-Fi, o 21º professor seria barrado.
- **Ação:** limitar por e-mail e IP, não contar sucessos, separar o cadastro e conferir qual IP a API realmente vê no Render.

### 6. Privacidade e LGPD (Privacidade, esforço P a M)

| Problema | Ação |
| --- | --- |
| O Sentry grava sessões com `maskAllText: false`, o que envia nomes, e-mails e textos das telas | Mascarar tudo (P) |
| O token de redefinição de senha vai na URL e pode ser capturado pelo Sentry | Filtrar URLs antes do envio (P) |
| A política diz que não há compartilhamento com terceiros e não cita Sentry, Resend, Turso, Render, Vercel nem a coleta do nome | Reescrever a política e revisar o formulário de dados da Play Store |
| Promete excluir a conta em 7 dias, mas não há tela para isso | Criar exclusão ou anonimização no sistema (M) |
| O repositório abre sem login e o `MIGRACAO_PRODUCAO.md` traz nomes, total de usuários, nome do banco e contas internas | Tornar privado ou limpar o documento e avaliar o histórico |
| O portal publica nomes de estagiários e convidados | Registrar a autorização de cada pessoa |

## P1: confiabilidade e experiência

### Problemas que o professor sente (Produto e UX)

| Problema | Proposta | Esforço |
| --- | --- | --- |
| A agenda vai de sábado a sexta. Na sexta só dá para reservar o próprio dia, e dias já passados continuam selecionáveis | Confirmar a regra com a escola. Sugestão: próximos 14 dias, sem passado | P |
| Enquanto carrega, o calendário mostra aulas de outra data ou todas como livres | Limpar a lista, mostrar carregamento e cancelar a consulta anterior | P |
| Na falha ou sem salas, a tela fica em “Carregando salas...” para sempre | Estados separados de erro e vazio, com “Tentar novamente” | P |
| Horário ocupado some, e o professor não vê quem reservou | Mostrar como ocupado, com o nome | M |
| “Minhas Reservas” mostra todo o histórico, do mais antigo ao mais novo, e permite cancelar o que já passou | Separar “Próximas” e “Anteriores” | P |
| “Agendamentos” lista 30 dias por sala com “Ver detalhes (0)” e ignora equipamentos | Grade semanal com salas e equipamentos | G |
| Entrar no celular derruba a sessão do computador | Permitir uma sessão por dispositivo | P |
| Conta pendente recebe “E-mail ou senha incorretos” | Após validar a senha, informar “aguardando aprovação” | P |
| Administrador não é avisado de cadastro novo; professor não é avisado de cancelamento ou manutenção | Avisos por e-mail e lista de reservas afetadas | M |
| A exportação CSV provavelmente não funciona no app, e aceita fórmulas digitadas em campos | Usar o compartilhamento nativo e neutralizar `= + - @` | P |
| A tela mostra “Home”, “Teacher” e “admin” | Padronizar em português | P |

### Direção de design (Chefe de Design)

**Diagnóstico:** hoje parecem dois produtos. O portal segue o material do Canva (azul-marinho, amarelo, modo escuro e ajuste de fonte). O On Lab usa outro azul e componentes quase no padrão.

- **Uma identidade só (M):** um conjunto de cores, tipografia e espaçamentos para portal e app. Partir do azul-marinho `#1f2478` com amarelo como destaque; vermelho apenas para ações destrutivas e verde para “livre”.
- **Início útil (M):** trocar os cartões de menu por “minhas próximas reservas” e um botão grande “Reservar”.
- **Reserva em uma tela (G):** grade de aulas por espaço. Tocar num horário livre abre um painel curto, já com a última disciplina e turma usadas.

```
Ter 29/12    Lab. Informática   Auditório     Espaço CRIA
Aula 01      Livre              Prof. Ana     Livre
Aula 02      Minha reserva      Livre         Manutenção
```

No celular, mostrar um espaço por vez, com os dias em abas.

- **Acessibilidade (M):** o cinza `#92949c` sobre branco tem contraste perto de 3:1, abaixo dos 4,5:1 para texto pequeno. Há botões só com ícone sem rótulo, cartões clicáveis que não funcionam por teclado, texto justificado e carrossel sem botão de pausa nem respeito a “reduzir movimento”.
- **Login (P):** botão de mostrar senha e `autocomplete` para o gerenciador de senhas.
- **Marca (P):** o portal usa o logotipo e o nome oficiais da escola e, ao mesmo tempo, se declara não institucional. Obter autorização por escrito, pelo risco de reprovação na Play Store. A página de exclusão manda procurar a secretaria, o que reforça a contradição.
- **Validação:** testar o novo fluxo com cerca de cinco professores antes de construir tudo.

### Backend e dados

| Item | Ação | Esforço |
| --- | --- | --- |
| Os controladores capturam erros e respondem 500 **sem registrar nada**, então falhas não chegam ao log nem ao Sentry | Centralizar no `errorHandler` | M |
| Token de renovação vencido vale até o fim do dia (UTC), porque compara formatos de data diferentes | Padronizar o formato | P |
| A troca do token não é atômica, e duas abas podem derrubar a sessão | `DELETE ... RETURNING` e uma pequena tolerância | P |
| “Rejeitar” também apaga usuário já aprovado, inclusive o próprio administrador | Restringir a pendentes e criar “desativar” | M |
| CORS aceita endereços `localhost` em produção | Manter só o que o app precisa (`https://localhost`) | P |
| A API inicia sem checar segredos, e o de redefinição pode cair no principal | Falhar na inicialização | P |
| Senha mínima de 6 e cadastro que revela se o e-mail existe | Mínimo de 8 e resposta genérica | P |
| A listagem sem filtro devolve todo o histórico | Filtro obrigatório ou paginação | P |
| Aulas e turmas fixas no código, e turmas mudam todo ano | Tabelas no banco com tela de gestão | M |
| Migração sem versões e sem rotina de restauração testada | Migrações numeradas, backup automático e teste de restauração | M |
| `/health` não testa o banco | Incluir verificação do Turso | P |

### Qualidade e operação (QA e DevOps)

- **Testar o banco de verdade (M):** os testes de integração usam um banco simulado. Rodar contra um SQLite temporário, inclusive com duas reservas simultâneas.
- **E2E do fluxo principal (M):** hoje a API é interceptada. Cobrir entrar, reservar, conflitar e cancelar com a API real.
- **Acessibilidade no CI (P):** o teste só falha em violação “critical”; incluir “serious”, que abrange contraste.
- **Ambientes (M):** criar homologação e separar o Sentry de desenvolvimento do de produção, hoje com o mesmo DSN.
- **Cold start (P):** o próprio changelog cita 30 a 50 segundos no Render gratuito. Um plano pago é a melhoria de experiência mais barata.
- **Cabeçalhos da web (P):** configurar na Vercel e retirar `localhost` da CSP de produção.
- **Dependências (P):** tratar os 13 branches abertos pelo Dependabot, um grupo por vez.

## P2: arquitetura e evolução

### Organização do código

- Remover `android/app/debug-v2/`, um build antigo desempacotado que soma **1.905 dos 2.350 arquivos** versionados (P).
- Apagar logotipos antigos e a skill de boas práticas de **React** em `.agents/`, que pode confundir agentes de IA num projeto Angular (P).
- Unificar os testes em Vitest e Playwright, aposentando o Karma (M).
- Migrar aos poucos para componentes standalone e signals, tela por tela, junto do redesign (G).
- Tirar os textos do portal do HTML para um arquivo de conteúdo (P).
- Renomear `...-main` para `apps/api` e `apps/web`, ajustando Render, Vercel e CI (P).

### Funcionalidades a considerar (Produto)

- Reserva recorrente (“toda terça, Aula 03”).
- Relatório de uso por sala e equipamento, útil para mostrar resultados do NITE².
- Aviso de defeito em equipamento pelo próprio professor.
- Histórico de cancelamentos para o administrador, já que o banco o grava.

## Ordem de execução

| Fase | Conteúdo | Pronto quando |
| --- | --- | --- |
| 0. Contenção | Brecha do `update-user`, máscara do Sentry, limite de login, repositório | Testes cobrem as correções e não há dado pessoal exposto |
| 1. Plataforma | iPhone, validação no servidor, registro de erros, backup, Android | Login funciona em iPhone e o `.aab` novo passa no teste interno |
| 2. Experiência | Bugs de calendário, identidade única, nova grade, acessibilidade | Professores reservam sem ajuda no teste de uso |
| 3. Evolução | Limpeza, modernização, recorrência, relatórios | Definido pelo uso real |

Cada item deve virar uma issue com critério de aceite e um PR pequeno. Mudanças de banco continuam exigindo backup e aprovação humana, como manda o `AGENTS.md`.

## Perguntas para a escola e a coordenação

1. A janela de sábado a sexta é uma regra desejada?
2. Um professor pode reservar dois espaços na mesma aula?
3. Há professores com iPhone ou com Android 6 e 7?
4. Quem mantém o sistema quando os estagiários saírem?
5. Existe autorização para usar o nome e o logotipo da escola?

## Limites desta análise

A análise foi feita pela leitura do código, da documentação e do PDF do Hub. Não houve acesso a produção, Sentry, Play Console ou banco, nem execução de testes e auditoria de dependências. Devem ser confirmados na prática o comportamento no iPhone, a compilação Android e a exportação no app.

# Plano de melhoria feito pelo ChatGPT: On Lab / ETEDAF

A base tem boas decisões: API organizada em camadas, reservas com slots únicos e transações, sessões em cookies httpOnly, testes de integração e um CI amplo. Há, porém, três riscos que eu trataria antes de ampliar o uso: telemetria sem mascaramento suficiente, uma rota administrativa que contorna a proteção da administradora principal e credenciais padrão no seed sem bloqueio de produção.
Achados prioritários
Prioridade	Achado e evidência	Recomendação
P0 — Privacidade	O Sentry Replay está ativo na configuração de produção: maskAllText: false, amostragem de 10% das sessões e 100% das sessões com erro em main.ts e environment.prod.ts. A política de privacidade não descreve esse processamento e afirma que não há compartilhamento com terceiros.	Mascarar texto e dados em todas as telas com informações de usuários e reservas; excluir login, redefinição e gestão do Replay; rever amostragem e retenção. Atualizar a política com os dados coletados e os prestadores envolvidos.
P1 — Autorização	A rota PUT /api/auth/update-user segue para authController.updateUser (rotas, controlador). Esse caminho altera papel e aprovação sem verificar is_owner, embora a proteção exista na rota mais nova de usuários e seja uma regra explícita do AGENTS.md.	Remover o caminho legado, se não for necessário, ou aplicar nele as mesmas regras da rota principal. Criar regressão específica para a rota legada.
P1 — Seed de produção	Se a tabela users estiver vazia, seed.js cria administradores e professor com senhas públicas padrão. O runbook alerta para não executar nessas condições, mas o próprio código não bloqueia produção.	Fazer o seed recusar NODE_ENV=production por padrão. Exigir modo de demonstração explícito e credenciais fornecidas, sem senhas de fallback.
P1 — Integridade de dados	A validação de date em schemas.js confere o formato, mas aceita datas civis impossíveis. A janela semanal em date.util.ts converte limites locais com toISOString(), o que merece validação específica de fuso.	Validar a data como data real no servidor e manter o contrato de reserva em YYYY-MM-DD sem conversão UTC. Definir também os horários permitidos no backend, em vez de aceitar qualquer string.
P1 — Escala e exportação	As consultas de reservas em reservationRepository.js não aplicam limite máximo. O CSV em agendamentos.page.ts escapa aspas, mas não neutraliza células com prefixos de fórmula em campos preenchidos por usuários.	Adicionar paginação com teto no servidor e limites de período. Neutralizar fórmulas antes da exportação e cobrir isso com testes.
P1 — Operação	/health responde 200 sem verificar banco em server.js. Os testes da API usam um banco simulado em memória, em integration.app.test.js, então não exercitam o schema, as migrações e o comportamento real de constraints.	Separar liveness de readiness, com uma verificação segura da conexão ao banco. Acrescentar testes com banco local temporário para migração limpa, constraints, rollback e restauração.
Também há controles de mínimo de administradores feitos como contar e depois atualizar/excluir, sem uma transação que os torne atômicos. Duas operações simultâneas podem passar pela mesma contagem. A rotação do refresh token também faz leitura e exclusão em etapas separadas em tokenService.js. Recomendo tornar ambas as operações atômicas e testar concorrência.
Plano de trabalho
1. Fechar riscos de segurança e privacidade
- Corrigir o mascaramento do Sentry Replay e atualizar a política de privacidade com um inventário de dados, finalidades, fornecedores e retenção.
- Fechar a brecha de update-user e centralizar regras de papel, aprovação, administradora principal e mínimo de administradores.
- Impedir seed com contas padrão em produção.
- Validar as configurações obrigatórias na inicialização: segredos ausentes ou repetidos devem impedir o servidor de iniciar em produção. Hoje JWT_RESET_SECRET pode herdar JWT_SECRET em appConfig.js.
- Como a sessão usa cookies SameSite=None em produção, documentar e testar explicitamente a defesa contra CSRF: validação de Origin e/ou token anti-CSRF para operações com estado.
- Revisar documentos públicos de migração para remover nomes, dados de usuários e identificadores operacionais que não precisam estar no repositório. O runbook mistura instruções reutilizáveis com informações específicas de contas e pessoas.
2. Reforçar contratos e dados
- Tornar Zod a fonte do contrato HTTP e gerar uma especificação OpenAPI e tipos para o frontend. Hoje schemas e interfaces TypeScript são mantidos em lugares distintos, o que facilita divergência.
- Validar datas civis reais, horários por enumeração do domínio e timestamps de auditoria gerados pelo servidor.
- Limitar consultas e exportações por período; estabilizar paginação e ordenação.
- Tornar atômicos o consumo de refresh tokens e as alterações de administradores.
- Neutralizar conteúdo de CSV para abertura segura em planilhas.
3. Melhorar confiabilidade e entrega
- Criar readiness que verifique as dependências necessárias sem expor detalhes internos.
- Testar migrações em banco local descartável e adicionar cenário de upgrade a partir do schema anterior; manter backup/rollback documentado para produção.
- Ampliar os testes para cobrir as regras de owner pela rota antiga, concorrência, datas inválidas, horários não permitidos, CSRF, seed em produção e paginação.
- O E2E já cobre fluxos úteis, mas o teste de acessibilidade falha apenas em violações críticas do axe e usa API simulada. Incluir também violações sérias, teclado, foco de modais e jornadas completas com backend de teste.
- No CI, avaliar permissões mínimas do token e fixar ações de terceiros por SHA. A configuração atual já é um bom ponto de partida com lint, testes, build, auditoria de dependências e Gitleaks.
4. Evoluir a experiência visual e de uso
- Preservar a identidade visual da escola e a separação clara entre portal, On Lab e TAG. O portal publicado comunica bem as entradas principais e já inclui controles de acessibilidade.
- Consolidar cores, espaçamentos, elevação e estados em tokens. global.scss combina alguns padrões reutilizáveis com valores hardcoded; também vale revisar o padding-top: 3vh da toolbar para usar a área segura do dispositivo.
- Revisar as jornadas de reserva de sala e equipamento em telas pequenas: seleção de data, disponibilidade, confirmação, cancelamento e retorno após erro. Garantir estados de carregamento, vazio, erro com nova tentativa e trava contra duplo envio.
- Fazer uma revisão manual de contraste, zoom, leitores de tela e movimento reduzido; o axe automatizado não cobre esses cenários sozinho.
5. Reduzir ruído na governança
- Definir uma única fonte para o estado atual de produção. O README e o MIGRACAO_PRODUCAO.md têm papéis diferentes, mas as etapas concluídas, URLs e instruções de seed precisam permanecer alinhadas.
- O repositório contém uma referência de boas práticas para React em .agents, enquanto o frontend é Angular/Ionic. Substituí-la por diretrizes pertinentes ou explicar claramente que é apenas referência externa.
- Clarificar a raiz npm: ela orquestra os dois projetos, mas não declara workspaces npm. Documentar essa escolha ou alinhar nome e comandos para não sugerirem uma estrutura diferente.
O que eu manteria
Manteria a arquitetura em camadas da API, a criação de reservas com transações e constraints únicas, os cookies httpOnly, a invalidação de sessões após troca de senha, a separação de falhas entre telas e o pipeline amplo de CI. São fundamentos bons para endurecer e evoluir o produto sem uma reescrita estrutural.

A análise é estática do branch público main e da interface publicada; não confirma configurações internas do Turso, Sentry ou hospedagem, nem substitui a execução posterior dos testes.

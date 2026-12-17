# Contrato de contribuição — dashboard QYRA

Este arquivo é a **fonte da verdade do padrão de trabalho** deste repositório.
Vale para pessoas e para agentes de qualquer modelo. **Leia antes de escrever
qualquer código.** `CLAUDE.md` aponta para cá; não duplique regra entre os dois.

---

## 1. O que é o produto

Painel de desempenho de mídia da QYRA. Reúne, num só lugar, quatro fontes:

| Canal | Origem | Rota |
|---|---|---|
| Meta Ads | Marketing API (Insights) | `/meta-ads` |
| Google Ads | Google Ads API REST (GAQL) | `/google-ads` |
| Google Analytics | GA4 Data API v1beta | `/analytics` |
| Orgânico | Graph API (Instagram/Facebook Insights) | `/organico` |

Hospedagem: **Vercel**, conectada ao GitHub. Todo PR gera deploy de preview.
Domínio de produção previsto: **dashboard.qyra.com.br**, após validação.

---

## 2. Fluxo obrigatório de entrega

### 2.1 Toda tarefa vira uma Issue, classificada

Antes de codar, abra (ou encontre) a Issue. Três tipos, e só três:

| Tipo | Label | Quando usar | Tipo de commit |
|---|---|---|---|
| **Correção** | `correção` | Algo que já existe está errado | `fix:` |
| **Melhoria** | `melhoria` | Algo que funciona pode ficar melhor | `refactor:` `perf:` `style:` `docs:` `test:` |
| **Nova função** | `nova função` | O produto ainda não faz | `feat:` |

Use os templates em `.github/ISSUE_TEMPLATE/`. Issue sem critério de aceite
não está pronta para começar.

### 2.2 Toda entrega vira um Pull Request

Nada entra na `main` por push direto. O PR usa
`.github/pull_request_template.md` e **precisa** conter:

1. **A Issue relacionada** — `Closes #123` na descrição.
2. **O que mudou** — a mudança, não o processo.
3. **Como foi validado** — quais comandos rodaram e qual cenário foi
   exercitado. "Testes passando" sozinho não é validação.
4. **Riscos e limitações** — o que pode quebrar, o que ficou de fora, o que
   depende de configuração externa.
5. **Próximos passos** — o que este PR deixa em aberto.

### 2.3 Commits

Conventional Commits, validados pelo commitlint no `commit-msg`. O tipo do
commit precisa ser coerente com o tipo da Issue (tabela acima).

---

## 3. Portões de qualidade

Rode antes de abrir o PR:

```bash
npm run verify      # tipos + lint + contrato de arquitetura + testes
npm run test:e2e    # percursos de ponta a ponta
```

O que a CI cobra (`.github/workflows/ci.yml`), e por quê:

| Portão | Ferramenta | O que impede |
|---|---|---|
| Tipos | `tsc --noEmit` | Contrato quebrado entre camadas |
| Lint e formatação | **Biome** | Estilo divergente, `any`, import morto, a11y básica |
| Contrato de arquitetura | **dependency-cruiser** | UI importando servidor — vazamento de credencial |
| Código morto | **Knip** | Arquivo, export e dependência sem uso |
| Unitário + integração | **Vitest** | Regressão de cálculo, parsing e rate limit |
| Cobertura | **Codecov** | Código novo sem teste (patch ≥ 80%) |
| End-to-end | **Playwright** | Percurso quebrado, a11y de navegação |
| Performance | **Lighthouse CI** | Estouro do orçamento de bundle e de LCP |
| Dependências | `npm audit` + **gitleaks** | Vulnerabilidade conhecida e segredo no diff |
| Mutação | **Stryker** (semanal) | Teste que passa sem provar nada |

Ganchos locais (husky): `pre-commit` roda lint + tipos + arquitetura;
`commit-msg` valida a mensagem; `pre-push` roda os testes.

---

## 4. Arquitetura

```
src/
  app/          telas e rotas HTTP (Next App Router)
    _shared/    server components compartilhados (pasta privada, fora do roteamento)
    api/v1/     backend HTTP: rate limit, validação, contrato público
  components/   UI — não conhece rede nem segredo
  server/       backend: conectores, OAuth, cache, rate limit
  lib/          puro e compartilhado: tipos, formatação, datas
  mocks/        fixtures determinísticas
```

**Quem pode depender de quem** — cravado em `.dependency-cruiser.cjs` e
verificado na CI:

- `components/` → só `lib/`. **Nunca** `server/`.
- `server/` → `lib/` e `mocks/`. Nunca `components/`.
- `lib/` → nada do projeto. É a base dos dois lados.
- `mocks/` → só `lib/`.
- Nenhum ciclo.

A regra que mais importa é a primeira: é ela que impede uma credencial de ir
parar no bundle do cliente. Um server component que busca dados vive em
`app/_shared/`, não em `components/`.

### Princípios

- **Sem overengineering.** Cache é um `Map` com TTL, não Redis. Rate limit é
  janela fixa em memória. Conector é `fetch`, não SDK com gRPC. Quando um
  desses limites for atingido de verdade, troque — e escreva por quê.
- **Sem gargalo bobo.** Canais são buscados em paralelo; a falha de um não
  derruba os outros. Gráfico entra por `next/dynamic` (Recharts é ~145 kB).
- **DRY com critério.** As quatro telas de canal compartilham `ChannelView`
  porque o *dado* tem a mesma forma, não porque o layout parece igual.
  Abstração com flag de variação é pior que duplicação.
- **Não reconstrua o que existe.** Antes de criar componente, procure em
  `src/components/ui/`. A lista está em `docs/design-system.md`.

### 4.1 Menor mudança completa (Ponytail)

Padrão de escrita de código, adotado de
[Ponytail](https://github.com/DietrichGebert/ponytail) (v5.4.0, licença MIT).
Vale para pessoas e para agentes, em toda tarefa de código.

**Antes de escrever.** Leia a tarefa e o código que ela toca. Liste todo lugar
que a mudança precisa alcançar: quem chama, testes, fixtures, configuração,
exports. Veja o que ela pode quebrar para quem usa: dado destruído ou exposto,
chamada que para de funcionar. Isso é escopo. Função extra não é.

**A menor mudança completa.** Fique com a primeira opção que resolve por inteiro:

1. Precisa existir? Não faça função, opção nem flexibilidade que ninguém
   pediu, e diga em uma linha o que ficou de fora. Pedido vago ("faz um X")
   recebe a menor versão que cumpre o papel principal.
2. Já existe neste repositório (helper, componente, serviço, padrão)? Use do
   jeito que o código ao redor usa.
3. A linguagem ou a plataforma já faz? Use, a menos que o projeto tenha o seu.
   Componente da casa ganha de widget nativo.
4. Uma dependência já instalada faz? Use. Nunca adicione dependência por
   poucas linhas.
5. Cabe em uma linha que se entende de relance? Uma linha.
6. Senão: o mínimo de código que funciona.

- Preguiça na solução, nunca na mudança: termine tudo o que a tarefa exige,
  incluindo quem chama, os testes e as fixtures que a mudança quebra.
- Nada de abstração, wrapper, conversão de tipo, opção, configuração,
  boilerplate ou código "para depois" que ninguém pediu. Apagar ganha de
  acrescentar. Mantenha a estrutura que o repositório já tem: camadas,
  interfaces e convenções.
- Ganha o menor diff que funciona, depois de saber tudo o que ele precisa
  tocar. Uma linha que precisa ser decifrada não é curta.
- Comente só o porquê que o código não mostra, em uma linha.
- Correção de bug: antes de editar, procure todo lugar que chama a função e
  corrija a causa uma vez, no código compartilhado.
- Código movido ou unificado mantém o tratamento de erro e a validação.
- Entre opções do mesmo tamanho, fique com a que acerta nos casos de borda.
- Código enxuto sem conferência está incompleto: lógica nova que não é trivial
  (um desvio, um laço, um parser, dinheiro, segurança) deixa um teste pequeno.
- Atalho com limite conhecido leva um comentário neste formato:
  `shortcut: <o limite>, <quando trocar>`.

**Nunca corte:** validação na fronteira de confiança, tratamento de erro que
evita perda de dado, segurança, acessibilidade e qualquer coisa que foi pedida.

**Ao responder.** Termine com uma ou duas linhas: o que ficou de fora ou não
foi conferido, e o risco que quem pediu precisa saber.

**Revisão e auditoria.** `/ponytail-review` revisa uma mudança e
`/ponytail-audit` audita o repositório inteiro (ambos em `.claude/skills/`).
Os dois só listam achados, do mais grave ao menos grave; não mudam código.

Em conflito com outra seção deste contrato, vale a outra seção: os portões da
seção 3 e o fluxo da seção 2 não mudam.

---

## 5. Design

O visual segue o **QYRA Universo Visual** (estudo de marca). Tokens,
tipografia, grafismos e regras de gráfico estão em **`docs/design-system.md`**.
Não invente cor, raio ou sombra fora dos tokens.

Duas regras que não se negociam:

- **Cor de série segue a entidade, nunca o rank.** Meta Ads é sempre o slot 1;
  filtrar uma série não repinta as outras.
- **Nunca eixo duplo.** Duas grandezas diferentes viram dois painéis.

Toda tela precisa de: estado de carregamento (skeleton com a geometria do
conteúdo real), estado vazio que diz o que fazer, estado de erro com ação de
recuperação, e funcionamento em tema claro e escuro.

---

## 5.1 Texto que aparece na tela

**Nenhuma mensagem nova chega à tela do painel sem aprovação de quem opera.**
Vale para aviso em faixa, estado vazio, rótulo de selo e qualquer texto que o
cliente leia — não só para os que explicam erro.

A tela é apresentada a clientes e à diretoria. Quem decide o que aparece ali é
quem apresenta, não quem escreve o conector. Um aviso explicando uma limitação
da API do Google Ads foi publicado por conta própria e teve de ser removido
depois de já estar no ar.

Limitação técnica, motivo de um número faltar, detalhe de integração: registre
em comentário no código e em `docs/integracoes.md`. O diagnóstico
(`/api/diagnostico/*`, `/api/health`) é o lugar de encanamento — ele já é
restrito a quem opera. Só vira texto na tela quando alguém pedir.

Em código, isso é a diferença entre `avisoOperacao` (não vai para a tela) e
`avisoCliente` (vai). Toda chamada nova a `avisoCliente` precisa de aprovação.

## 6. Segurança e operação

- Segredo só em `src/server/**`, que importa `server-only`. Se um módulo de
  `components/` precisar de dado de API, ele recebe por props.
- Rotas de API têm rate limit e nunca repassam a mensagem crua do provedor —
  ela pode conter identificador de conta.
- Cabeçalhos de segurança (CSP, HSTS, `frame-ancestors 'none'`) em
  `next.config.ts`. `/api/*` responde `no-store`.
- Nada de `console.log` em código de produção (`console.error`/`warn` são
  permitidos). O Biome cobra.
- Variáveis novas entram em `src/server/env.ts` (validadas por zod) e em
  `.env.example`. Nunca em `NEXT_PUBLIC_*` se forem segredo.

---

## 7. Documentação

| Arquivo | Conteúdo |
|---|---|
| `README.md` | Como rodar, scripts, visão geral |
| `AGENTS.md` | Este contrato |
| `docs/design-system.md` | Tokens, tipografia, componentes, regras de gráfico |
| `docs/utm.md` | Padrão de UTM — o que a tabela de origem do Analytics lê |
| `docs/captura-fbc.md` | Como o identificador de clique chega ao negócio — o teto da atribuição na Meta |
| `docs/ponte-captura.md` | O desvio que liga clique e venda pelo `cliente_id`, sem depender do questionário |
| `docs/funil-lp.md` | O funil do questionário das LPs de planos: o que a LP manda e o que a tela de Comportamento mostra |
| `docs/arquitetura.md` | Camadas, fluxo de dados, decisões |
| `docs/integracoes.md` | Como obter credencial de cada plataforma |
| `docs/qualidade.md` | Esteira, observabilidade, orçamento de performance |
| `docs/deploy.md` | Vercel, ambientes, domínio |
| `docs/historico.md` | Por que o painel é assim, e como retomar numa máquina nova |
| `docs/seguranca.md` | Modelo de ameaça, achados abertos e parâmetros de acesso |
| `docs/legal/` | Termos de uso e política de privacidade (**pendentes de aprovação jurídica**) |

Mudou o comportamento? Atualize a doc no mesmo PR.

---

## 8. Como reportar ao cliente

Vale para qualquer agente que trabalhe neste repositório conversando com quem
mantém o painel.

**Relate resultado e ação, não processo.** O que entra na resposta:

1. **O que mudou no produto** — o que a tela passa a mostrar, o que passou a
   funcionar, o que quebrou.
2. **O que ele precisa fazer** — numerado, com o link e o botão. Se não há nada,
   diga "nada pendente" e pare.
3. **O que ele precisa saber para decidir** — risco, limitação, número que
   contradiz o que ele esperava.

O que **não** entra: narração de passo a passo interno, lista de arquivos
tocados, qual comando foi rodado, qual teste passou, como o conflito foi
resolvido, e qualquer explicação de mecânica que não muda a decisão dele. Isso
tudo já vive no PR e no commit, que é onde se procura quando se procura.

**Ele toca vários projetos ao mesmo tempo.** Uma resposta que exige rolar para
achar a ação custa mais do que uma que diz a ação na primeira linha.

**Pendência é para resolver, não para anunciar.** Se dá para fazer, faça e
relate o resultado. Só vire pergunta o que é decisão dele de verdade — e aí
pergunte com as opções prontas, não com o problema em aberto.

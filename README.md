# facebook-leads-sdk

SDK TypeScript para integrar **Meta Lead Ads** ao seu CRM usando o backend **meta-leads-core** (Express + Prisma). Este repositório é **somente a SDK**; o servidor fica no projeto meta-leads-core (ou no seu fork). O pacote **não** chama diretamente os ~200 endpoints da Graph API do Facebook Business: ele expõe **apenas as operações de negócio** que o servidor já consolidou (OAuth, webhooks, listagem de leads/formulários/páginas, etc.).

Repositório: [github.com/CaioRutka/facebook-leads-sdk](https://github.com/CaioRutka/facebook-leads-sdk).

- **Zero dependências de runtime** — usa `fetch` nativo (Node.js 18+).
- **Facade de alto nível** — `FacebookSDK` expõe métodos simples (`getLeads()`, `getPages()`, …) e retorna sempre `{ success: true, data }` ou `{ success: false, error, details? }` — **sem exceções** nas chamadas da facade.
- **Erros tipados (cliente avançado)** — com `MetaLeadsClient`, sucesso retorna dados tipados; falha lança `MetaLeadsApiError` ou `MetaLeadsNetworkError`.
- **Retry** — falhas transitórias (rede, 5xx) são repetidas com backoff exponencial (configurável).
- **Tokens Meta** — o **access token de usuário/página fica no servidor** meta-leads-core. A SDK pode, opcionalmente, usar um **`TokenStore`** para guardar **metadados** (ex.: data de expiração obtida via `GET /api/companies/:id`) e receber alertas com `onTokenExpiring`.

> **Requisito:** um servidor meta-leads-core em produção (ou staging) com `DATABASE_URL`, app Meta e webhooks configurados.

---

## Instalação

Do npm (após publicar):

```bash
npm install facebook-leads-sdk
```

Direto do GitHub (sem publicar no npm):

```bash
npm install github:CaioRutka/facebook-leads-sdk
```

(O script `prepare` roda `npm run build` após clonar.)

Localmente, na pasta do pacote: `npm install` e `npm run build` (gera `dist/` em CommonJS).

---

## Quick start

### 1. Criar empresa (ainda sem `apiKey`)

```typescript
import { FacebookSDK } from "facebook-leads-sdk";

const created = await FacebookSDK.createCompany({
  baseUrl: "https://sua-api-meta-leads.com",
  name: "Cliente X",
  webhookUrl: "https://seu-crm.com/api/facebook-leads", // opcional
});

if (!created.success) {
  console.error(created.error, created.details);
  process.exit(1);
}

console.log("Guarde em lugar seguro:", created.data.apiKey);
console.log("companyId:", created.data.id);
```

### 2. Facade — uso diário (`FacebookSDK`)

Cada método retorna **`{ success: true, data }`** ou **`{ success: false, error, details? }`**. A facade **não lança** exceções por falha de API/rede (use `success`).

```typescript
import { FacebookSDK } from "facebook-leads-sdk";

const fb = new FacebookSDK({
  baseUrl: "https://sua-api-meta-leads.com",
  apiKey: "mk_...", // da etapa anterior
  companyId: "uuid-da-empresa",
  // opcional: tokenStore, onTokenExpiring, onAuthError — ver seções abaixo
});

const profile = await fb.getCompany();
if (profile.success) {
  console.log("Facebook conectado:", profile.data.facebookConnected);
  console.log("Token expira em:", profile.data.tokenExpiresAt);
} else {
  console.error(profile.error);
}

const oauthUrl = fb.getOAuthUrl(); // string — abra no browser para OAuth Meta

const webhook = await fb.setWebhookUrl("https://seu-crm.com/api/facebook-leads");
if (!webhook.success) console.error(webhook.error);

const leads = await fb.getLeads({ page: 1, limit: 20 });
if (leads.success) {
  console.log(leads.data.leads, leads.data.total);
}

const pages = await fb.getPages();
const forms = await fb.getForms();
if (forms.success && forms.data.length > 0) {
  const detail = await fb.getFormDetails(forms.data[0].id);
  if (detail.success) console.log(detail.data);
}

const health = await fb.checkHealth();
```

---

## Facade — métodos de alto nível

| Método | Retorno (`SdkResult<T>`) |
|--------|--------------------------|
| `FacebookSDK.createCompany(params)` | `CreateCompanyResponse` |
| `fb.getCompany()` | `CompanyDetails` |
| `fb.getLeads({ page?, limit? })` | `PaginatedLeads` |
| `fb.getPages()` | `PageList` |
| `fb.getForms()` | `FormSummary[]` |
| `fb.getFormDetails(formId)` | `FormDetails` |
| `fb.setWebhookUrl(url)` | `void` |
| `fb.getWebhookUrl()` | `string \| null` |
| `fb.getOAuthUrl()` | `string` (síncrono) |
| `fb.checkHealth()` | `{ status, service, timestamp }` |

---

## Advanced: `MetaLeadsClient`

A API de baixo nível continua disponível: sub-recursos (`client.leads.list`, `client.companies.get`, …). Em erro, **lança** `MetaLeadsApiError` / `MetaLeadsNetworkError` — use `try/catch`.

```typescript
import { MetaLeadsClient } from "facebook-leads-sdk";

const client = new MetaLeadsClient({
  baseUrl: "https://sua-api-meta-leads.com",
  apiKey: "...",
  companyId: "...",
});

try {
  const profile = await client.companies.get();
  const { leads } = await client.leads.list({ page: 1, limit: 20 });
  await client.webhook.setUrl("https://seu-crm.com/api/facebook-leads");
} catch (e) {
  // MetaLeadsApiError / MetaLeadsNetworkError
}
```

---

## Abstração de “endpoints”

| Método SDK | REST meta-leads-core | Observação |
|------------|----------------------|------------|
| `FacebookSDK.createCompany` / `MetaLeadsClient.createCompany` | `POST /api/companies` | Cria tenant + `apiKey` |
| `fb.getCompany()` / `client.companies.get()` | `GET /api/companies/:id` | Status OAuth, páginas, expiração do token (servidor) |
| `fb.setWebhookUrl` / `getWebhookUrl` / `client.webhook.*` | `PATCH` / (via `GET` company) | URL para onde o core envia cada lead |
| `fb.getLeads` / `client.leads.list` | `GET /api/companies/:id/leads` | Leads persistidos |
| `fb.getPages` / `client.pages.list` | `GET /api/companies/:id/pages` | Páginas ligadas ao tenant |
| `fb.getForms` / `client.forms.list` | `GET /api/companies/:id/forms` | Agrega formulários das páginas (Graph no servidor) |
| `fb.getFormDetails` / `client.forms.get` | `GET /api/companies/:id/forms/:formId` | Detalhe + perguntas |
| `fb.getOAuthUrl` / `client.auth.getOAuthUrl()` | — | Monta URL do `GET /auth/meta` no seu core |
| `fb.checkHealth` / `client.health()` | `GET /health` | Disponibilidade |

Com **`MetaLeadsClient`**, em caso de erro da API REST do meta-leads-core a SDK lança `MetaLeadsApiError` com `status` e `body` parseados.

---

## Gestão de autenticação

- **Chamadas à API do core:** header `x-api-key` (enviado automaticamente).
- **OAuth Meta:** o usuário acessa `client.auth.getOAuthUrl()`; o **core** troca o `code`, gera token de longa duração, grava no banco e inscreve as páginas em `leadgen`.
- **401:** antes de propagar o erro, a SDK chama `onAuthError` (se configurado).

```typescript
const client = new MetaLeadsClient({
  baseUrl: "...",
  apiKey: "...",
  companyId: "...",
  onAuthError: (err) => {
    console.warn("Falha de autenticacao na API:", err.status, err.message);
  },
});
```

---

## Armazenamento de dados (`TokenStore`)

```typescript
import type { TokenStore, TokenStoreData } from "facebook-leads-sdk";
```

(Exemplo `PostgresTokenStore` e tabela sugerida — igual à documentação anterior; implemente `get` / `save` / `delete`.)

Para testes, use `InMemoryTokenStore` exportado pelo pacote.

---

## Receber leads no CRM (webhook)

```typescript
import express from "express";
import {
  createLeadWebhookHandler,
  extractField,
  extractAllFields,
} from "facebook-leads-sdk";
```

---

## Tratamento de erros

- **`FacebookSDK`:** trate pelo campo `success`; em `success: false`, use `error` (e opcionalmente `details`).
- **`MetaLeadsClient`:** importe e use em `catch`:

```typescript
import {
  MetaLeadsApiError,
  MetaLeadsNetworkError,
} from "facebook-leads-sdk";
```

- **4xx:** sem retry (exceto tratamento de `401` com `onAuthError`).
- **5xx / rede / timeout:** até `retries` tentativas (padrão 3), backoff 1s → 2s → 4s.

---

## Publicar no npm

```bash
npm login
npm run build
npm publish --access public
```

Pacote npm: `facebook-leads-sdk` (publicar com `npm publish` após login).

---

## Licença

MIT

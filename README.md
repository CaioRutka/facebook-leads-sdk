# facebook-leads-sdk

SDK TypeScript para integrar **Meta Lead Ads** ao seu CRM usando o backend **meta-leads-core** (Express + Prisma). Este repositório é **somente a SDK**; o servidor fica no projeto meta-leads-core (ou no seu fork). O pacote **não** chama diretamente os ~200 endpoints da Graph API do Facebook Business: ele expõe **apenas as operações de negócio** que o servidor já consolidou (OAuth, webhooks, listagem de leads/formulários/páginas, etc.).

Repositório: [github.com/CaioRutka/facebook-leads-sdk](https://github.com/CaioRutka/facebook-leads-sdk).

- **Zero dependências de runtime** — usa `fetch` nativo (Node.js 18+).
- **Erros tipados** — você não precisa inspecionar `response.status === 200`; sucesso retorna dados tipados, falha lança `MetaLeadsApiError` ou `MetaLeadsNetworkError`.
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

### 1. Criar empresa (ainda sem `apiKey` no client)

```typescript
import { MetaLeadsClient } from "facebook-leads-sdk";

const company = await MetaLeadsClient.createCompany({
  baseUrl: "https://sua-api-meta-leads.com",
  name: "Cliente X",
  webhookUrl: "https://seu-crm.com/api/facebook-leads", // opcional
});

console.log("Guarde em lugar seguro:", company.apiKey);
console.log("companyId:", company.id);
```

### 2. Cliente para o dia a dia

```typescript
const client = new MetaLeadsClient({
  baseUrl: "https://sua-api-meta-leads.com",
  apiKey: company.apiKey,
  companyId: company.id,
  // opcional — ver secao Token Store
  // tokenStore: new InMemoryTokenStore(),
  // onTokenExpiring: (daysLeft) => { ... },
});

const profile = await client.companies.get();
console.log("Facebook conectado:", profile.facebookConnected);
console.log("Token expira em:", profile.tokenExpiresAt);

const oauthUrl = client.auth.getOAuthUrl();
// envie esse URL ao usuario para concluir o login na Meta

await client.webhook.setUrl("https://seu-crm.com/api/facebook-leads");

const { leads, total, totalPages } = await client.leads.list({ page: 1, limit: 20 });
const { pages } = await client.pages.list();
const forms = await client.forms.list();
const detail = await client.forms.get(forms[0].id);

const ok = await client.health();
```

Você **não** precisa tratar manualmente `200` vs `400`: em caso de erro da API REST do meta-leads-core, a SDK lança `MetaLeadsApiError` com `status` e `body` parseados.

---

## Abstração de “endpoints”

| Método SDK | REST meta-leads-core | Observação |
|------------|----------------------|------------|
| `MetaLeadsClient.createCompany(...)` | `POST /api/companies` | Cria tenant + `apiKey` |
| `client.companies.get()` | `GET /api/companies/:id` | Status OAuth, páginas, expiração do token (servidor) |
| `client.webhook.setUrl` / `getUrl` | `PATCH` / (via `GET` company) | URL para onde o core envia cada lead |
| `client.leads.list` | `GET /api/companies/:id/leads` | Leads persistidos |
| `client.pages.list` | `GET /api/companies/:id/pages` | Páginas ligadas ao tenant |
| `client.forms.list` | `GET /api/companies/:id/forms` | Agrega formulários das páginas (Graph no servidor) |
| `client.forms.get` | `GET /api/companies/:id/forms/:formId` | Detalhe + perguntas |
| `client.auth.getOAuthUrl()` | — | Monta URL do `GET /auth/meta` no seu core |
| `client.health()` | `GET /health` | Disponibilidade |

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

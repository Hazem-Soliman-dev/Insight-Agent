# InsightAgent — Agentic Business Intelligence System

AI-powered business intelligence platform — upload CSV files, ask questions in plain English, and get instant read-only SQL, interactive visualizations, and exportable reports.

**Live Demo:** [insight-agent-frontend-lilac.vercel.app](https://insight-agent-frontend-lilac.vercel.app)  
**Live API Health:** [insightagent-backend-production.up.railway.app/api/health](https://insightagent-backend-production.up.railway.app/api/health)

[![Next.js](https://img.shields.io/badge/Next.js-16-000000?style=for-the-badge&logo=nextdotjs&logoColor=white)](https://nextjs.org/)
[![NestJS](https://img.shields.io/badge/NestJS-11-E0234E?style=for-the-badge&logo=nestjs&logoColor=white)](https://nestjs.com/)
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL-316192?style=for-the-badge&logo=postgresql&logoColor=white)](https://www.postgresql.org/)
[![Prisma](https://img.shields.io/badge/Prisma-39827B?style=for-the-badge&logo=prisma&logoColor=white)](https://www.prisma.io/)
[![Clerk](https://img.shields.io/badge/Clerk-6C47FF?style=for-the-badge&logo=clerk&logoColor=white)](https://clerk.com/)
[![Polar](https://img.shields.io/badge/Polar-4C3EF7?style=for-the-badge&logo=polar&logoColor=white)](https://polar.sh/)
[![TypeScript](https://img.shields.io/badge/TypeScript-007ACC?style=for-the-badge&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)

## Key Features

- **Multi-File CSV Upload & Cleaning**: Drag-and-drop CSVs (up to 20 MB) with column deduplication, currency/comma/percent normalization (`$1,250.50` -> numeric-safe values), and atomic staging-table replacement on re-upload.
- **1-Click Sample E-Commerce Dataset**: Try the platform instantly with bundled `customers.csv` and `orders.csv` datasets.
- **Read-Only SQL Sandbox & Multi-Tenant Security**: Strict ownership checks on every endpoint, project-scoped table allowlisting (blocking system catalogs and app tables), single-statement enforcement, and read-only PostgreSQL transactions with `statement_timeout`.
- **AI-Powered Text-to-SQL & Follow-Ups**: Powered by Groq (`openai/gpt-oss-120b` with automatic fallback) with compact sample-row context, smart `JOIN` inference, auto-retry SQL repair, and conversation history for follow-up questions.
- **Persistent Chat History & Smart Caching**: Saved `QueryMessage` threads per project with schema-versioned Redis cache keys (`0` credits charged on cache hits or failed queries, automatic credit refunds).
- **Interactive Chart Switcher & Safe Exports**: Switch between **Bar**, **Line**, **Area**, and **Pie** charts client-side without extra credits, export full results to RFC-4180 **CSV**, or generate XSS-safe printable **PDF** reports.
- **Clerk Auth & Polar Credits**: Fresh async Clerk JWT interceptor, Polar pay-as-you-go credit packs with idempotent webhook fulfillment (`externalId`), atomic credit deduction, transaction ledger on `/usage`, and real DB-aggregated Admin analytics.

## Tech Stack

### Backend (`InsightAgent-Backend` — Deployed on Railway)
- **NestJS 11** + **TypeScript**
- **Prisma 6** + **PostgreSQL** (Neon)
- **Groq SDK** (`openai/gpt-oss-120b` & `openai/gpt-oss-20b` with automatic fallback)
- **Clerk Backend SDK** for JWT verification & user sync
- **Polar SDK** for checkout sessions & signed webhook verification
- **Redis** caching (`cache-manager-redis-yet`) with graceful memory fallback
- **Helmet**, **Compression**, and split **Rate Limiting** (`300/15m` general, `30/15m` AI queries)

### Frontend (`InsightAgent-Frontend` — Deployed on Vercel)
- **Next.js 16 (App Router + Turbopack)** & **React 19**
- **Clerk Next.js** auth components & async `getToken()` Axios integration
- **Tailwind CSS v4** & **Shadcn/UI (Radix UI)**
- **Recharts** interactive visualizations with OKLCH dark-mode theming
- **React Dropzone** for drag-and-drop CSV uploads

## Quick Start Setup

1. **Install dependencies**
   ```bash
   cd InsightAgent-Backend && npm install
   cd ../InsightAgent-Frontend && npm install
   ```

2. **Configure Backend Environment (`InsightAgent-Backend/.env`)**
   ```env
   DATABASE_URL="postgresql://user:password@host:port/database?sslmode=require"
   DIRECT_URL="postgresql://user:password@host:port/database?sslmode=require"
   GROQ_API_KEY="your_groq_api_key_here"
   PORT=3001
   NODE_ENV=development
   REDIS_URL="redis://default:password@host:port"
   ALLOWED_ORIGINS=http://localhost:3000
   ALLOWED_ORIGIN_PATTERNS=^https://insight-agent-front.*-hazem-solimans-projects-3629e232\.vercel\.app$
   FRONTEND_URL=http://localhost:3000

   CLERK_PUBLISHABLE_KEY="your_clerk_pub_key"
   CLERK_SECRET_KEY="your_clerk_secret_key"

   POLAR_SERVER=sandbox
   POLAR_ACCESS_TOKEN="your_polar_token"
   POLAR_ORGANIZATION_ID="your_polar_org_id"
   POLAR_WEBHOOK_SECRET="your_polar_webhook_secret"
   POLAR_STARTER_PRODUCT_ID="your_product_id_starter"
   POLAR_GROWTH_PRODUCT_ID="your_product_id_growth"
   POLAR_POWER_PRODUCT_ID="your_product_id_power"
   ```

3. **Run Prisma Migrations**
   ```bash
   cd InsightAgent-Backend
   npx prisma migrate deploy
   ```

4. **Configure Frontend Environment (`InsightAgent-Frontend/.env.local`)**
   ```env
   NEXT_PUBLIC_API_URL=http://localhost:3001
   NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY="your_clerk_pub_key"
   CLERK_SECRET_KEY="your_clerk_secret_key"
   NEXT_PUBLIC_CLERK_SIGN_IN_URL=/login
   NEXT_PUBLIC_CLERK_SIGN_UP_URL=/register
   NEXT_PUBLIC_CLERK_SIGN_IN_FORCE_REDIRECT_URL=/
   NEXT_PUBLIC_CLERK_SIGN_UP_FORCE_REDIRECT_URL=/
   ```

5. **Run Development Servers**
   ```bash
   npm run dev:backend   # http://localhost:3001/api
   npm run dev:frontend  # http://localhost:3000
   ```

## Monorepo Scripts (Root `package.json`)

| Script | Purpose |
|---|---|
| `npm run dev:backend` / `dev:frontend` | Start local dev servers |
| `npm run build:backend` / `build:frontend` | Production builds (`prisma generate && nest build` / `next build`) |
| `npm run lint:backend` / `lint:frontend` | Run ESLint checks |
| `npm run test:backend` | Run backend Jest unit tests |

## API Endpoints

All endpoints except `/api/health`, `/api/subscription/plans`, and `/api/polar/webhook` require a valid Clerk Bearer JWT.

| Category | Method | Endpoint | Description |
|---|---|---|---|
| **Health** | GET | `/api/health` | Service & PostgreSQL connectivity probe |
| **Projects** | POST | `/api/projects` | Create a new project |
| | GET | `/api/projects` | List current user's projects |
| | GET | `/api/projects/:id` | Fetch project details & table metadata |
| | GET | `/api/projects/:id/tables` | Get project table metadata |
| | GET | `/api/projects/:id/messages` | Load persisted project chat history |
| | DELETE | `/api/projects/:id/messages` | Clear project chat history |
| | PATCH | `/api/projects/:id` | Rename / update project |
| | DELETE | `/api/projects/:id` | Delete project & drop its dynamic tables |
| **Upload** | POST | `/api/upload` | Upload/replace CSV into project scope (max 20 MB) |
| | DELETE | `/api/upload/:projectId/:tableName` | Drop table & remove metadata |
| **Agent** | POST | `/api/agent/query` | Execute natural-language query in read-only SQL sandbox |
| | GET | `/api/agent/preview/:projectId/:tableName` | Preview table rows (clamped `1..100`) |
| **Subscription** | GET | `/api/subscription/usage` | Usage stats, balance & recent 20 transactions |
| | GET | `/api/subscription/plans` | Available credit packs |
| | POST | `/api/subscription/checkout` | Create Polar checkout session (supports `returnPath`) |
| **Polar Webhooks** | POST | `/api/polar/webhook` | Signed, idempotent credit fulfillment |
| **Users / Admin** | GET / PATCH | `/api/users/me` | View or update profile |
| | GET | `/api/users/stats` | Real DB-aggregated totals, 6-month growth & 30-day query volume |
| | GET / PATCH / DELETE | `/api/users`, `/:id`, `/:id/credits`, `/:id/role` | Paginated admin management |

## Deployment Architecture

Both production apps deploy directly from this single GitHub monorepo:
- **Vercel** (`Root Directory: InsightAgent-Frontend`) — auto-deploys frontend changes & PR preview URLs.
- **Railway** (`Root Directory: /InsightAgent-Backend`) — runs `npx prisma migrate deploy && exec node dist/src/main`.

## Testing & Verification

Use the built-in **Try Sample Project** button or upload `sample_data/customers.csv` and `sample_data/orders.csv`, then ask:
> *"List email of customers who spent more than $1000 total"*

The agent automatically joins `customers.id = orders.customer_id`, casts numeric columns safely, renders an interactive chart (switchable across Bar/Line/Area/Pie), and provides follow-up recommendations plus CSV/PDF export.

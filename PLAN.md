# InsureAI — 4-Hour Build Plan

An AI-first insurance marketplace: **customers buy health insurance, insurers sell it**, and a free-tier LLM makes plans easy to understand and choose.

**Constraint:** 4 hours total. Build and run locally first (Docker Compose), then deploy the same containers to an **Azure VM** in the final hour.

**Architecture brief (from the whiteboard screenshot):** a Zepto-style microservice split (Front End, Catalogue, Cart, Orders, Payments, Notifications), mapped to insurance, following the principles in [Section 2](#2-architecture-principles--how-we-meet-them).

---

## 1. What we demo at the end

1. A customer signs up, answers 4 questions, and sees ranked quotes from several insurers (**Catalog**).
2. **AI Advisor chat**: "I'm 32, married, one kid, live in Pune, budget ₹15k" → recommends 2–3 plans and explains why.
3. **Policy Explainer**: on any plan page, a plain-language summary plus "ask this policy" Q&A grounded in the policy text.
4. Add plans to the **Cart** → compare → checkout creates an **Order** → mock **Payment** → order becomes ACTIVE through an async event → a **Notification** appears.
5. An insurer logs in, adds a new plan, and sees their sales.
6. Resilience demo: stop the AI or notification container and the app keeps working (graceful degradation).
7. All of it runs on a public Azure VM URL.

**Out of scope for 4 hours:** real payments, real insurer APIs, KYC, claims, OTP/SMS, HTTPS, mobile app, vector database. These are listed in [Section 11](#11-after-the-4-hours).

---

## 2. Architecture principles — how we meet them

| Principle (from screenshot) | Implementation |
|---|---|
| **Domain-Driven Design, Single Responsibility** | One service per bounded context: Identity, Catalog, Cart, Order, Payment, Notification, AI. Each owns its own models and API. |
| **Stateless services** | No in-process session state. Identity comes from the JWT on each request; the cart lives in Redis. Any container can be restarted or duplicated. |
| **Database-per-service** | One Postgres container, but a **separate database and DB user per service** (`auth_db`, `catalog_db`, `order_db`, `payment_db`, `notification_db`). Services cannot read each other's databases. Cart uses Redis; AI has no database. |
| **Eventual consistency** | Order → Payment → Order activation runs through events. The UI shows `PENDING` and polls until `ACTIVE`. Orders store a **snapshot** of plan name, insurer and premium, so they don't depend on Catalog later. |
| **API Gateway** | `gateway` service is the single entry point for the frontend: routing, JWT check, request IDs, timeouts, circuit breakers. |
| **Sync vs async messaging** | **Sync (HTTP)** when the caller needs an answer now (get plans, get quote, read cart). **Async (Redis Streams)** for side effects (payment succeeded → activate order → notify). |
| **API versioning** | Every public route is under `/v1/...`. A breaking change becomes `/v2` alongside it. |
| **Circuit breakers & timeouts** | Every HTTP call (gateway → service, service → service, ai → LLM) has a timeout. Per-upstream breaker in the gateway: 5 failures → open for 30 s → fast `503` with a friendly message. |
| **Graceful degradation** | AI or LLM down → rule-based answers. Notification down → orders still complete; events wait in the stream. Catalog down → AI uses its cached plan list. |
| **Zero-trust & token auth** | Only `web` is reachable from outside; everything else is on a private Docker network. **Every service verifies the JWT itself** (shared `common` library) and does not trust the gateway alone. Role checks happen in each service. |
| **Secrets management** | All secrets in `.env` (git-ignored, `chmod 600` on the VM), never in code or images. `.env.example` documents them. Later: Azure Key Vault. |

---

## 3. Microservices

```
                         Browser
                            │
                            ▼
                  ┌───────────────────┐
                  │  web (Next.js)    │  only public service (:3000 local, :80 on VM)
                  └─────────┬─────────┘
                            │  /api/* rewrite
                            ▼
                  ┌───────────────────┐
                  │  gateway  /v1     │  JWT check · routing · timeouts · circuit breakers
                  └─────────┬─────────┘
     ┌──────────┬───────────┼───────────┬────────────┬───────────────┬──────────┐
     ▼          ▼           ▼           ▼            ▼               ▼          ▼
 ┌───────┐ ┌─────────┐ ┌────────┐ ┌─────────┐ ┌──────────┐ ┌──────────────┐ ┌──────┐
 │ auth  │ │ catalog │ │  cart  │ │  order  │ │ payment  │ │ notification │ │  ai  │──► Groq (free LLM)
 └───┬───┘ └────┬────┘ └───┬────┘ └────┬────┘ └────┬─────┘ └──────┬───────┘ └──┬───┘
     │          │          │           │           │              │            │ (sync: catalog)
  auth_db  catalog_db    Redis      order_db   payment_db   notification_db     —
                           │           │           │              │
                           └───────────┴─── Redis Streams (events) ┘
```

| # | Service | Port | Bounded context / responsibility | Data |
|---|---|---|---|---|
| 1 | `web` | 3000 | Next.js UI for customers and insurers. Talks only to the gateway. | – |
| 2 | `gateway` | 8000 | Routing `/v1/<service>/*`, JWT pre-check, request ID, timeouts, circuit breakers, CORS-free proxy | – |
| 3 | `auth-service` | 8001 | Signup, login, JWT issue, roles (`customer`, `insurer`), `GET /me` | `auth_db` |
| 4 | `catalog-service` | 8002 | Insurers, plans, policy text, **quote/premium calculation**, insurer adds plans | `catalog_db` |
| 5 | `cart-service` | 8003 | Selected plans with members and quote snapshot; compare list | Redis (TTL 24 h) |
| 6 | `order-service` | 8004 | Checkout from cart → order (= policy), status lifecycle, my policies, insurer sales | `order_db` |
| 7 | `payment-service` | 8005 | Mock payment, idempotency key per order, publishes payment result | `payment_db` |
| 8 | `notification-service` | 8006 | Consumes events → stores in-app notifications (+ logs "email sent") | `notification_db` |
| 9 | `ai-service` | 8007 | Advisor chat, plan summary, policy Q&A, rule-based fallback | in-memory cache |

Infrastructure containers: `postgres` (one instance, five databases), `redis` (cart + event streams).

### Events (Redis Streams)

| Stream | Producer | Consumers | Payload |
|---|---|---|---|
| `user.registered` | auth | notification | `{user_id, email, name}` |
| `order.created` | order | notification | `{order_id, user_id, plan_name, premium}` |
| `payment.succeeded` | payment | order, notification | `{payment_id, order_id, amount}` |
| `payment.failed` | payment | order, notification | `{order_id, reason}` |
| `order.activated` | order | notification | `{order_id, user_id, policy_number}` |

Each consumer uses its own **consumer group**, so a service that was down catches up when it restarts. Handlers are **idempotent** (they check the current status before updating).

### Checkout flow (eventual consistency)

```
web ─POST /v1/orders/checkout─► order ──GET cart (sync)──► cart
                                  │ create order PENDING (snapshot premium) → emit order.created
web ─POST /v1/payments {order_id, idempotency_key}─► payment → emit payment.succeeded
                                  order (consumer) → status ACTIVE, policy_number → emit order.activated
                                  notification (consumer) → "Your policy is active"
web polls GET /v1/orders/{id} until ACTIVE  (~1 s)
```

---

## 4. Tech choices

| Area | Choice | Note |
|---|---|---|
| Frontend | Next.js (App Router) + TypeScript + Tailwind | `create-next-app` defaults, no extra UI kit |
| Backends | Python 3.12 + FastAPI + SQLAlchemy + httpx | Same template for all services |
| Shared code | `common/` Python package copied into every image: JWT verify, DB session, event publish/consume, HTTP client with timeout + breaker, `/health` | Keeps each service ~100–200 lines |
| Database | PostgreSQL 16, one container, `init.sql` creates 5 databases + 5 users | Tables created on startup (`create_all`) |
| Cache / events | Redis 7: cart storage + Redis Streams | One extra container instead of Kafka/RabbitMQ |
| Auth | Email + password, `hashlib.pbkdf2_hmac`; JWT HS256 via `pyjwt`; secret shared via `.env` | Roles: `customer`, `insurer` |
| AI | **Free tier, OpenAI-compatible API** via the `openai` SDK. Provider chosen by `LLM_BASE_URL`, `LLM_API_KEY`, `LLM_MODEL` | Policy text goes straight in the prompt (no RAG needed) |
| Runtime | Docker Compose: same file locally and on Azure | |
| Deploy | User creates the Azure VM and shares IP + SSH login; we deploy over SSH | |

### Free LLM options (switch with env vars only, no code change)

| Option | Cost / signup | `LLM_BASE_URL` | Example `LLM_MODEL` | Use |
|---|---|---|---|---|
| **Groq (default)** | Free tier, no credit card ([console.groq.com](https://console.groq.com)) | `https://api.groq.com/openai/v1` | `llama-3.3-70b-versatile` | Very fast, good for live chat |
| Google Gemini | Free tier, no credit card ([aistudio.google.com](https://aistudio.google.com)) | `https://generativelanguage.googleapis.com/v1beta/openai/` | `gemini-2.5-flash` | Backup if Groq rate-limits |
| Ollama (local) | Free, no key, no account | `http://host.docker.internal:11434/v1` | `qwen2.5:3b` | Offline fallback; slow on CPU, not for the VM |

Model names change often; check the provider's model list when creating the key.

**Prerequisites:**
- [ ] Free Groq API key (or Gemini) in `.env` as `LLM_API_KEY` (only needed at runtime; the app works without it using fallbacks)
- [ ] Azure VM created by the user: public IP, SSH username, SSH key or password, ports 22 + 80 open
- [x] Docker running locally (verified: Docker 29, Node 24, Python 3.14, az 2.90 installed)

---

## 5. Data model (per service)

```
auth_db          users         (id, email UNIQUE, password_hash, name, role, insurer_id NULL)

catalog_db       insurers      (id, name, claim_settlement_ratio)
                 plans         (id, insurer_id, name, sum_insured, base_premium, features JSON,
                                waiting_period_months, copay_percent, room_rent_limit,
                                policy_text TEXT, created_at)

Redis            cart:{user_id} → JSON [{plan_id, plan_name, insurer_name, members, city, premium}]

order_db         orders        (id, user_id, plan_id, insurer_id, plan_name, insurer_name,   ← snapshot
                                members JSON, premium, status, policy_number, created_at)
                                status: PENDING → ACTIVE | FAILED

payment_db       payments      (id, order_id, amount, idempotency_key UNIQUE, status, created_at)

notification_db  notifications (id, user_id, type, message, read, created_at)
```

**Premium formula** (catalog-service):
`premium = base_premium × age_factor(oldest_member) × (1 + 0.6 × (members − 1)) × city_factor`
- age_factor: <30 → 1.0, 30–44 → 1.3, 45–59 → 1.9, 60+ → 2.8
- city_factor: metro 1.15, other 1.0

**Seed data:** 4 fictional insurers × 3 plans each = 12 plans, each with ~1 page of realistic `policy_text`. Demo logins: `customer@demo.com` and `insurer@demo.com` (password `demo1234`); the insurer user is linked to insurer #1.

---

## 6. API contract (all through the gateway, prefix `/api` from the browser)

| Service | Method & path | Auth | Body → Response |
|---|---|---|---|
| auth | `POST /v1/auth/signup` | – | `{email,password,name,role}` → `{token,user}` |
| auth | `POST /v1/auth/login` | – | `{email,password}` → `{token,user}` |
| auth | `GET /v1/auth/me` | any | → `user` |
| catalog | `GET /v1/catalog/plans` | – | → `plan[]` (no `policy_text`) |
| catalog | `GET /v1/catalog/plans/{id}` | – | → `plan` (with `policy_text`) |
| catalog | `POST /v1/catalog/quotes` | – | `{members:[{age}],city,sum_insured?}` → `[{plan,premium}]` sorted |
| catalog | `GET /v1/catalog/insurer/plans` | insurer | → own plans |
| catalog | `POST /v1/catalog/insurer/plans` | insurer | plan fields + `policy_text` → `plan` |
| cart | `GET /v1/cart` | customer | → cart items |
| cart | `POST /v1/cart/items` | customer | `{plan_id,members,city}` → cart (premium fetched from catalog) |
| cart | `DELETE /v1/cart/items/{plan_id}` | customer | → cart |
| order | `POST /v1/orders/checkout` | customer | `{plan_id}` (from cart) → `order` PENDING |
| order | `GET /v1/orders` | customer | → my orders |
| order | `GET /v1/orders/{id}` | customer | → order (polled) |
| order | `GET /v1/orders/insurer/sales` | insurer | → `{total_policies,total_premium,by_plan[]}` |
| payment | `POST /v1/payments` | customer | `{order_id,idempotency_key}` → `payment` |
| notification | `GET /v1/notifications` | any | → my notifications |
| ai | `POST /v1/ai/advisor/chat` | – | `{messages[]}` → `{reply,recommended_plan_ids[],source}` |
| ai | `GET /v1/ai/plans/{id}/summary` | – | → `{summary,highlights[],watch_outs[],source}` |
| ai | `POST /v1/ai/plans/{id}/ask` | – | `{question}` → `{answer,quoted_clause,source}` |
| all | `GET /health` | – | → `{ok:true}` (gateway also exposes `GET /v1/health` with each upstream's breaker state) |

**Error shape (all services):** `{"error": {"code": "...", "message": "..."}}`.

**AI rules:** answers come only from the supplied plan data or policy text; if it isn't there, say so. Recommendations always include a reason. "Not financial advice" note in the UI. On any LLM error or timeout (15 s), return a rule-based answer with `"source": "fallback"`: cheapest plans within budget for the advisor, the stored plan facts for the summary.

---

## 7. Frontend pages (`web`)

| Route | Who | Content |
|---|---|---|
| `/` | all | Hero, "Get quotes" form (members' ages, city, sum insured), "Talk to AI Advisor" |
| `/login`, `/signup` | all | Role picker on signup |
| `/quotes` | all | Quote cards (insurer, plan, premium, 3 features), "Add to cart" |
| `/plans/[id]` | all | Details + **AI Summary** + **Ask this policy** |
| `/advisor` | all | Chat UI; recommended plans render as cards with "Add to cart" |
| `/cart` | customer | Cart items side by side (doubles as **compare**), "Checkout" per plan |
| `/checkout/[orderId]` | customer | Order summary → "Pay (mock)" → spinner while PENDING → success when ACTIVE |
| `/my-policies` | customer | Active policies |
| `/insurer` | insurer | Sales stats + plan list + "Add plan" form |
| header | all | Notification bell (polls `/v1/notifications`) |

The token is kept in `localStorage`; `api.ts` adds the `Authorization` header. When the gateway returns `503`, the section shows "temporarily unavailable" instead of breaking the page.

---

## 8. Repository layout

```
insurance_app/
├── PLAN.md
├── docker-compose.yml
├── .env.example                # JWT_SECRET, DB passwords, LLM_BASE_URL, LLM_API_KEY, LLM_MODEL
├── infra/postgres/init.sql     # 5 databases + 5 users
├── common/                     # shared Python: auth.py, db.py, events.py, http.py (timeout+breaker), errors.py
├── services/
│   ├── gateway/
│   ├── auth-service/
│   ├── catalog-service/        # includes seed.py
│   ├── cart-service/
│   ├── order-service/
│   ├── payment-service/
│   ├── notification-service/
│   └── ai-service/
│       each: main.py, requirements.txt, Dockerfile (python:3.12-slim, copies common/)
└── web/                        # Next.js
```

---

## 9. Timeline: 4 hours, 4 parallel tracks

| Time | Track A: platform | Track B: commerce services | Track C: AI | Track D: web |
|---|---|---|---|---|
| **0:00–0:25** | `docker-compose.yml`, `init.sql`, `.env.example`, **`common/` library**, service template + Dockerfile | waits for template | waits for template | `create-next-app`, layout, `/api` rewrite to gateway, `api.ts` |
| **0:25–1:30** | **gateway** (routing, JWT, breaker, timeouts) + **auth-service** | **catalog** (plans, quotes, seed) + **cart** | **ai-service**: summary, ask, fallbacks | Home, login/signup, quotes, plan detail |
| **1:30–2:15** | **notification-service** + event consumers | **order** + **payment** + event flow | Advisor chat with catalog context | Advisor, cart, checkout polling, my policies, insurer page, bell |
| **2:15–2:45** | **Integration:** `docker compose up --build`, run the full demo flow, stop AI/notification to verify degradation | ← | ← | ← |
| **2:45–3:30** | **Azure deploy** (Section 10) | ← | ← | ← |
| **3:30–4:00** | **Buffer:** polish, rehearse demo, README | ← | ← | ← |

**Checkpoints. If one is missed, cut from the bottom of the list below.**
- 1:30: quotes in the browser via gateway → catalog
- 2:15: checkout → payment → ACTIVE via events; AI summary + chat working
- 2:45: full demo flow in Docker locally
- 3:30: public URL works

**Cut list (cut the last item first):**
1. Notification bell UI → notifications only logged by the service
2. Insurer "Add plan" form → seed only, keep the sales view
3. Policy Q&A → keep the summary only
4. Signup → demo logins only
5. Separate notification-service → order-service logs the message

**Never cut:** gateway, auth, catalog, cart, order, payment, the async payment → order event, AI Advisor + Summary, Azure URL.

---

## 10. Azure VM deployment (2:45–3:30)

**The user creates the VM** in the Azure Portal:
- Image: **Ubuntu Server 24.04 LTS**
- Size: **Standard_B2ms** (2 vCPU / 8 GB); 9 small containers + Postgres + Redis fit
- Region: Central India
- Authentication: SSH public key (preferred) or password
- Inbound ports: **22 (SSH) and 80 (HTTP)** only

Then they share: **public IP, SSH username, and the private key path or password**.

**We deploy** from this machine:
```bash
# 1. Install Docker on the VM
ssh <user>@<IP> "curl -fsSL https://get.docker.com | sudo sh && sudo usermod -aG docker <user>"

# 2. Copy code (exclude node_modules/.next) and env file
scp -r docker-compose.yml infra common services web .env <user>@<IP>:~/app/
ssh <user>@<IP> "chmod 600 ~/app/.env"

# 3. Start
ssh <user>@<IP> "cd ~/app && sudo docker compose up -d --build"
```

- Only `web` publishes a port (**80 → 3000**). Gateway, services, Postgres and Redis stay on the internal Docker network (zero-trust).
- Verify: `http://<VM_IP>/` loads, then run the full demo flow.
- If the Next.js build is slow on the VM, build locally and transfer the image (`docker save | ssh ... docker load`).

**Known shortcuts for the demo** (fix right after): HTTP only (no TLS), single VM, one Postgres instance hosting five databases, no backups, secrets in `.env` instead of Key Vault, mock payments.

---

## 11. After the 4 hours

1. **Harden:** HTTPS (Caddy + domain), Azure Key Vault for secrets, mTLS or signed service tokens between services, nightly `pg_dump` to Blob, CI/CD with GitHub Actions, OpenTelemetry tracing.
2. **Real business:** Razorpay, OTP login, KYC service, claims service, insurer integration service, renewals.
3. **Deeper AI:** pgvector RAG for long policy PDFs, coverage-gap analysis from uploaded policies, claims copilot, ML-ranked recommendations, Hindi/regional languages, WhatsApp bot.
4. **Scale:** separate Postgres instances per service, Kafka instead of Redis Streams, search service, move to AKS.
5. **Compliance:** IRDAI licence or broker partnership, DPDP Act consent flows, audit service logging every AI recommendation.

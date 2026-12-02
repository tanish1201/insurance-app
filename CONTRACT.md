# API & Event Contract (source of truth for all services and the web app)

Browser → `web` → `/api/<svc>/...` is rewritten to gateway `/v1/<svc>/...` → service.
Every service mounts its routes at the **full path** (e.g. catalog serves `/v1/catalog/plans`).
Auth header: `Authorization: Bearer <jwt>`. Errors: `{"error":{"code":"...","message":"..."}}`.
All money is integer rupees. Timestamps are ISO-8601 strings.

## Shared shapes

```
User      {id, email, name, role: "customer"|"insurer", insurer_id: int|null}
Plan      {id, insurer_id, insurer_name, claim_settlement_ratio: float, name, sum_insured: int,
           base_premium: int, features: [str], waiting_period_months: int, copay_percent: int,
           room_rent_limit: str, created_at}
PlanDetail = Plan + {policy_text: str}
Member    {age: int}
CartItem  {plan_id, plan_name, insurer_name, sum_insured, members: [Member], city, premium}
Order     {id, user_id, plan_id, insurer_id, plan_name, insurer_name, members: [Member], city,
           premium, status: "PENDING"|"ACTIVE"|"FAILED", policy_number: str|null, created_at}
Payment   {id, order_id, amount, status: "SUCCEEDED"|"FAILED", idempotency_key, created_at}
Notification {id, type, message, read: bool, created_at}
```

## auth-service :8001
| Route | Auth | Request → Response |
|---|---|---|
| POST /v1/auth/signup | – | `{email, password, name, role}` → 201 `{token, user: User}`; 409 if email taken. Insurer signup requires `insurer_id`. |
| POST /v1/auth/login | – | `{email, password}` → `{token, user: User}`; 401 on bad credentials |
| GET /v1/auth/me | any | → `User` |

Demo users seeded: `customer@demo.com` / `insurer@demo.com` (insurer_id 1), password `demo1234`.

## catalog-service :8002
| Route | Auth | Request → Response |
|---|---|---|
| GET /v1/catalog/plans | – | → `[Plan]` |
| GET /v1/catalog/plans/{id} | – | → `PlanDetail` |
| POST /v1/catalog/quotes | – | `{members: [Member] (1–6), city, sum_insured?: int, plan_ids?: [int]}` → `[{plan: Plan, premium: int}]` sorted by premium ascending. `sum_insured` keeps plans with `sum_insured >= value`. |
| GET /v1/catalog/insurer/plans | insurer | → `[Plan]` of the caller's insurer |
| POST /v1/catalog/insurer/plans | insurer | `{name, sum_insured, base_premium, features, waiting_period_months, copay_percent, room_rent_limit, policy_text}` → 201 `PlanDetail` |

Premium = `base_premium × age_factor(oldest) × (1 + 0.6 × (members − 1)) × city_factor`, rounded to int.
age_factor: <30 → 1.0, 30–44 → 1.3, 45–59 → 1.9, 60+ → 2.8. city_factor: 1.15 if city (case-insensitive) is one of mumbai, delhi, new delhi, bengaluru, bangalore, chennai, kolkata, hyderabad, pune; else 1.0.

## cart-service :8003 (customer only, Redis key `cart:{user_id}`, 24 h TTL)
| Route | Request → Response |
|---|---|
| GET /v1/cart | → `{items: [CartItem]}` |
| POST /v1/cart/items | `{plan_id, members, city}` → `{items}`. Premium fetched from catalog `/v1/catalog/quotes` with `plan_ids=[plan_id]` (2 s timeout). Same plan_id replaces the existing item. |
| DELETE /v1/cart/items/{plan_id} | → `{items}` |

## order-service :8004
| Route | Auth | Request → Response |
|---|---|---|
| POST /v1/orders/checkout | customer | `{plan_id}` → 201 `Order` (PENDING). Reads the item from cart-service `GET /v1/cart` (forwarding the caller's token), snapshots it, removes it from the cart, publishes `order.created`. 404 if the plan isn't in the cart. |
| GET /v1/orders | customer | → `[Order]` newest first |
| GET /v1/orders/{id} | customer | → `Order` (404 unless the caller owns it) |
| GET /v1/orders/insurer/sales | insurer | → `{total_policies, total_premium, by_plan: [{plan_id, plan_name, policies, premium}], recent: [Order] (≤10)}` — ACTIVE orders of the caller's insurer only |

Consumes `payment.succeeded` → if not ACTIVE: status ACTIVE, `policy_number = "IA-2026-" + 6-digit zero-padded id`, publish `order.activated`. Consumes `payment.failed` → if PENDING: status FAILED. A later success on a FAILED order still activates it.

## payment-service :8005
| Route | Auth | Request → Response |
|---|---|---|
| POST /v1/payments | customer | `{order_id, idempotency_key, simulate_failure?: bool}` → 201 `Payment`. Same `idempotency_key` returns the original payment (200) without publishing again. Fetches the order from order-service `GET /v1/orders/{id}` (forwarding the token) for ownership and amount; 409 if already ACTIVE. Publishes `payment.succeeded` or `payment.failed`. |

## notification-service :8006
| Route | Auth | Request → Response |
|---|---|---|
| GET /v1/notifications | any | → `[Notification]` newest first, max 20 |
| POST /v1/notifications/read-all | any | → `{ok: true}` |

Consumes all five events and writes a friendly message for `user_id`.

## ai-service :8007 (no auth required)
| Route | Request → Response |
|---|---|
| POST /v1/ai/advisor/chat | `{messages: [{role: "user"|"assistant", content}]}` → `{reply, recommended_plan_ids: [int], source: "llm"|"fallback"}` |
| GET /v1/ai/plans/{id}/summary | → `{summary, highlights: [str], watch_outs: [str], source}` |
| POST /v1/ai/plans/{id}/ask | `{question}` → `{answer, quoted_clause: str|null, source}` |

## gateway :8000
Proxies `/v1/{auth,catalog,cart,orders,payments,notifications,ai}/...`. 5 s timeout (ai: 20 s), circuit breaker per upstream, 401 early for a forged token. `GET /v1/health` → `{gateway: "ok", upstreams: {name: {ok, breaker}}}`.

## Events (Redis Streams, payload in field `data` as JSON)
| Stream | Producer | Payload |
|---|---|---|
| user.registered | auth | `{user_id, email, name}` |
| order.created | order | `{order_id, user_id, plan_name, premium}` |
| payment.succeeded | payment | `{payment_id, order_id, user_id, amount}` |
| payment.failed | payment | `{payment_id, order_id, user_id, amount}` |
| order.activated | order | `{order_id, user_id, plan_name, policy_number}` |

## Proposal form (pre-purchase disclosures, KYC, consents) — order-service
Buying requires a completed proposal (IRDAI-style proposal form + KYC + nominee + DPDP consents).

| Route | Auth | Request → Response |
|---|---|---|
| PUT /v1/orders/{id}/proposal | customer (owner) | `Proposal` → `Order`. Only while status is PENDING or FAILED (409 otherwise). Validates everything below; 422 with a clear message on failure. |
| GET /v1/orders/{id}/proposal | customer (owner) | → stored proposal with ID numbers MASKED, or 404 if none |

`Order` gains: `proposal_complete: bool`, `underwriting_note: str|null`.
payment-service: `POST /v1/payments` → 409 "Complete the proposal form before payment" unless the order has `proposal_complete: true`.

```
Proposal {
  proposer: {full_name, dob: "YYYY-MM-DD", gender: "male"|"female"|"other", mobile (10 digits, starts 6-9), email,
             address_line, city, state, pincode (6 digits), occupation,
             annual_income: "<5L"|"5-10L"|"10-25L"|">25L"}   // proposer must be 18+
  kyc: {id_type: "PAN"|"AADHAAR"|"PASSPORT"|"VOTER_ID"|"DRIVING_LICENCE", id_number, ckyc_number?: str}
       // PAN must match [A-Z]{5}[0-9]{4}[A-Z]; AADHAAR 12 digits. Stored MASKED (last 4 only), never returned in full.
  members: [{full_name, relationship: "self"|"spouse"|"son"|"daughter"|"father"|"mother"|"other", dob, gender,
             height_cm: int, weight_kg: int,
             conditions: [ "diabetes"|"hypertension"|"heart_disease"|"thyroid"|"asthma"|"cancer"|"kidney_disease"|"other" ],
             condition_details?: str, medications?: str,
             hospitalised_last_4_years: bool, tobacco: bool, alcohol: bool}]
       // same count and order as the order's members; age from dob within ±1 year of that member's age
  nominee: {full_name, relationship, dob, appointee_name?: str}   // appointee required if nominee is under 18
  previous_policy: {has_previous: bool, insurer?: str, policy_number?: str}
  declarations: {info_true, read_policy_wording, free_look_ack, data_consent, kyc_consent, terms_accepted}  // all must be true
}
```
Stored with `terms_version: "2026-12"` and `submitted_at`. `underwriting_note`: "Medical underwriting may be required: the insurer may ask for a health check-up or apply a premium loading." if any member is 60+, has a condition, was hospitalised, or uses tobacco; otherwise "Standard acceptance: no medical check-up expected."

## AI document summariser — ai-service (no auth)
Long policy wordings (40+ page PDFs) → structured summary + Q&A. Jobs live in Redis (24 h TTL) so the service stays stateless.

| Route | Request → Response |
|---|---|
| GET /v1/ai/docs/samples | → `[{id, title, insurer, pages, size_kb}]` bundled public policy wordings |
| POST /v1/ai/docs/samples/{id} | → 202 `{job_id}` |
| POST /v1/ai/docs | multipart `file` (PDF, ≤ 10 MB, ≤ 150 pages) → 202 `{job_id}`; 400 for non-PDF / unreadable / scanned (no text) |
| GET /v1/ai/docs/{job_id} | → `DocJob` (poll every 1–2 s) |
| POST /v1/ai/docs/{job_id}/ask | `{question}` → `{answer, quoted_text: str|null, page: int|null, source}` |

```
DocJob { job_id, title, pages, words, status: "queued"|"extracting"|"summarising"|"sections"|"done"|"failed",
         progress: 0-100, step: str (human readable), error: str|null,
         summary: DocSummary|null,          // available once status reaches "sections" (quick summary first)
         sections: [{title, pages: str (e.g. "5–7"), summary: str|null}] }   // summaries fill in progressively
DocSummary { overview, key_facts: [{label, value}], coverage: [str], exclusions: [str], waiting_periods: [str],
             costs_and_limits: [str], claim_process: [str], watch_outs: [str], source: "llm"|"fallback" }
```
Free-tier LLM limit is ~8,000 tokens/minute: the quick summary uses keyword-selected passages (one call); section summaries are throttled and fill in over the next minutes.

## RAG: knowledge index, search and compare — ai-service
Policy wordings (catalog plans + document jobs) are chunked, embedded (fastembed bge-small, 384-d) and stored in
`knowledge_db` (Postgres + pgvector, owned by ai-service). Search = keyword (Postgres full-text) + vector, fused
by reciprocal rank. If knowledge_db is down, doc Q&A / advisor fall back to the old in-memory path.

| Route | Request → Response |
|---|---|
| POST /v1/ai/search | `{query, source_ids?: [str], types?: ["doc"\|"plan"], k?: 1–20 (default 8)}` → `{results: [{source_type, source_id, title, chunk_no, page: int\|null, text, score}]}`; 503 if the index is unavailable |
| POST /v1/ai/compare | `{question, plan_ids?: [int], doc_ids?: [str]}` (2–4 sources in total) → `{answer, rows: [{source_type, source_id, title, answer, quoted_text: str\|null, page: int\|null}], source: "llm"\|"fallback"}`; 422 for fewer than 2 or more than 4 sources; 404 unknown plan/doc; 409 if a document is not indexed yet |

`source_id` is `"plan-<id>"` for plans and the `job_id` for documents. `DocJob` gains `indexed: bool` (true once
its chunks are searchable, a few seconds after extraction).

Event `plan.published` (producer catalog, on insurer plan create): `{plan_id, insurer_id, name}`. ai-service
(consumer group `ai-indexer`) re-indexes that plan; all plans are also back-filled on ai-service start.

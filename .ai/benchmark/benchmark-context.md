# AgentsFullAI — Standard Multi-Gateway Benchmark Specification

## 1. Overview & Purpose
This benchmark specification serves as a standardized, ultra-lightweight payload (~1,250 tokens) designed specifically for empirical latency, token counting, prompt caching efficiency, and cost cross-comparison across all supported API Gateways:
- Anthropic Direct API (Official Console)
- Mwapi Gateway (api.mwapi.dev)
- LinksAPI Gateway (linksapi.cn)
- Boxying Gateway (boxying.com)
- UU API Gateway (uuapi.io)
- Xpiki Gateway (api.xpiki.com)

## 2. Benchmark Design Principles
To achieve maximum measurement fidelity with minimal monetary and computational overhead:
1. **Cache Threshold Precision**: Anthropic Prompt Caching requires a strict minimum of 1,024 tokens for Claude 3.5 Sonnet, Claude 3.7 Sonnet, and Claude 3 Opus. This benchmark file provides approximately 1,200 to 1,300 tokens when combined with runner system directives, guaranteeing reliable ephemeral cache creation on Turn 1 and 100% cache read hit on Turn 2.
2. **Determinism & Stability**: The content is completely static and structured, avoiding volatile timestamps or non-deterministic terms that could invalidate server-side prefix hashes.
3. **Compact Output Ceiling**: The benchmark question is intentionally constrained to a concise 3-bullet response (< 60 output tokens), preventing wasteful token generation while still exercising the model's instruction following and completion pipeline.

## 3. Architecture Under Test
The platform architecture consists of three core operational planes:
- **Control Plane**: Anti IDE and Codex desktop act as local workspace executors, managing database migrations, filesystem leases, and MCP dispatch lifecycles.
- **Data Plane**: Node.js Fastify server hosting SQLite in WAL mode (`bridge.db`), providing atomic transaction boundaries, single-sticky account locking, and token-rolling cooldown windows.
- **Gateway Abstraction Layer**: Centralized `gateway-registry.js` mapping domain routing, header timeout ceilings (10s default vs 300s deep reasoning), and gateway-specific billing rates.

## 4. Gateway Evaluation Matrix & Rate Formulations
Each gateway employs distinct rate formulas and group markups on top of base NewAPI or Anthropic pricing:
- **Mwapi Gateway**: Uses official Anthropic base prices with group markup multipliers. For Claude 3.5 Sonnet, input is $21/1M, output is $105/1M, cache creation is $10.5/1M, and cache read is $10.5/1M. For Opus, input is $28/1M, output is $140/1M, cache creation is $14/1M, and cache read is $2.8/1M (reflecting a 7.00x markup on base).
- **LinksAPI Gateway**: Implements NewAPI rate conversion under the `kiro` token group at 0.1900x. Base pricing is structured at $5/1M input, $25/1M output, $6.25/1M cache write, and $0.25/1M cache read for Opus, yielding effective costs of $0.95/1M in, $4.75/1M out, $1.1875/1M cache write, and $0.0475/1M cache read.
- **Boxying Gateway**: Implements NewAPI rate conversion under the `claude_kiro` token group at 0.3000x. Base pricing follows the standard tier resulting in effective costs of $1.50/1M in, $7.50/1M out, $1.875/1M cache write, and $0.075/1M cache read for Opus models.
- **UU API Gateway**: Implements standard 50% discount billing (0.5000x actual cost multiplier). Base pricing is $4/1M input, $20/1M output, $5/1M cache write, and $0.2/1M cache read for Opus, resulting in effective net charges of $2.00/1M in, $10.00/1M out, $2.50/1M cache write, and $0.10/1M cache read.
- **Xpiki Gateway**: Functions on internal virtual credits with dedicated session persistence tables (`xpiki_sessions`), charging varying credit amounts per 1k tokens without USD conversion.

## 5. Key Performance Indicators (KPIs)
When evaluating an API Gateway using this standard benchmark, record the following five metrics across two identical consecutive turns:
1. **TTFT (Time to First Token)**: Gateway initial response latency.
2. **Total Duration (ms)**: End-to-end execution latency for stream completion.
3. **Turn 1 Token Distribution**:
   - `input_tokens` (uncached prompt tokens)
   - `cache_creation_input_tokens` (tokens written to cache, expect ~1,100-1,350)
   - `output_tokens` (completion tokens, expect 30-60)
4. **Turn 2 Token Distribution**:
   - `input_tokens` (residual uncached delta)
   - `cache_read_input_tokens` (cached tokens reused, expect ~1,100-1,350)
   - `cache_creation_input_tokens` (must be 0 on Turn 2)
5. **Effective Cost ($ USD)**:
   - Measured actual invoice cost vs calculated cost in `usage_events`.
   - Savings percentage on Turn 2 due to Cache Read discounts (typically 90% discount on cached input).

## 6. Verification Checklist
- [x] Account status is verified active and cooldown free in SQLite `accounts`.
- [x] Gateway endpoint matches allowlisted HTTPS domain in `gateway-registry.js`.
- [x] First turn creates cache (`cache_write` > 0).
- [x] Second turn reads cache (`cache_read` > 0, `cache_write` = 0).
- [x] Total cost per test cycle is less than $0.01 USD.

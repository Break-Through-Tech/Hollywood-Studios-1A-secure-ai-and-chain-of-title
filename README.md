# Hollywood Studios: Credit research agent
**Objective.** New members of the Hollywood Studios platform (`hsi`) have to enter their film/TV credit history by hand before they can use the platform fully. This project builds a research agent that drafts that history for them: the member types their name and an optional hint (for example "actress" or a known title), and the agent returns a list of credits, each linked to the public page it came from. The member then confirms or removes each one.

**Scope.**
- A web research agent (`agent_call_folder/agentapicall.ts`) that searches the web, reads a small number of pages, and returns structured JSON.
- Code-enforced safety rules: blocked sites, hard limits on searches and page reads, and checks that every credit cites a page the agent actually read.
- Integration with the `hsi` app's `/credits/import` review page, including matching credits to existing movie/TV pages.
- An offline test suite and a live evaluation suite with hand-labelled precision.

**Out of scope.** Scraping sites whose terms forbid it (IMDb, LinkedIn, Meta, X, TikTok and others), and saving any credit without the member's confirmation.

**Impact.** Members get to a populated profile faster, with every suggested credit traceable to a source, and nothing saved until they approve it.

**Affiliation.** Built as part of [Break Through Tech](https://www.breakthroughtech.org/)'s **AI Studio** program, with host company **Chambers Capital Ventures / Hollywood Studios AI**.

## Setup

```bash
cd agent_call_folder
npm install
cp .env.example .env     # then fill in FIRECRAWL_API_KEY and AI_GATEWAY_API_KEY
```

## Commands

| Command | What it does | Costs money? |
|---|---|---|
| `npm test` | Offline tests: fake web + scripted model | No |
| `npm run typecheck` | TypeScript check | No |
| `npm run try -- "Zendaya" "actress"` | Researches one person and prints the JSON | Yes (1 run) |
| `npm run test:live` | Runs every live test case twice and writes CSVs | Yes (12 runs) |
| `RUNS=1 ONLY=zendaya npm run test:live` | Runs one live case once | Yes (1 run) |

## How it works

```
researchPerson(name, hint)
  │
  ├─ model (AGENT_MODEL, default openai/gpt-4.1-mini, via Vercel AI Gateway) decides which tool to call
  │    ├─ get_webpages  → Firecrawl search (once), blocked domains removed, ≤5 URLs
  │    └─ readpage      → Firecrawl scrape of one of those URLs (≤3 pages)
  │
  ├─ model returns JSON matching CareerFindingsSchema
  │
  └─ sanitizeResult() enforces the rules in code:
       • a finding whose source page was never read → moved to needsReview
       • blocked / malformed source URLs, empty values → dropped
       • duplicates and impossible years → removed
```

All code is in `agentapicall.ts`. Each call to `researchPerson` gets its own usage counters, so concurrent and repeated calls don't affect each other.

## Output format

```json
{
  "personName": "Zendaya",
  "findings": [
    { "field": "occupation", "value": "Actress", "year": null, "role": null, "workType": null,
      "sourceUrl": "https://en.wikipedia.org/wiki/Zendaya" },
    { "field": "credit", "value": "Euphoria", "year": 2019, "role": "Actor (Rue Bennett)", "workType": "TV",
      "sourceUrl": "https://en.wikipedia.org/wiki/Zendaya" }
  ],
  "needsReview": [
    { "field": "credit", "value": "Some Film", "year": 2018, "role": "Writer", "workType": "Film",
      "sourceUrl": "https://example.com/page", "reason": "May be a different person with the same name" }
  ],
  "meta": { "model": "...", "steps": 4, "searchCalls": 1, "pageReads": 2, "discoveredUrls": [], "readUrls": [] }
}
```

- `field` is one of `occupation | affiliation | credit | achievement | other`.
- `workType` is one of `Film | TV | Music Video | Short | Web Series | Other`, the same list the hsi app uses.
- `meta` is for debugging and tests. The UI can ignore it.

## Blocked sites

`BLOCKED_DOMAINS` lists sites whose terms prohibit scraping or automated collection (IMDb, LinkedIn, Meta, X, TikTok, and others). Entries marked "verify" are there to be safe. Have someone check each site's current terms before launch. Wikipedia text is CC BY-SA, so commercial use is allowed with attribution, which the `sourceUrl` makes possible.

## Data Exploration
This project has no fixed training dataset. The agent uses a pretrained language model and works on live web pages, so the "data" is (1) the web pages it finds for each person and (2) the evaluation set we built to test it.

### Preprocessing

Every run passes through four steps before a finding reaches the member:

1. **Domain filtering.** Each search result is checked against `BLOCKED_DOMAINS`, including subdomains and look-alike domains (e.g. `imdb.com.example.net`). Malformed URLs are dropped. At most 5 URLs are kept.
2. **Budgeting.** The agent gets 1 search and at most 3 page reads per person, and may only read URLs that the search returned. Failed scrapes are skipped instead of crashing the run.
3. **Schema validation.** The model's output must match `CareerFindingsSchema` (field, value, year, role, work type, source URL). Wrong `field` values and extra keys are rejected.
4. **Cleanup in code (`sanitizeResult()`).**
   - A finding whose source page was never read → moved to `needsReview`
   - Blocked or malformed source URLs and empty values → dropped
   - Duplicates and impossible years → removed

**Assumptions**
- A credit is only trusted if the agent actually read the page it cites.
- Wikipedia and other non-blocked pages are accurate enough to *suggest* credits; the member is the final check.
- The name plus hint is enough to identify the right person in most cases. Name clashes are tested separately with "forbidden terms."

### Data sources

| Source | What it is | How it's used |
|---|---|---|
| Firecrawl search results | Up to 5 URLs per person, after blocked sites are removed | Candidate pages for the agent to read |
| Firecrawl page scrapes | The text of up to 3 of those pages | Where credits are extracted from |
| Live evaluation set (`test_script.ts`) | 6 real people, each run twice (12 runs) | Measures schema validity, limits, recall of known credits, and name-clash errors |
| `test_results_findings.csv` | One row per finding from a live run | Hand-labelled for precision |
| `checked_findings_run1.csv`, `checked_findings_run2.csv` | Labelled live runs | Run 2 is fully labelled; run 1 is mostly unlabelled |

## Troubleshooting

| Error / symptom | Cause | Fix |
|---|---|---|
| `AI_GATEWAY_API_KEY is not set` | Missing gateway key | Add it to `.env` (from vercel.com → AI Gateway → API keys). |
| `FIRECRAWL_API_KEY is not set` | Missing Firecrawl key | Add it to `.env` (from firecrawl.dev dashboard). |
| `401` / `Unauthorized` / `Invalid API key` | Wrong or expired key | Make a new key. Check for extra spaces or quotes in `.env`. |
| `Free tier users do not have access to this model` | Model needs paid gateway credits | Set `AGENT_MODEL` in `.env` to a free-tier model (e.g. `openai/gpt-4.1-mini`, `google/gemini-2.5-flash`), or add credits. |
| `402` / `Payment required` / credits error | Out of Firecrawl or gateway credits | Top up, or lower `RUNS` when running live tests. |
| `429` / rate limit | Too many requests | Wait and retry. Use `RUNS=1`. |
| `No output generated` / `NoOutputGeneratedError` | Model ran out of steps before answering, or answered in plain text | Raise `LIMITS.maxSteps`. Run `npm run try` and check `meta.steps`. |
| Schema / `type validation` error | Model's JSON didn't match the schema | Usually a one-off: retry. If it keeps happening, simplify the schema or tighten the prompt. |
| Findings empty for a well-known person | Search found only blocked sites, or the scrapes failed | Check `meta.discoveredUrls` and `meta.readUrls`. Try a more specific hint. |
| Everything ends up in `needsReview` with "source page was not read" | Model cited URLs it didn't read | Expected behaviour (the code is protecting you). If it happens a lot, tighten the prompt. |
| Wrong person's credits | Ambiguous name | Use a more specific hint (a known title or role). Add a `forbiddenTerms` case to `test_script.ts`. |
| `Cannot find module` | Dependencies not installed | Run `npm install`. |

## Tests

**Offline (`npm test`)**: 29 tests that need no keys and run in under a second. Run them before every commit.
- URL policy: blocked domains, subdomains, look-alike domains, malformed URLs
- Tool limits: one search, three reads, only URLs the search returned, failed scrapes don't crash the run, each session has its own counters
- Output format: valid JSON accepted, wrong `field` values and extra keys rejected
- Cleanup rules: unread sources go to review, blocked sources dropped, duplicates removed
- End to end with a scripted model: normal run, model ignoring the limits, unknown person, malformed model output, missing key

**Live (`npm run test:live`)**: real people, real web. Each run is checked automatically for valid schema, no blocked sources, every finding citing a page that was read, staying within limits, recall of known credits, and no credits from a similarly named person. Then open `test_results_findings.csv` and mark by hand whether each finding is supported by its source and is about the right person. That gives you precision.

## Used by the app (hsi)

The `/credits/import` page in `hsi/` runs this agent and lets the member confirm or remove each credit.

- `hsi/api/profile/credits/_research.ts` calls `researchPerson()` and turns the result into the review format (`CreditSuggestion` in `hsi/api/profile/credits/_suggestions.ts`). It saves nothing.
- `hsi/api/profile/credits/_add.ts` appends the confirmed credits to the profile and skips ones already there.
- In `npm run dev`, the hsi dev server reads `AI_GATEWAY_API_KEY`, `FIRECRAWL_API_KEY` and `AGENT_MODEL` from this folder's `.env`. Values in `hsi/.env.local` take priority.
- If you change the agent's output format, update `toSuggestions()` and run `npm run test:credits` in `hsi/`.
- 
  ## Team Members:
  - Akua (akuay) | Created initial implementation of credit research agent; initiated and finalized decisions for language and tech stack (Vercel AI SDK, Firecrawl usage, zod formatting, custom tool usage, domain list block, max page limit search, etc). Created and edited version without connection to Neon Postgres database; desginated tasks for intial implementation and resulting tasks
  - Elena (elenazli) | Wrote the LLM call and helped make key design decisions; integrated a teammate's UI changes, made the search work without a Vercel AI Gateway key, and added demo profiles; expanded the tests and made sure all agent tests pass; wrote final presentation and filmed the demo videos for presentation
  - Rebeca (rrebeca7) | Connected the app to the Neon Postgres database and added Neon setup notes, a local-setup fix guide (hsi/docs/fix-local.md). Added changes to credit research agent, including the credit format and hard tool limits.  Created the pages for displaying and reviewing credits, and connected it with the login flow and Credits section in profile. Added more offline tests for the credit format and evaluation results where every source was hand-checked for accuracy. Updated site to match a suggested credit with the movie poster.
  - Bhavya (bhavya-m13)
  - Krishnika ()
    
  ## Project Highlights:
  - **From name to credits in one step.** A member enters their name and an optional hint (for example "actress" or a known title). The agent returns a list of credits, and each credit links to the page it came from.
- **The member has the final say.** The `/credits/import` page shows each suggested credit with its poster, role, year and source. The member confirms or removes each one, and nothing is saved until they do.
- **Safe by design.**
  - Sites whose terms forbid scraping are never used. These include IMDb, LinkedIn, Meta, X and TikTok.
  - The agent can run one search and read at most 3 pages each time.
  - A credit whose source page the agent never read is moved to "needs review" instead of being shown as confirmed.
- **Fits into the existing profile.**
  - Suggestions are matched to the app's existing movie and TV show pages, so confirmed credits show a poster and link to the right title.
  - Credits already on the profile are flagged as duplicates, and adding credits never deletes existing ones.
  ## Model Development:
  - **Pipeline:** `researchPerson(name, hint)` in [agentapicall.ts](agent_call_folder/agentapicall.ts)
  1. The language model (default `openai/gpt-4.1-mini` through Vercel AI Gateway, or Claude with an Anthropic key) chooses which tool to call:
     - `get_webpages` runs a Firecrawl search, removes blocked sites, and keeps at most 5 URLs.
     - `readpage` scrapes one of those URLs.
  2. The model returns JSON that must match a strict schema: `findings` plus `needsReview`, each item with a field, value, year, role, work type and source URL.
  3. `sanitizeResult()` applies the rules in code rather than trusting the prompt. It drops blocked or malformed sources, removes duplicates and impossible years, and moves credits from unread sources to review.
- **App integration** in `hsi/api/profile/credits/`:
  - `_research.ts` runs the agent and turns its output into review suggestions. Each role is sorted into a department such as Acting, Directing or Writing.
  - `_entity-match.ts` matches each credit to a movie or show page by title, type and year. If two pages fit equally well, it shows no poster rather than risk the wrong one.
  - `_add.ts` saves only the credits the member confirmed.
- **Iterations:** the agent began as a single API call script. It was rewritten with hard tool limits, a blocked-domain policy and code-enforced cleanup, and then connected to the app's review page.
- **Testing:**
  - 29 offline tests that need no API keys, using a fake web and a scripted model.
  - A live test suite with real people and real web pages. It covers ambiguous names, such as two Nathans and an actor who shares a name with an athlete, as well as obscure people.
  - Offline tests for the app's credit format.
  ## Results and Key Findings:
  - **Precision (hand-checked):** in the labelled live run (`checked_findings_run2.csv`), 23 of 25 findings (92%) were supported by their cited source, and 25 of 25 (100%) were about the right person.
- **The hint matters for common names.** Ambiguous names are the main risk of mistakes. The live tests check the name-clash cases with "forbidden terms", which are credits that belong to the other person. A specific hint, such as a known title, is the best fix.
- **Hallucinated sources are caught.** The model sometimes cites a URL it never read. A check in the code catches this and moves the credit to "needs review", which is why the code checks matter more than the wording of the prompt.
- **Wikipedia does most of the work.** Most confirmed credits come from Wikipedia, which can be used commercially with attribution under CC BY-SA. People with little public coverage get few or no results.
- **Limits:**
  - Recall is capped by the 3-page reading budget, so long careers are only partly covered.
  - Most of the first run's findings (`checked_findings_run1.csv`) have not been hand-labelled yet.
 
## Code Highlights

### Agent (`agent_call_folder/`)

| File / function | What it does |
|---|---|
| `agentapicall.ts` → `researchPerson(name, hint)` | Entry point. Runs the agent loop and returns findings, needsReview items and debug metadata. Each call has its own usage counters. |
| `get_webpages` tool | Runs one Firecrawl search, removes blocked domains, and returns at most 5 URLs. |
| `readpage` tool | Scrapes one URL from the search results (max 3 per run). Refuses URLs the search did not return. |
| `CareerFindingsSchema` | The output schema: `findings` and `needsReview`, each with field, value, year, role, work type and source URL. |
| `sanitizeResult()` | Enforces the rules in code: moves unread-source findings to review, drops blocked/malformed sources, removes duplicates and impossible years. |
| `BLOCKED_DOMAINS` | Sites whose terms prohibit scraping (IMDb, LinkedIn, Meta, X, TikTok, and others). |
| `LIMITS` | Caps on searches, page reads and model steps. |
| `test_script.ts` | Live evaluation: real people, recall checks and `forbiddenTerms` for name clashes. Writes the results CSVs. |

### App integration (`hsi/api/profile/credits/`)

| File / function | What it does |
|---|---|
| `_research.ts` | Calls `researchPerson()` and converts the result into review suggestions. Sorts each role into a department (Acting, Directing, Writing…). Saves nothing. |
| `_suggestions.ts` → `toSuggestions()`, `CreditSuggestion` | The review format shown on the `/credits/import` page. |
| `_entity-match.ts` | Matches each credit to an existing movie/TV page by title, type and year. If two pages fit equally well, shows no poster rather than risk the wrong one. |
| `_add.ts` | Appends only the credits the member confirmed, skipping ones already on the profile. |
 
## Why These Methods and Tools

| Choice | Why we chose it |
|---|---|
| **Agent with tools instead of a single LLM call** | Our first version was a single API call. It could not look anything up, so it relied on the model's memory and could invent credits. Giving the model `get_webpages` and `readpage` tools grounds every credit in a real page. |
| **`openai/gpt-4.1-mini` as the default model** | Cheap, fast, available on the free tier, and reliable at tool calling and structured JSON output. Stronger models can be swapped in with one setting. |
| **Vercel AI Gateway** | One API key and one interface for many model providers, so we can switch models via `AGENT_MODEL` without changing the code. |
| **Firecrawl** | Handles both search and scraping and returns clean page text, so we didn't need to write and maintain our own scraper. |
| **Strict JSON schema** | The app needs structured credits (title, year, role, work type) to show them for review and match them to existing titles. A schema rejects malformed output instead of passing it through. |
| **Rules enforced in code, not just the prompt** | In testing, the model sometimes cited pages it never read, even when told not to. Checks in `sanitizeResult()` catch this every time, whatever the model does. |
| **Blocked-domain list** | Many entertainment sites (IMDb, LinkedIn, Meta, X, TikTok) prohibit scraping in their terms. Blocking them keeps the product legally safe for the host company. |
| **Hard limits (1 search, 3 reads)** | Keeps cost and latency predictable per member and stops the agent from looping. |
| **Human review before saving** | Public web data can be wrong or about a different person. Letting the member confirm each credit keeps their profile accurate. |
| **No fine-tuning** | We had no labelled training data, and a pretrained model with good tools and checks was accurate enough (92% precision). |

## Discussion and Reflection

### What worked
- **Code-enforced checks beat prompt instructions.** Telling the model to cite only pages it read was not enough; it still sometimes cited unread URLs. Moving that rule into `sanitizeResult()` made it reliable. The biggest lesson of the project: for anything that must always hold, check it in code.
- **Grounding in real pages.** Moving from a single LLM call to an agent with search and read tools meant every credit could be traced to a source, which is what made 92% precision possible.
- **Hints fix most name clashes.** With a specific hint (a known title or role), the agent kept 100% of labelled findings on the right person, including our tricky cases (two Nathans; an actor who shares a name with an athlete).

### What didn't work as well
- **Recall for long careers.** The 3-page budget means people with long filmographies only get part of their credits. We chose cost and speed over completeness.
- **Reliance on Wikipedia.** Blocking IMDb and similar sites (the right call legally) leaves Wikipedia doing most of the work, so the agent is only as good as Wikipedia's coverage.
- **Unsupported findings.** 2 of 25 labelled findings cited a real, read page that did not fully support the claim. The model can still over-read a page.

### Why
The main tension is between **safety** (blocked sites, read limits, strict checks) and **coverage** (finding every credit). We deliberately chose safety: wrong or legally risky credits hurt trust more than missing ones, and members can add missing credits by hand.
 
  ## License
  This project was built with a host company, so the license must be confirmed with Chambers Capital Ventures / Hollywood Studios AI before release. If it is open-sourced, a permissive license such as Apache 2.0 or MIT is a common choice.
  Note on data: Wikipedia text used as a source is licensed under CC BY-SA 4.0, which allows commercial use with attribution. Every finding keeps its sourceUrl, which makes that attribution possible.
  ## Next Steps:
**Copy and Paste from IMBD** Add option to copy and paste from their own resume or their own IMBD profile page. This would not violate the terms of IMBD and may provide more accurate or complete results for some.


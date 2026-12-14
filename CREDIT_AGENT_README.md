# Credit Research Agent

An AI agent that searches the public web for a person's film and TV credits, so members can review and approve their credit history instead of typing it in by hand.

Setup, commands and troubleshooting are in [agent_call_folder/README.md](agent_call_folder/README.md).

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

## Next Steps:

- **Finish the evaluation:**
  - Hand-label the rest of `checked_findings_run1.csv`.
  - Report precision and recall for each test case, and compare models with `AGENT_MODEL`.
- **Improve recall:** try a second targeted search or a larger page budget for people with long careers, and measure the extra cost.
- **Review the blocked-site list:** have someone confirm each site's current terms of service before launch.
- **Chain of title:** keep the source URL with each saved credit, so every credit on a profile can be traced back to its evidence.
- **Production readiness:** add rate limiting for each member, caching of repeat searches, and a cost and usage dashboard based on the logs that already record each search.

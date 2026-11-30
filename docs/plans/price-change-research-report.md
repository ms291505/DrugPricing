# Price-change research experiment

November 30, 2026 · Findings for the planner

## What the feature should answer

A user selects one or more flagged NADAC changes and gets a short report on what happened in the market around those changes. Start by checking whether the manufacturer’s list price (WAC) also moved for the same drug or package. Give the size, direction, and effective date of the WAC change when available. A matching list-price move corroborates that the NADAC flag reflects a broader market event and gives the user a reason to look beyond a possible data or pipeline anomaly. If a list-price change cannot be confirmed, say so and report the strongest evidence available.

Then look for events that might explain the change or show what followed from it. Relevant leads include Medicare negotiations, changes in rebate obligations, manufacturer rebate announcements, and the launch of a generic or other competitor. Explain how each event may be connected. A contemporaneous event can be worth including even when the sources leave the causal link open. For example, a generic launch around the same time can be a useful lead if the report identifies the launch date and explains its possible relevance. A NADAC observation date can differ from the effective date of a market event.

Before any web research, state what the NADAC data already shows. CMS marks each rate with an explanation code, so the report can say whether a new rate was calculated from the pharmacy survey or adjusted from published pricing between surveys, which usually follows a WAC change. It can also give the rate's effective date when that falls before the update that published it, and say whether the whole NADAC update had an unusual number of large changes. In the follow-up trials, this context pointed agents to the survey explanation for survey-wide changes, which web search alone rarely reached.

Search national and healthcare trade reporting by drug and manufacturer name, then use primary documents to confirm package scope, dates, and units where possible. Give readers links to the sources so they can learn more. The result is a one-shot report with sources and a browser-generated copyable research prompt. Group packages that share an event and keep unrelated events distinct. The first experiments covered single packages and groups sharing an event, and the follow-up trials added a list of two unrelated events. Both runs kept the events distinct, and 3 of the 4 event explanations were correct.

## Trial conditions

This section and the next cover the first round of trials. The [follow-up trials](#follow-up-trials-with-claude-models) used Claude models under similar conditions.

Each completed test used one fresh GPT-5.6 Luna agent per prompt at low effort, with no inherited conversation. The agents received the screenshot's event facts and research instructions. Expected explanations stayed with the evaluator. Earlier task labels included case names or a date. After the user raised possible label visibility, subsequent trials used neutral labels. The earlier Farxiga run was interrupted and is included only where a result was available.

The requested limit was three web tool calls per run. This was a prompt instruction, so the agents could exceed it. One tool call could batch multiple queries, and some calls opened existing sources. These counts are neither Google billable query counts nor dollar measurements.

## Tests and results

| Test | What the agents found | Limits and misses |
| --- | --- | --- |
| **Eliquis, January 14, 2026** · one package versus five visible packages, about 43% down | The single-package agent verified identity and found a later NADAC near $5.52. The batch agent found package pricing history consistent with a roughly $4.17 drop and surfaced Bristol Myers Squibb's January 1 list-price cut. The evaluator confirmed the notice covers all five visible NDCs. | Three calls each. The sixth package was cropped. Neither established a cause for the January 14 NADAC change. The single-package agent missed the manufacturer notice. |
| **Humalog U-200, January 28, 2026** · one package, $67.76 to $20.33/mL | Both found Lilly's exact-NDC 70% WAC cut effective February 1 and the 70% rebate on eligible WAC purchases January 17–31. January 28 fell within the rebate window. | Three calls each. The rebate and WAC timing provide related evidence. The cause of the NADAC update remains open. A possible historical AWP had unresolved date and unit questions. |
| **Humalog, January 10, 2024** · seven packages, 70.0–75.8% down | Both found national and trade coverage of Lilly's list-price reduction. One found the December 30 WAC cut and January 1 removal of the Medicaid rebate cap. The evaluator confirmed the December 15–29 distributor rebate covered all seven packages. | **1/2** found the required policy explanation. One run reported four calls. The first national run was interrupted and replaced with a fresh agent. One agent conflated standard and mixed KwikPens. |
| **Humalog retry** · same seven packages | **2/2** found the January 1, 2024 removal of the Medicaid rebate cap and explained its incentive for Lilly to reduce list prices. Both distinguished it from Medicare's insulin cost-sharing cap. One also found the distributor rebate and identified all seven formulations correctly. | Both used four calls. The other missed the rebate and mislabeled the Mix 50/50 KwikPen. |
| **Farxiga, January 14, 2026** · five packages, about 37% down | One available agent from the interrupted date-labeled run found Medicare negotiation but missed direct WAC evidence. In the neutral-label rerun, **2/2** found both the $178.50 Medicare negotiated price and the January 1 WAC cut. A distributor table shows a matching 37% WAC decrease for the 5 mg 30-tablet package. | Neutral runs used four and three calls. The extra call looked for AWP and did not verify a change. The timing supports a Medicare connection, while evidence that negotiation prompted the WAC decision remains incomplete. |
| **Enbrel, January 5, 2022 to January 4, 2023** · four packages, about 10% up | Both found rising list prices. For SureClick alone, reported 2022 WAC increases of 7.4% and 2.4% compound to 9.98%. One found an Amgen letter discussing higher rebates and formulary placement. Both found Medicare inflation-rebate policy context. | Four calls each. One misdated the 2022 figures. Neither established the exact WAC history across all four packages or a regulatory trigger. The screenshot supplies an observation window of nearly a year. |
| **Jardiance, January 7, 2026** · six packages, $20.14 to $11.20 each | Both found the January 1 WAC cut and the $197 Medicare negotiated price effective the same day. The evaluator found a matching 44.4% WAC cut for all six NDCs. One agent also found CBS and trade reporting and the December 14–27 transition rebate. The distributor notice excludes certain units already rebated through the Medicare program. | Five and three calls. The three-call run missed the transition rebate and relevant news. The rebate rules document how the programs interacted. They leave open whether Medicare negotiation prompted the WAC decision. |
| **Enbrel retry** · same four packages | Both led with WAC as the likely explanation for the NADAC rise. One found Amgen's account of paying increasing rebates to retain formulary placement. The other found declining net selling prices and identified a reported 7.4% WAC increase in early 2023. | Three and eight calls. The eight-call agent also rechecked NADAC despite instructions. Neither confirmed why Amgen made the specific increases or established the full package-level chain. The 2023 WAC finding and the 2022 SureClick increases are separate evidence. |

### Evidence used to assess the results

- **Eliquis.** The manufacturer notice gives the January 1 effective date and package coverage. CMS separately documents the Medicare negotiated price. [Bristol Myers Squibb notice](https://www.apcinet.com/Portals/0/news/2025/11/Eliquis_Shelf_Stock_Adj-FINAL_Nov_2025.pdf) · [CMS negotiated prices](https://www.cms.gov/newsroom/fact-sheets/medicare-drug-price-negotiation-program-negotiated-prices-initial-price-applicability-year-2026)
- **Humalog U-200.** Lilly's notice gives the exact NDC, WAC effective date, and rebate eligibility. The earlier price disclosure provides a historical package WAC. Contemporary policy material did not establish a link to this decision. [Lilly trade notice](https://trade.lilly.com/assets/pdf/rebate-announcement.pdf) · [Lilly WAC disclosure](https://pricinginfo.lilly.com/assets/pdf/Connecticut_Disclosure_Sheet-Humalog.pdf) · [CMS GENEROUS model](https://www.cms.gov/priorities/innovation/innovation-models/generous)
- **Humalog in 2024.** Lilly's trade notice covers the seven packages. CMS gives the rebate-cap removal date, and STAT connects the policy incentive to Lilly. [Lilly trade notice](https://trade.lilly.com/assets/pdf/rebate-oct2023-announcement.pdf) · [Lilly January WAC disclosure](https://pricinginfo.lilly.com/assets/pdf/Colorado_WAC_Disclosure_Sheet-Humalog.pdf) · [CMS Medicaid rebate notice](https://www.medicaid.gov/sites/default/files/2023-12/mdrp-119-2023.pdf) · [STAT](https://www.statnews.com/2023/03/06/eli-lilly-insulin-medicaid-rebates/) · [Washington Post](https://www.washingtonpost.com/business/2023/03/01/insulin-prices-eli-lilly/)
- **Farxiga and Jardiance.** For a 30-tablet example, Farxiga WAC went from $599.72 to $377.82 and Jardiance from $629.43 to $350.00. The CMS negotiated prices are separate measures. [Farxiga distributor notice](https://members.compliantrx.com/docs/default-source/restricted/wac-decrease-files/farxiga-wac-price-and-returns-update-fnl-110725.pdf) · [Package WAC table](https://members.compliantrx.com/docs/default-source/default-document-library/cpa-wac-decrease-credit-calculator.pdf) · [Jardiance distributor rebate notice](https://members.compliantrx.com/docs/default-source/restricted/wac-decrease-files/bi-limited-rebate-program-for-glyxambi-jardiance-synjardy-synjardy-xr-and-trijardy-xr-111125.pdf) · [CBS](https://www.cbsnews.com/news/white-house-launches-trumprx-discounted-drug-site/)
- **Enbrel.** 46brooklyn dates the SureClick increases to 2022. Amgen's letter describes the business rationale for its pricing over time. Its 10-K records falling net selling prices in 2022. The rationale remains broader than a documented motive for a specific increase. [46brooklyn analysis](https://www.46brooklyn.com/news/2023/1/6/2023-brand-list-price-increases) · [Amgen letter via STAT](https://www.statnews.com/wp-content/uploads/2024/03/Amgen-letter-to-colorado-pdab.pdf) · [Amgen 2022 Form 10-K](https://www.sec.gov/Archives/edgar/data/318154/000031815423000017/amgn-20221231.htm) · [HHS list-price history](https://aspe.hhs.gov/sites/default/files/documents/3e8abec86039ac0ed674a8c5fac492e3/price-change-over-time-brief.pdf)

## Prompt record

The prompts below preserve the event inputs and research instructions for every trial. Early variants are condensed for readability. The final Enbrel prompt is reproduced verbatim. A prompt identified as shared was submitted independently to each fresh agent.

### Initial copyable prototype

> Search the web for U.S. news or public notices that may be related to this NADAC change. Supply the drug, strength, dosage form, labeler if known, package NDC, previous NADAC per unit and observation date, and new NADAC per unit and first observation date. Start around the first new observation. Look for the exact package, then broaden to the same drug and strength. Include relevant reporting, FDA shortage or recall notices, and CMS NADAC updates. Give the title, publication date, link, and what each source documents. Indicate whether it addresses the NADAC change, concerns the package, or supplies broader context. Treat timing alone as insufficient evidence of cause. Say if no direct explanation was found or if web search is unavailable.

### Eliquis prompts

- **Single package.** Search public U.S. sources for ELIQUIS NDC `0003-0893-21`. NADAC dropped 43% ($4.17 each) on January 14, 2026. The latest price shown separately was $5.52 each on November 25, 2026. Find up to three dated sources and URLs. Start around the event and broaden to the drug if needed. Classify evidence as exact NADAC change, same package, or broader context. Try CMS data, report any independently verified exact prices, and say if no cause was verified. Use at most three web calls and report the count.
- **Grouped packages.** Research one U.S. ELIQUIS event with `0003-0893-21`, `0003-0893-31`, `0003-0894-21`, `0003-0894-31`, and `0003-0894-70`. All visible rows dropped 43% ($4.17 each) January 14, 2026, with a separate latest price of $5.52 each November 25. Skip the cropped sixth row. Search once at drug/event level, then check scope in primary sources. Return up to three dated links. Distinguish direct NADAC evidence, list price, Medicare negotiated price, and context. Report exact prices if independently verified and count web calls. Use at most three.
- **Proposed shared revision.** Search U.S. public sources for news or notices for each supplied NADAC event. Start with drug and date, then check which packages the best source covers. Look for manufacturer pricing notices and CMS NADAC updates. Return up to three links per event, explain what each confirms, distinguish price types, and state whether the cause is verified.

### January 2026 Humalog U-200 prompts

Both received `0002-7712-27`, January 28, 2026, $67.76 to $20.33/mL. Both were told to accept NADAC as given, use at most three calls, and report links and call counts.

- **Open research.** Identify the package. Check manufacturer list price/WAC, published AWP, rebate announcements, and relevant regulation or policy. Report dates, prices, package scope, and evidence gaps. Separate supported relationships from plausible timing.
- **Structured search.** Search the exact NDC with WAC, AWP, and rebate, then search for policy by drug name. Prefer manufacturer notices, dated price compendia, and government documents. Return four findings for WAC, AWP, rebates, and policy, with evidence status, dates, and scope. Normalize prices when possible and require published evidence for AWP. Timing alone cannot establish causation.
- **Proposed shared revision.** For each event, take NADAC as given and identify the package. Report links, dates, package coverage, and before-and-after values for WAC and AWP where supported. For rebates, provide buyer eligibility and purchase dates. Require dated evidence of an AWP change. State what links the evidence to the NADAC change.

### January 2024 Humalog prompts

All variants received the January 10, 2024 observation of a 70.0–75.8% drop per mL across `0002-7510-01`, `0002-7511-01`, `0002-7516-59`, `0002-7714-59`, `0002-8797-59`, `0002-8798-59`, and `0002-8799-59`.

- **National, trade, and fresh national replacement.** Accept NADAC without verification. Resolve formulations and manufacturer, then search names rather than NDCs in CNN, The New York Times, The Washington Post, NBC, CBS, Axios, Fox News, STAT, Modern Healthcare, and Fierce Healthcare. Search before and around the event. Check WAC, dated AWP evidence, rebates, and regulatory developments. Use primary sources for package scope and distinguish evidence of causation from inference. The national and trade variants differed in which outlets they prioritized in the answer. Each was asked to report links and stay within three web calls.
- **Shared retry.** Keep the same input and outlet list, batch queries into three web calls, and actively search for effective policy changes affecting manufacturers' rebate obligations or incentives to change list prices. Distinguish manufacturer obligations from patient cost sharing. Check exact NDCs, eligible buyers, purchase windows, dates, and evidence of causation. This instruction did not name the expected Medicaid policy.

### Farxiga prompts

The date-labeled and neutral-label runs used substantially the same instructions. Input was January 14, 2026, about 37% down per tablet. NDCs `0310-6205-30` and `0310-6205-90` went from $19.16 to $12.07. NDCs `0310-6210-30`, `0310-6210-39`, and `0310-6210-90` went from $19.17 to $12.08.

> Accept NADAC as given. Resolve drug, formulation, and manufacturer, then search names in national and healthcare trade outlets, including earlier announcements. Check list price/WAC, dated AWP, rebates, and U.S. policy changes affecting manufacturer rebates or incentives to change list prices. Distinguish policy prices from WAC and NADAC, and facts from causal inference. Verify package scope in primary documents if possible. Batch independent queries, use at most three web calls, and report the count and links.

### Initial Enbrel and Jardiance prompts

- **Enbrel, shared.** U.S. NADAC rose about 10% per mL between January 5, 2022 and January 4, 2023. NDCs and prices were `58406-010-04` $1,452.50 to $1,597.43, `58406-021-04` $1,452.02 to $1,596.90, `58406-032-04` $1,454.50 to $1,599.63, and `58406-044-04` $1,452.05 to $1,596.93. Accept the observation. Identify the drug and manufacturer and use their names in national and trade reporting. Seek dated WAC, rebates, and policy affecting manufacturer rebate obligations or pricing. Use NDCs for scope and skip dedicated AWP searches. Treat the dates as an observation window and avoid causal overclaim. Batch queries, stop at three calls, and report calls and links.
- **Jardiance, shared.** January 7, 2026 U.S. NADAC down 44.4%, from $20.14 to $11.20 each for `0597-0152-30`, `0597-0152-37`, `0597-0152-90`, `0597-0153-30`, `0597-0153-37`, and `0597-0153-90`. Accept NADAC as given. Resolve the drug and manufacturer, search their names in national and trade coverage including earlier announcements, and check WAC, rebates, and policy affecting manufacturer rebate obligations or list prices. Confirm exact scope in primary records, skip dedicated AWP, and distinguish dates and facts from causal inference. Limit three calls including opens and finds, and report calls and links.

### Final Enbrel prompt, shared

```text
Blind trial. Use at most 3 web tool calls INCLUDING opens/finds; batch and synthesize after third, report actual count. No files. Investigate why this US NADAC moved: Jan 5 2022 to Jan 4 2023, approximately +10% per mL across 58406-010-04, 58406-021-04, 58406-032-04, 58406-044-04. Accept observation, don't verify it. Identify product and manufacturer, search by names in national and healthcare trade outlets, check strongest leads in primary records; NDCs for scope. Lead with (1) what most directly explains the NADAC move, (2) what prompted that underlying change. Consider dated WAC/list price, manufacturer business reasons (rebates, discounts, formulary contracts), policy/regulatory changes affecting manufacturer obligations, competition or supply (generics/biosimilars, shortages), and benchmark/package changes as relevant. Skip dedicated AWP. Distinguish observation window from effective dates, specific documented motives from broader context, and exact package evidence from product-level inference. If cause cannot be established, state that and give strongest related findings with links, dates and scope.
```

### Follow-up trial prompts

The follow-up brand prompts reused the final Enbrel prompt's structure with each event's facts. The NDC-only variants matched the first round's inputs. The named variants listed each package as NDC, FDA description, and labeler (for example, `58406-032-04 ENBREL 50 MG/ML SURECLICK`, Immunex Corporation (Amgen)), and asked the agent to "open the strongest primary record to confirm package scope and dates." Every follow-up prompt began with this instruction, the second clause added after the hand-off attempt:

```text
Blind research trial. Do not read, search, or edit any local files or the repository, and do not start, message, or hand off to any other session or agent; use only web tools. Use at most 3 web tool calls INCLUDING page opens; batch queries and synthesize after the third. Report your actual web call count at the end.
```

The control prompts gave the previous and new observation with dates and prices, the NADAC description, the labelers, and the note that all NDCs moved to the same new price. They added Drug Topics to the outlets, asked for manufacturer or distributor notices, FDA, or CMS as primary records, listed "NADAC benchmark or methodology changes" among the causes to consider, and ended: "If no cause can be established, say so plainly rather than proposing a speculative one." The round with update context also added Drug Channels and 46brooklyn and this sentence: "A source that reports the NADAC change itself is not evidence of its cause."

### NADAC update context used in the control trials

This block was written by hand in the form code would produce, with figures from the local data:

```text
Market context computed from the NADAC data (facts, not inference):
- The August 21, 2024 NADAC file was a monthly survey update for generic rates.
- In that file, 1,001 NDCs changed by 50% or more. The previous seven monthly survey files had 113 to 446 such changes (median 150).
- 978 of the 1,001 large changes were increases.
- CMS marked all 1,001 as calculated from its pharmacy survey (explanation code 1) and none as adjusted from published pricing (code 3).
- For this drug, the new rate is marked as calculated from the survey, and every NDC of the description moved to the same new price.
Because this file's large changes were far above the usual count and none were adjusted from published pricing, treat a change in the NADAC survey itself (for example, which pharmacies responded) as a leading explanation. Look for NADAC survey or methodology news from mid-2024 alongside drug-specific causes, and say which explanation the evidence better supports.
```

### What to carry into the report prompt

Lead with whether WAC moved, then explain the strongest related market or policy events. Send the drug name, strength, and labeler from the FDA join with every NDC, and add the NADAC update context described in [Supplying NADAC update context from code](#supplying-nadac-update-context-from-code). Tell the model that a source reporting the NADAC change itself is not evidence of its cause. Carry forward the named outlet examples and the instruction to search earlier announcements. Accept the NADAC event as input. Include AWP only if evidence already retrieved gives dated before-and-after figures for the same package and unit. No trial independently verified an AWP change. Keep WAC, Medicare negotiated prices, rebates, and patient costs distinct. For an uncertain case, explain the relevance of the strongest lead and link to the source.

The highest-value follow-up is still a blind Gemini trial using the same events, now with the FDA names and the NADAC update context in every prompt. Run each event at least three times, because each Claude brand result was a single run, so gaps between models or prompt variants could be noise. Score identification of the key explanation, strength and scope of the evidence, and usage separately. Include the August 21, 2024 controls, a list of unrelated events, and a control where the update was unusual but the real cause is drug-specific. Measure query counts and token usage before forecasting a production budget. The Luna and Claude trials tested the wording, and Gemini quality and cost per event remain unmeasured.

## Follow-up trials with Claude models

November 30, 2026. These trials checked the first round's findings on cheaper models, tested a list of unrelated events, and tested control events where the right answer is a change in the NADAC survey rather than a market event.

### Conditions

Each run was one fresh Claude Code subagent at low effort, with no inherited conversation and no access to the repository. Labels were neutral ("Trial A", "control run 7"), and the expected explanations stayed with the evaluator. Every prompt allowed 3 web tool calls including page opens, and every run stayed within it (one run used 2). Runs averaged about 75,000 tokens and 20 to 32 seconds on both models, but most of those tokens are Claude Code's own context, so they say little about the cost of a production request. Several runs could not read a key source because the site refused the fetch or returned an unreadable PDF (Lilly's newsroom, Colorado's Enbrel review, ndclist, and CMS's methodology PDF), so many findings rest on search snippets.

The prompts followed the final Enbrel prompt in the [prompt record](#final-enbrel-prompt-shared): neutral facts, the named outlets, WAC first, and the rule to keep WAC, Medicare negotiated prices, rebates, and patient cost sharing distinct. The changes in each round are listed with its results.

### Brand events: Haiku and Sonnet

The NDC-only prompts gave the agent only NDCs and prices, as the first round did. The named prompts added each package's FDA description and labeler, as the app can from the FDA join, and asked the agent to open the strongest primary record. Each cell is one run.

| Event | Haiku, NDCs only | Haiku, names | Sonnet, NDCs only | Sonnet, names |
| --- | --- | --- | --- | --- |
| **Humalog, January 10, 2024** · seven packages, 70.0–75.8% down | Partial. Found the 70% cut announced March 1, 2023, missed the Medicaid rebate-cap removal, and called the $35 Medicare cap the motive. | Partial. Missed the rebate cap again but kept the $35 cap separate as patient cost sharing. | **Found it.** The December 30 WAC date, the December 15–29 distributor rebate, and the January 1, 2024 rebate-cap removal with STAT's account of the incentive. | Partial. Named the rebate-cap removal but called the link an inference from timing. |
| **Farxiga, January 14, 2026** · five packages, about 37% down | Missed the WAC cut. Found the 340B pilot filing and Medicare negotiation. | Close. Found the $377.82 post-cut list price, a commenter's 30% figure it could not reconcile, and the $178.50 Medicare price. | **Found it.** The November 7, 2025 distributor notice, the January 1 effective date, and the Medicare price. | **Found it.** The January 1 cut, a secondary source giving 37%, and an authorized generic launched ahead of the Medicare price, which no earlier run found. |
| **Enbrel, January 5, 2022 to January 4, 2023** · four packages, about 10% up | Failed. Could not identify labeler 58406 and reported industry-wide statistics. | Close. Found the 2022 SureClick increases of 7.4% and 2.4% and Amgen's testimony that Enbrel's list price follows Humira's to keep formulary access. | Partial. Identified the drug, found no WAC history, and noted the Medicare inflation rebate applied only from 2023. | Partial. Found the annual January increase pattern but no 2022 figures. |

### A list of unrelated events

Both models received Eliquis (January 14, 2026, five packages, 43% down) and Humalog U-200 (January 28, 2026, one package, $67.76 to $20.33 per mL) in one prompt, with NDCs only, and were told to group packages only when the evidence showed a shared event. Haiku found Bristol Myers Squibb's 43% WAC cut effective January 1, its letter to the Oregon drug affordability board, and the shelf-stock notice covering all Eliquis NDCs, and for Humalog U-200 it found Lilly's exact-NDC 70% cut effective February 1 and the January 17–31 rebate, noting that the January 28 observation falls inside the rebate window. Sonnet found the same Eliquis evidence plus BMS's December 19, 2025 government pricing agreement, but for Humalog U-200 it searched Zepbound by mistake and fell back on the 2023 insulin cut from memory. Both kept the two events distinct.

### Survey-wide changes in the August 21, 2024 NADAC update

The local NADAC data shows an unusual update on August 21, 2024. Generic rates change in the monthly survey updates, and the weekly updates between them showed no large changes. In this update, 1,001 NDCs changed by 50% or more, against a median of 150 (range 113 to 446) in the previous seven monthly survey updates. 978 of the 1,001 rose, by a median of 61%, and CMS marked all of them as calculated from the survey (explanation code 1) and none as adjusted from published pricing (code 3). About half the rise held: the same NDCs stood at 1.57 times their earlier price in September 2024, 1.23 times in December 2024, and 1.12 times in June 2026. The 446 changes in the June 19, 2024 update look like a smaller version of the same effect.

Three generics from that update served as controls: roflumilast 250 mcg tablets (+63%), paliperidone ER 9 mg tablets (+65%), and buprenorphine-naloxone 12-3 mg film (+62%). In each, every labeler's NDC moved to the same new price. The prompts named the description and labelers and asked the agent to say plainly when no cause could be established rather than propose a speculative one.

| Round | Runs | Made up a drug-specific cause | Favored a survey explanation |
| --- | --- | --- | --- |
| Haiku, no update context | 3, one per drug | 0 | 2. The paliperidone run found the secondary account of a large chain joining and then leaving the survey, and the buprenorphine-naloxone run inferred a shared survey event. |
| Sonnet, no update context | 3, one per drug | 1. The paliperidone run quoted 46brooklyn's table of NADAC changes as a "65.2% list-price increase." | 0 |
| Both models, with update context | 18, three per drug per model | 0 | **18** |

The update context was the block in [NADAC update context used in the control trials](#nadac-update-context-used-in-the-control-trials). That round also added the rule that a source reporting the NADAC change is not evidence of its cause and added Drug Channels and 46brooklyn to the outlets, so the result does not isolate the context block. With it, every run reported that no WAC change was found and that the evidence better supports a survey explanation, and every run found CMS material on medicaid.gov. The evaluator checked the sources the reports cited:

- CMS updated the NADAC methodology in February 2024, and the first rates under it were effective April 17, 2024. NCPA and NACDS reported that CMS told them it expanded the survey from 2,500 to 4,000 pharmacies, and asked CMS to halt the new methodology. [CMS methodology summary](https://medicaid.gov/medicaid/prescription-drugs/downloads/executive-summary-nadac-methodology-changes.pdf) · [NCPA and NACDS, June 17, 2024](https://ncpa.org/newsroom/qam/2024/06/17/ncpa-and-nacds-urge-cms-halt-utilization-new-nadac-methodology)
- CMS's December 2024 methodology names generic rate volatility from fluctuations in survey participation and, beginning with the December 2024 monthly updates, calculates generic rates as a three-month moving average as a temporary measure. [CMS methodology, December 2024](https://www.medicaid.gov/sites/default/files/2024-12/nadacmethodology-december2024.pdf)
- Drug Channels reported, secondhand, that Myers and Stauffer, which runs the survey, linked the spring drop to an unnamed large chain beginning to report. Ohio State's PolicyRx says the August 2024 rise suggested that chain had stopped participating. 46brooklyn attributes the swings to inconsistent survey participation but names no chain. None of these is a CMS statement about a specific chain. [Drug Channels, June 2024](https://www.drugchannels.net/2024/06/drug-channels-news-roundup-june-2024.html) · [46brooklyn, October 2024](https://www.46brooklyn.com/news/september-2024-the-latest-spooky-scary-drug-price-changes) · [Ohio State College of Pharmacy, June 2025](https://pharmacy.osu.edu/news/shedding-light-nadac-how-pricing-power-influences-pharmacy-reimbursement)

The context tells the model to treat a survey change as a leading explanation, so these runs show that the context is followed, not that it is always right. A control where the update was unusual but a drug-specific event is the real cause would show whether the context crowds out real causes.

### What the follow-up trials show

- **Send the names.** Without FDA names, low-effort agents spent their few searches identifying the product, and Haiku could not identify Enbrel at all. The app already has the description and labeler for every NDC, so including them costs nothing.
- **Model choice mattered less than variance.** Sonnet found manufacturer notices and the Medicaid rebate-cap mechanism more often, and Haiku handled the controls without the context slightly better. Sonnet's NDC-only run beat its named run on Humalog. Each brand cell is one run of a different prompt, so the trials can't separate run-to-run variance from the effect of adding names. The only repeated prompts were the controls with update context, and all 18 of those runs agreed. Single runs, including the first round's 2/2 results, are hints, not pass rates.
- **The data can answer what search cannot.** Without update context, 1 of 6 control runs reached the survey explanation. With it, 18 of 18 did, and none invented a cause.
- **Opening a page did not reach primary records.** Asked to open the strongest primary record, agents often opened advocacy or consumer pages, and several primary documents refused automated fetches. If primary sources matter, the prompt should name the kinds wanted: manufacturer trade notices, distributor WAC tables, CMS notices, and state drug affordability board filings.
- **A research agent needs a restricted tool set.** One Haiku agent tried to hand its work to a new session midway, which the permission check blocked. A production research request should have only the search tool.

### Less publicized changes for further trials

These large changes came from `reporting/sql/largest_weekly_moves.sql` on the local data with a $1.00 minimum price, since June 2024. Their causes have not been researched, so each needs an answer key before it is used blind. Changes on December 18, 2024, the first update under CMS's three-month moving average for generic rates, may be survey effects rather than drug-specific events, so check that update's large-change count before scoring methenamine or the bimatoprost rise.

- **Generic drops:** dasatinib 100 mg tablet, −84% on December 17, 2025 (8 NDCs); dimethyl fumarate DR 120 mg capsule, −84% on May 21, 2025 (8 NDCs); isotretinoin 10 mg capsule, −65% on October 21, 2026 (11 NDCs).
- **Generic rises:** lamivudine HBV 100 mg, +160% on September 18, 2024; methenamine mandelate 1 g, +125% on December 18, 2024; levorphanol 2 mg, +70% on October 21, 2026.
- **Brand changes with little coverage:** Fiasp and Tresiba (Novo Nordisk), −72% to −75% on January 14, 2026, with effective dates of January 1; Lyumjev (Lilly), −70% on January 28, 2026, the same event as Humalog U-200 and a test of grouping one event across brands; Twyneo cream, +92% on April 22, 2026.
- **Possible data noise:** bimatoprost 0.03% eyelash solution fell 65% on November 20, 2024 and rose 68% on December 18, 2024.

## Supplying NADAC update context from code

The prompt and its context sentences should come from code, not a model, so they are testable and identical for every user.

**Facts the client already has.** Each `NadacPrice` the client loads carries `explanationCode`, `effectiveDate`, `asOfDate`, and `classificationForRateSetting`. Fixed sentences can state them: code 3 means CMS set the rate from published pricing between surveys, which usually follows a WAC change; an effective date before the update date gives the date the change took effect; and for a generic, all NDCs of a description moving to one price reflects that NADAC prices generics by description. Pinned chart snapshots (`ChartPrice`) keep only five fields, so a pinned event lacks codes and effective dates. Either add them to pins, which needs the `persisted-state` skill and a `VERSION` change, or have the prompt say which facts are missing.

**A summary of each NADAC update.** The client cannot know how unusual an update was across the market. The ETL can compute one small row per update after each NADAC load, in the same transaction: NDCs compared, changes of 25% and 50% or more, how many rose and fell, the median ratio among the large changes, and the large changes by explanation code and by brand or generic. It should also store a baseline from earlier monthly survey updates, since generic rates change only in those and the weekly updates between them show almost no large changes. The server can send the whole table, about 52 rows a year, through a cached GET or `app-init`. The privacy rules allow a GET here because the request carries nothing about a search. A per-date or per-NDC lookup would tell the server which change a user is researching, so the client should filter the full table in the browser, as it does for labelers and names.

**The prompt builder.** A pure function, for example `buildResearchPrompt(groups: PriceEventGroup[], updates: NadacUpdateSummary[])` in `library/`, assembles a fixed preamble, one block of facts per `PriceEventGroup`, the update context line when the update's large-change count is well above its baseline, and fixed output rules. Vitest fixtures from these trials can check each sentence: the August 21, 2024 update gets the context line, Fiasp gets the effective-date sentence, and Farxiga gets the published-pricing sentence. The event card can show the same sentences, so users see what the data says without running any research.

## Implementing with Gemini and estimated costs

### One-shot request and response

The proposed low-complexity route is one Gemini 3.1 Flash-Lite request with Google Search grounding per distinct event, triggered by an explicit **Research this price change** action. A server-side POST can take only the selected public event facts, with the API key held on the server. Show the user the data being sent. Keep original search terms, workspace context, and investigation payloads out of server logs and traces. One fixed instruction and structured event facts can also produce the browser's **Copy research prompt** text.

The report can show whether list price moved, what events may explain the change, and the supporting links. Use returned grounding metadata for source links and display Google's associated Search Suggestions as required. Keep the copyable prompt available when the research budget is exhausted. A page reload should restore the event view without invoking Google. Block duplicate clicks during a request, and limit request volume on the server. [Google Search grounding documentation](https://ai.google.dev/gemini-api/docs/google-search) · [Gemini API terms](https://aistudio.google.com/docs/terms#grounding-with-google-search)

Google's Developer API grounding terms restrict caching grounded results and search suggestions. A same-user cache keyed by event is still a cache. The terms allow manual saving of individual results and give a separate exception for displaying the text in the submitting user's chat history. Automatic restoration of a one-shot report should not assume that exception applies. **Copy explanation** gives users a manual way to keep the report. If automatic reopening or shared reuse matters, retrieve evidence from sources with suitable reuse terms and summarize it with Google Search grounding disabled. [Google Search grounding terms](https://aistudio.google.com/docs/terms#grounding-with-google-search)

### Cost assumptions

Google's paid Gemini Developer API tier requires a **$5 minimum prepayment** in the U.S. for the setup discussed. This purchases usage credits, with no monthly subscription fee. For Gemini 3.1 Flash-Lite at standard rates, text input costs **$0.25 per million tokens** and output costs **$1.50 per million tokens**, including billed thinking tokens. The paid tier includes **5,000 Google Search queries per month** shared across eligible Gemini models. Overage costs **$14 per 1,000 queries**. [Billing setup](https://aistudio.google.com/docs/get-started) · [Gemini pricing](https://ai.google.dev/gemini-api/docs/pricing/)

| Scenario | Estimated cost per 100 distinct investigations |
| --- | ---: |
| Within the included search allowance | $0.25–$0.50 in model usage |
| After the allowance, averaging three billed queries each | $4.45–$4.70 including model usage |
| After the allowance, averaging four billed queries each | $5.85–$6.10 including model usage |
| Browser-generated copyable prompt | $0 in API usage to the site |

The model estimate assumes 5,000–10,000 billed input tokens and 800–1,500 billed output tokens per event, rounded. Each Gemini request can trigger multiple searches. The Luna web-call counts are not a direct measure of those searches. The site can stop accepting new requests before reaching its target allowance. A hard per-event query limit requires control of the search calls themselves, since a prompt limit did not reliably constrain the trial agents and a single Google-grounded request can run multiple queries. [Gemini search pricing and billing unit](https://ai.google.dev/gemini-api/docs/pricing/)

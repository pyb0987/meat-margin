# Product boundaries

Status: proposed broader-shop validation, 2026-11-28. The deployed product remains the existing prototype.

## Evidence so far

One founding shop described repeated manual pricing across multiple products, loss-adjusted cost, target margins and entering a per-100g selling price into a label-printing scale. The owner preferred a phone. The reported approximately 30-minute task includes work we have not separately timed; weighing and trimming are not automated by this app.

The founder reports that this shop tried the prototype once, was very satisfied and said it covered its needs. This is reported initial usefulness, not observed retention, measured time savings, payment or evidence representative of other shops. Raw interviews remain private and are not copied into this repository.

## Preserve during validation

- Purchase cost in KRW/kg, selling price in KRW/100g and optional quantity in pre-trim kg.
- Loss-adjusted unit cost, target-margin price application and live estimated margin/profit.
- Profit assumes all saleable weight sells at the entered price; other expenses remain excluded.
- Phone-first editing, usable real virtual keyboard, visible-field Next navigation and explicit Save.
- Saved product prices, prior values, immutable change history and recoverable deletion.
- Local browser data, validated backup/restore and migration-safe updates at the same origin.
- Empty/invalid values cannot silently become meaningful estimates.

## Questions for other shops

Do they buy and price in these units? Do they trim stock themselves? Who changes prices and how often? Are default loss rates sufficient? Is history reused? Is entering values on a phone quicker than their current process? Does local-only storage fit their staff/device workflow?

Generalize only after observing a repeated need. For example, additional units require explicit conversions, not relabeling existing values. Multiple staff or devices require a separate synchronization/access design; local storage alone does not provide shop accounts or shared records.

## Deferred

Actual sales/accounting, expense deductions, scale/POS integration, scheduled prices, preprocessing variants, automated invoice extraction, cloud sync, billing infrastructure and multi-shop dashboards. A pilot request is evidence to assess, not an automatic roadmap commitment.

## Repository and release discipline

Use this repository rather than forking a second implementation for each shop. Separate shop data from code. Preserve existing hosting identity and browser origin. The source repository may be public after privacy review; website access remains separately private. Keep deployment identity local and never commit it or identifiable customer research. Documentation updates do not require a production deployment.

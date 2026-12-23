# 고기장부 · Meat Margin Notebook

A phone-first pricing notebook for independent butcher shops. Calculate the cost of meat after trimming, choose a selling price, and keep a history of price changes.

Built from conversations with a working shop owner, then refined through hands-on phone feedback. The interface is in Korean; this repository documents the product and engineering decisions in English.

**Status:** working prototype with positive first-use feedback from one shop. Broader customer demand, repeat usage, time savings and willingness to pay remain unvalidated. The hosted pilot stays private; you can run the same app locally with synthetic sample products.

## Product trends

Open **통계**, select a product, and switch between **주별** (weekly) and **월별** (monthly). Each chart shows six calendar periods ending at the latest saved entry. Tap a date to see the exact values in both charts. Use the period controls to browse older records.

Each point uses the last saved calculation for its period in Seoul time. Weeks begin on Monday. Gaps indicate no saved entry. Prices share a 100 g basis. Margin and applied trimming loss come from the same snapshot. These read-only charts do not infer purchases or sales.

## Recording trimming loss

Tap **수정** beside the loss rate, type a percentage or use the stepper, then save. Each save with a deliberate loss entry records one reading, including repeated values. This saves the whole product, including any pending price or weight changes. The preview uses the arithmetic mean of the latest five measurements for that product, or all available measurements when there are fewer than five. Each delivery counts equally, even when two rates match.

Open **손실률 기록** to correct or remove a reading. Corrections keep their original order. Existing products keep their saved rate until the first measurement. Price edits and historical estimates never count as observations. Measurements travel with the product history in JSON backups.

## The problem

A shop buys meat by weight, loses some weight during trimming, and must recover the purchase cost through the remaining saleable meat. The owner then chooses a price per 100g to enter into a label-printing scale.

Our first interviewee described roughly 30 minutes of repeated work across multiple products. That includes measuring and manual calculation; this app does not automate weighing, and we have not measured a time-saving claim.

The product focuses on the recurring sequence:

**Open a saved product → update purchase cost → check trimming loss → adjust selling price or target margin → review expected profit → save the change.**

## What it does

- Saves products and opens them with their previous prices.
- Calculates loss-adjusted cost, expected margin and estimated profit.
- Converts a target margin into a proposed selling price through an explicit Apply action.
- Estimates total profit from an optional pre-trim quantity.
- Keeps saved price history; calculations remain drafts until Save.
- Supports recoverable product deletion and JSON backup/restore.
- Uses browser-local storage without an application backend or AI calls; optional, consent-based usage analytics is prepared and disabled until configured.

Synthetic samples load only when the user chooses them. Real shop records, interview recordings and customer exports are not included in the repository.

## Product decisions shaped by feedback

| Observed need or failure | Implemented response |
| --- | --- |
| Repeated calculations across many products | Remember previous product values and retain price history |
| Limited phone screen space | Inline name editing, single-row inputs and collapsible loss/target controls |
| A pinned result footer covered the focused input when the keyboard opened | Release the footer while editing and scroll clipped fields into the visual viewport |
| Replacing an existing number was awkward | Select its value on focus, with a guarded deferred selection |
| Next attempted to focus a collapsed margin input | Skip hidden/collapsed inputs and move to the next available field |
| Sample products could not be removed | Add explicit deletion confirmation and a recoverable deleted-products list |

A small desktop viewport did not reveal every real-phone problem. The portfolio lesson is the feedback loop: observe the failure on the actual device, fix the interaction, and preserve the calculation and storage contracts. The project owner subsequently reported that input selection and Next navigation worked on their phone.

## Calculation example

Illustrative values, not a shop's actual trading records:

| Input | Value |
| --- | --- |
| Purchase cost | ₩19,000/kg |
| Average trimming loss | 10% |
| Selling price | ₩3,000/100g |
| Purchased weight, before trimming | 100kg |

This leaves 90kg for sale. Adjusted cost is approximately ₩21,111 per saleable kg. Selling at ₩30,000/kg produces a 29.63% estimated margin and ₩800,000 estimated profit for the batch.

```text
saleable weight = pre-trim weight × (1 − loss rate)
adjusted unit cost = purchase cost per kg ÷ (1 − loss rate)
margin = (selling price per kg − adjusted unit cost) ÷ selling price per kg
expected profit = saleable weight × selling price per kg − purchased weight × purchase cost per kg
```

Profit assumes all saleable meat sells at the entered price and excludes other expenses. The app does not record actual sales or send prices to a scale/POS. Without a quantity, it shows unit economics rather than inventing a batch total.

## Run locally

Requirements: Node.js with the built-in test runner (Node 22+ recommended), npm and Python 3. There are no package dependencies or build steps.

```sh
git clone https://github.com/pyb0987/meat-margin.git
cd meat-margin
npm run dev
```

Open **http://127.0.0.1:4317**, then choose **예시 품목 불러오기** to explore synthetic products. Save a change and reopen the product to inspect its history.

```sh
npm test
npm run check
```

## Architecture and data integrity

```mermaid
flowchart LR
  UI[Phone interface · app.mjs] --> Model[Pricing and validation · model.mjs]
  UI --> Store[Revision-checked writes · store.mjs]
  Store --> DB[(Browser IndexedDB)]
  UI --> Viewport[Input visibility · input-visibility.mjs]
  UI --> Backup[User-triggered JSON export/import]
```

| Module | Responsibility |
| --- | --- |
| `dist/model.mjs` | Pricing formulas, validation, saved history and deletion metadata |
| `dist/store.mjs` | Versioned IndexedDB state and revision checks |
| `dist/app.mjs` | Editing, navigation, explicit saves and backup review |
| `dist/input-visibility.mjs` | VisualViewport-aware scrolling for clipped inputs |
| `test/` | Calculation, workflow, storage-failure and viewport regressions |

Revision checks prevent stale tabs from silently overwriting newer state. Failed writes retain editable drafts. Import previews require explicit replacement; older backups remain supported. Deleted products retain their records for restoration.

Data belongs to the browser origin. Keeping the same origin and a compatible schema preserves it across app updates; clearing browser storage or changing devices requires a backup. There is no cloud synchronization or offline-launch service worker. The remembered target-margin UI preference is separate from backup data.

## Verification and limits

The current suite has **40 passing tests**, plus JavaScript syntax checks. Coverage includes pricing units, revenue-based margin, optional quantity, invalid input, failed saves, immutable history, deletion/restore, legacy backups, Enter navigation and clipped-input scrolling.

Desktop browser checks verified exporting a backup and deletion persistence after reload. Automated import tests use controlled DOM/storage substitutes; a complete physical-phone export/import/reload round trip remains an explicit pilot acceptance task. Positive first-use feedback is not a claim of measured business impact.

## Development approach and next evidence

Developed with AI-assisted implementation and review, guided by direct customer conversations and manual device feedback. Product scope deliberately leaves actual accounting, expense deductions, scale/POS integration, cloud sync and scheduled price changes for later evidence.

- [Product requirements and boundaries](docs/product-boundaries.md)
- [Customer validation plan](docs/customer-validation.md): interviews, repeat-use pilot and a proposed paid-continuation test
- [Interview and pilot record template](docs/pilot-record-template.md)
- [Development iteration and verification log](docs/iteration-log.md)
- [Opt-in analytics contract and dashboard setup](docs/usage-analytics.md)

The proposed pilot and pricing offer are plans, not completed trials or revenue. Identifiable research belongs in ignored `research-private/`, not Git.

## Source publication and private hosting

This is the public source repository. The existing hosted pilot has separate private access controls, and GitHub pushes do not deploy it. Deployment identity/configuration is intentionally excluded from Git and retained locally by the maintainer. Running the app locally does not require that configuration.

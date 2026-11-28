# Meat Margin Notebook / 고기장부

Standalone, buildless Korean mobile prototype. No business-data backend, account workflow, AI calls, analytics, or external fonts. Hosted separately from Career Workspace. Browser records are not included in source or deployments.

Run `npm run dev` and open http://127.0.0.1:4317. Run `npm test` and `npm run check`.

## Product validation

This existing standalone Git repository is the source of truth for the prototype and the next customer-validation stage. The private GitHub repository is https://github.com/pyb0987/meat-margin under the owner’s personal account. GitHub stores source and validation documents; pushing here does not deploy the website. The previous work-account remote is disconnected; deletion of that separate GitHub copy remains pending authorization. Keep the existing private deployment unchanged while validating demand.

- [Customer validation plan](docs/customer-validation.md): hypotheses, interview questions, pilot and payment evidence.
- [Product boundaries](docs/product-boundaries.md): established requirements versus assumptions for other shops.
- [Interview and pilot record template](docs/pilot-record-template.md): consistent observations, including refusals and failed trials.

Keep identifiable interviews, contact details, recordings and real shop exports in ignored `research-private/`, never in source or deployments. Use anonymous shop IDs in shared summaries. No automatic analytics or customer outreach is introduced by this plan.

## Contract

- Purchase cost: KRW per kg. Selling price: KRW per 100g. Quantity: kg BEFORE trimming.
- Saleable weight = purchased weight × (1 − loss%). Assumes all saleable meat sells at the specified price.
- Expected profit = expected revenue − purchase cost, excluding other expenses. No actual-sales or realized-profit tracking.
- Draft calculations never enter history until Save. Previous versions remain immutable; reusing an old version creates a draft and requires a new save.
- IndexedDB stores one versioned state atomically, including products and history. Revision checking prevents lost updates across tabs.
- Session storage recovers an unfinished draft in the same tab when its saved base still matches.
- Backup JSON is validated before an explicit replacement. Export before replacement; restore is transactional.
- Deployment updates preserve IndexedDB at the same origin. Database version 1 is opened without destructive initialization. Future schema changes require tested migration.
- No service worker in v0.1. Reopening loads the deployed website; offline launching is not supported yet.
- Local storage can be cleared or lost. Backup and restore are required for device changes. Home-screen and device-specific behavior still require a real Galaxy test.

Example products are synthetic and loaded only by an explicit button. There is no integration with a scale or POS and no claim that a saved price was applied to either.

## v0.2 mobile UX

Phone-first single-column layout (maximum width 520px). Existing users open directly to the product list. The introduction is visible only with no saved products and no active draft. Opening a product shows only its editor, with a guarded return to the list. Average loss uses an editable percentage and 44px minus/plus controls changing one percentage point per tap. Changes remain drafts until saved; storage and calculation contracts are unchanged.

Validated at 390px: list/editor navigation, 10% to 11% live recalculation, manual entry and disabled decrement at 0%; existing synthetic IndexedDB records survived the update.

## Pricing workflow fixes — 2026-11-26

- Saving briefly disables editor inputs/actions and guards draft replacement until the write completes. Failed saves preserve the draft for retry.
- Blank optional pre-trim quantity preserves unit margin/profit. It persists as the existing zero/unspecified quantity representation; malformed input remains invalid. No storage migration.
- Editor and history share quantity-sensitive profit labels and values, including existing zero-quantity records.

Validation: 12 tests and syntax checks pass. New tests execute the shipped input/save/history handlers with DOM stubs and controlled storage promises, covering pending-save attempts, failure/retry, optional and invalid input, and historical profit basis. Local browser verification saved a synthetic quantity-free product, reloaded real IndexedDB data, and confirmed history shows 29.63% and 8,889 won per saleable kg. Positive 7 kg preview showed 56,000 won. Real Galaxy keyboard behavior remains unverified. Product-focused history, aggregate-period refinements, expenses and scheduling remain deferred.

## Compact inline editor — 2026-11-26

Product names now edit in the heading through an accessible 44px pencil button; new products show the name input immediately. Enter or leaving a nonempty name returns to the heading, while changes remain drafts until Save. Cost, selling price and optional quantity use single-row labels/inputs/units. The previous price is a compact secondary line; results retain sticky positioning.

Validation: 12 existing regression tests, syntax and diff checks pass. Local browser checks at 320px and 390px confirmed no horizontal overflow, inline rename/Enter without implicit save, and sticky result top52px after scrolling expanded details. These are responsive browser checks, not actual Galaxy keyboard verification.

## Target-margin action and concise wording — 2026-11-26

The target percentage and Apply button now share one row at phone widths. Repeated actual-sales disclaimers were removed from the footer, totals and history; affirmative estimate labels and practical calculation basis remain.

Validation: 12 tests and syntax checks pass. Three independent reviewers used separate local browser origins and synthetic products to exercise pricing, target application, inline rename, save/reload and history. Responsive checks at320px/390px found no horizontal overflow and confirmed the adjacent46px controls and pinned results. Physical-phone keyboard testing remains outstanding. Review opinions and screenshots stay in the private research folder, outside Site source.


### Small usability refinements — 2026-11-26
- Remember the last valid target margin per product in this browser; reopening or reloading restores it without applying a price change. This optional UI preference is separate from product history and backup data.
- A fresh calculation shows a neutral entry prompt; entered invalid values still receive validation.
- Omitted weight displays as 미입력 in history and remains compatible with existing zero-valued records.
- Validation: 15 model/workflow tests and JavaScript syntax checks.

## Consolidated pricing footer — 2026-11-26
- Margin, quantity-aware profit and Save share one sticky bottom area. Input scroll margins leave room for the summary; supporting browsers resize content for the virtual keyboard.
- The loss percentage stays visible beside adjusted cost. Its 44px edit button reveals the existing input/stepper; invalid loss automatically reveals the editor and prevents Save.
- Existing calculations, explicit saves, history and persistence remain unchanged.
- Validation: 16 model/workflow tests, syntax and diff checks. Browser trials at 390×844 and 320×568 covered expand/edit/invalid loss, target application, blank weight, Save/reload and scrolling without horizontal overflow. At 390×400, focused price ended at173px above the footer starting249px. This short-viewport probe does not replace a physical-phone keyboard trial.

## Keyboard input visibility fix — 2026-11-26
Real Galaxy screenshots showed the sticky footer covering the focused field despite the earlier reduced-height check. On phone widths, focus within the editor now releases both footer and tabs into normal document flow; very short viewports also keep them non-sticky. This stays stable while moving between fields, disclosure controls, Apply and Save. After leaving the editor at normal height, the footer is sticky again. Results continue updating, but are not guaranteed to remain onscreen during entry: input visibility takes priority.
A small input-visibility module listens to focus and viewport resize, scrolling only a clipped editor input into the visible area. Uses actual VisualViewport offset/height when available, with window fallback; no keyboard detection guesses or scrolling on every keystroke. See https://developer.mozilla.org/en-US/docs/Web/API/VisualViewport for the platform coordinate contract.

## Enter navigation — 2026-11-27
Enter advances to the next visible enabled editor input, skipping collapsed fields. The final quantity field ends entry without saving; Save and target-price Apply remain explicit buttons. Invalid native input stays focused, and Korean IME composition and held-key repeats do not advance fields. Inputs advertise next/done keyboard hints.
Validation: 22 tests and syntax checks pass. Local browser verified name→cost, cost→selling price, target→quantity without applying, quantity→blur without saving, and explicit Save. The export UI reported creating a backup, but the browser download tool stalled and no downloaded file was available for restoration; an end-to-end backup/restore trial and physical-phone Next/Done check remain pending.
Validation: 20 tests and syntax checks pass, including synthetic visual-only resize, panned offset, no-jump visible input, focus change, fallback and resize coalescing. Browser testing focused a name before shrinking390x844 to390x300, then exercised price→target disclosure→Apply→quantity→Save. Inputs remained visible (quantity y77–123 in300px); footer static while editing and sticky again at844px after Save. Physical Galaxy keyboard/bar combination still requires the user's retest; no claim of device verification.

## Select values on Next — 2026-11-27
Enter/Next selects the entire destination value for immediate replacement. Selection repeats after focus settles only if that input is still active; direct taps retain normal cursor placement. All 22 tests and syntax checks pass, including deferred selection and focus-change guarding. Browser testing found inconsistent immediate selection; the guarded deferred adjustment still needs a physical-phone check because the browser tool stopped responding during retest.

## Mobile selection correction — 2026-11-27
The owner confirmed the prior select-on-Enter change still failed on the phone. Numeric editors now use text inputs with inputmode=decimal, so explicit selection ranges are supported, and a registered focusin listener handles focus movement even without Enter. The delayed selection is guarded against focus or value changes. Decimal parsing rejects invalid text before calculation/save; model range checks and storage format remain unchanged. Input accepts nonnegative decimal notation, not hexadecimal, scientific notation or thousands separators.
Validation: 24 tests and syntax checks pass. Actual local browser observed price selection 0–5, replacement typing to 3000, quantity replacement from100 to2, and focus via Tab selecting quantity without Enter. Invalid abc disabled Save;2.5kg saved with expected20,000 won profit. Physical-phone behavior remains for owner verification. Specification: https://html.spec.whatwg.org/multipage/input.html#number-state-(type=number).

## Skip collapsed margin on Next — 2026-11-27
Next explicitly excludes inputs inside closed details or hidden ancestors; layout rectangles alone are insufficient to determine whether a details descendant can receive focus. Browser checks confirmed selling price→quantity when collapsed, selling price→target margin when expanded, and quantity again after reclosing, with full value selection. All25 tests and syntax/diff checks pass, including a regression where a collapsed input still reports a layout rectangle.

## Recoverable deletion and backup verification — 2026-11-27
Saved products have a bottom-of-editor 품목 삭제 action with inline confirm/cancel. Deleted products leave active lists, estimates and visible pricing history; 삭제한 품목 at the bottom of the list restores the original saved product and its full history. Unsaved edits are explicitly discarded only on deletion confirmation. The optional v1 deletedProductIds metadata preserves product/history records and participates in backup validation and revision-checked writes. Existing backups without this field remain valid. Backup preview includes deleted counts and is the explicit replacement confirmation; no duplicate native confirm dialog.
Validation: 28 tests, syntax and diff checks pass. Added deletion/restore round trips, legacy/invalid deletion metadata, no implicit resurrection, failed-write draft preservation, backup preview/no-write, failed import retention and successful replacement tests (DOM/storage substitutes). Actual Chrome local test exported a JSON file containing3 products/3 records and verified deletion after reload plus exclusion from totals (2 products,733,200 won profit). Browser file-chooser automation stalled, so actual file-import/IndexedDB round-trip and phone restore are NOT verified. Exported sample file was independently parsed and validated. User production data was not edited.

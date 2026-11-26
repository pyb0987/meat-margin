# Meat Margin Notebook / 고기장부

Standalone, buildless Korean mobile prototype. No business-data backend, account workflow, AI calls, analytics, or external fonts. Hosted separately from Career Workspace. Browser records are not included in source or deployments.

Run `npm run dev` and open http://127.0.0.1:4317. Run `npm test` and `npm run check`.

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

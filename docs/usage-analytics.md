# Opt-in usage analytics

Implementation verified 2026-11-28. The private pilot deployment is configured; this public checkout intentionally has no project token or allowed origin. Sharing remains off until each browser opts in. Synthetic server and browser events were verified in PostHog Activity. A dedicated dashboard has not yet been created.

## Consent and data boundary

A small inline card offers Details, Allow and Not now once per browser after analytics is configured. Its display is remembered even if the user leaves without choosing; leaving never grants consent. Allow and Not now persist their choice. Existing choices skip the card. A collapsible usage-statistics settings section below the footer explains the recipient/data and keeps a switch available for later changes. No consent modal is used. Clearing browser storage resets these preferences. Sharing is off by default; calculations and saves work without consent. No SDK, replay, automatic click capture, person profile, product identifier, product name, price, cost, loss percentage, quantity, margin value, input text, error text, page URL or referrer is transmitted by our event payload.

The browser generates a random pseudonymous ID only after consent. Events contain that ID, random per-session ID, timestamp, schema version, fixed event names, allowlisted changed-field booleans and timing measures. We request disabled GeoIP enrichment and person processing. The recipient still sees network metadata, including the connection IP and browser HTTP headers; this is pseudonymous usage information, not guaranteed anonymity.

Consent and identity are separate from business records and backup exports. Revocation clears the local analytics ID, drops pending time and prevents new sends; other tabs check the saved consent before sending and react to storage events. Already sent/in-flight events cannot be withdrawn locally. Arrange data deletion through the project administrator when requested. Re-enabling creates a new identity after revocation.

## Measurement contract

- `meat_session_started`: one visit per page/tab load after consent while visible and focused; a new session also begins after 30 minutes without interaction. Reloads and multiple tabs are separate visits. This is **not** PostHog's default cross-tab session model and must not be presented as unique people.
- `meat_usage_time.active_seconds`: incremental active seconds; sum these values. Every 15 seconds, count only visible/focused time within 60 seconds after the latest pointer, keyboard, input or scroll interaction. Reading without interaction can be undercounted. A hidden or unfocused page accrues no active time.
- `session_elapsed_seconds` on time/session-observed events: cumulative observed session span, including idle/background gaps up to the session inactivity boundary. Take the **maximum per usage_session_id**, never the sum. Browser crashes or blocked delivery can truncate it.
- `editor_active_seconds` on a save: active seconds since editor entry or the prior successful save, when measured in the same session. It is not total physical weighing/pricing task time and can include other foreground interactions. Missing time stays missing.
- `meat_product_created`: successful creation, separately from changes.
- `meat_product_saved`: only after the business write succeeds. Properties: `name_changed`, `cost_changed`, `loss_changed`, `price_changed`, `quantity_changed`, `calculated_margin_changed`. Compare the final saved product with its previous saved version locally. Editing then reverting produces no change event. Derived margin compares two decimal places, matching display precision.
- Other fixed events: `meat_editor_opened`, `meat_target_applied`, `meat_history_opened`, `meat_history_reused`, `meat_estimate_opened`, `meat_edit_discarded`, `meat_save_failed`, `meat_product_deleted`, `meat_product_restored`, `meat_backup_export_requested`, `meat_backup_import_succeeded`, `meat_backup_import_failed`, `meat_session_observed`.

Export is a request, not proof a file reached disk. Save failures contain no exception text. Target application records usage, not a saved price change or the entered target percentage. Demo imports are not counted as user product creations.

## Configuration and activation

1. Create a dedicated PostHog project. Keep dashboard access private. Select its US or EU region.
2. Obtain the **public project token** (`phc_...`), not a personal API key (`phx_...`).
3. Keep the public source `dist/usage-config.mjs` unconfigured. In the private deployment checkout, set its exported object to `{projectToken, region: 'US' or 'EU', allowedOrigins: [exact private site origin]}`. Keep the deployment copy separate from this public Git checkout, as with the local hosting manifest. The token is public ingestion configuration, not a dashboard-read credential.
4. Allow only the actual pilot origin. Localhost, previews and public forks remain excluded. Developer use of the real pilot must leave sharing off or be explicitly filtered by its test pseudonym.
5. Test on disposable records: no request before consent; opt in; edit/save a synthetic product; observe only approved event properties in PostHog; hide/show the page; revoke consent and verify no subsequent requests. Confirm region/CORS and successful ingestion before claiming the dashboard works.
6. Deploy through Sites to the existing private project, preserving origin and access policy. Do not enable analytics for the friend on their behalf. Explain the option and let them opt in.

Transport uses the documented [PostHog capture endpoint](https://posthog.com/docs/api/capture), without cookies or referrer. It is best effort: failures are isolated, no business-data queue is retained, no automatic retries are performed, and closing the browser may lose the last interval. Counts are observed activity, not complete accounting. Never infer that zero events means non-use when consent or delivery may be absent.

## First private dashboard

Use explicit event/property aggregations rather than default web analytics:

| Tile | Definition |
| --- | --- |
| Visits | Count `meat_session_started` |
| Active days | Distinct event dates for interactive workflow events, in Asia/Seoul |
| Active minutes | Sum `active_seconds` for `meat_usage_time`, divided by 60 |
| Sessions with saved changes | Distinct `usage_session_id` on `meat_product_saved` |
| Saved changes by field | Count `meat_product_saved` where each changed flag is true |
| New products | Count `meat_product_created` |
| Feature usage | Counts of target applied / history opened / history reused |
| Save problems | Count `meat_save_failed` |
| Observed visit duration | Maximum `session_elapsed_seconds` per session; show median across sessions |

Filter synthetic verification sessions from real-use reports. Do not put a dashboard share link or read credential in the public repo. Start with seven-day and 28-day views. A single participant's usage is identifiable by context; do not publish their individual activity as portfolio evidence without permission.

## Verification so far

40 tests pass, including the registered browser consent/lifecycle handlers with DOM, clock, storage and HTTP substitutes; actual app save handlers emit only after successful persistence. The inline card was inspected at a 390 × 844 viewport. Browser opt-in, a synthetic price save, settings opt-out and reload persistence were exercised; the deployed card was also observed. Browser-origin events arrived in PostHog, including a saved event with price/margin change flags, other flags false and no business values. PostHog retained an IP-address property despite disabled GeoIP enrichment, consistent with the network-metadata disclosure. Server transport received HTTP 200/Ok for four synthetic events. Test pseudonyms are retained in private verification notes for exclusion from reports. Dashboard aggregations remain unverified.

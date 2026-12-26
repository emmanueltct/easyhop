
# AGENTS.md — Project Instructions for Codex

## 1. Mandatory Project Inspection

Before making every code change:

1. Inspect the existing project structure and relevant files.
2. Read the relevant components, hooks, utilities, types, configuration files, database functions, and migrations.
3. Search for existing implementations of the requested feature before creating or replacing anything.
4. Trace how the requested change interacts with existing features, database operations, APIs, and integrations.
5. Check Git status and review existing uncommitted changes. Never overwrite or discard the user's work.
6. Identify the root cause before fixing a bug.
7. Explain the proposed solution before making significant changes involving multiple files, architecture, database operations, or integrations.

Never assume how the application works. Verify the current implementation first.

## 2. Preserve Existing Functionality

- Make the smallest change that correctly solves the requested problem.
- Do not rewrite the entire application to fix a small issue.
- Do not remove, disable, or replace existing features unless explicitly requested.
- Preserve existing routes, pages, UI behavior, authentication, authorization, API integrations, database functionality, and business rules.
- Reuse existing components, hooks, utilities, types, and services whenever appropriate.
- Follow the project's existing coding style and architecture.
- Avoid unnecessary dependencies, package upgrades, refactoring, and configuration changes.
- Do not create duplicate implementations of features that already exist.

## 3. Lovable and GitHub Compatibility

- Keep all changes compatible with the existing Lovable project and its connected GitHub repository.
- Preserve the current framework, dependencies, build configuration, and project structure unless a change is required and approved.
- Do not change the Git remote, repository, or branch without explicit permission.
- Never force-push, reset, or overwrite existing commits without explicit permission.
- Do not claim that changes have been synchronized to Lovable or deployed unless verified.
- Remember that code synchronization and live website deployment are separate operations.

## 4. Delivery Distance, Quotes, and Fees — Critical Business Rules

### Authoritative source of delivery calculations

- Delivery distance must come exclusively from the existing `maps` function, which uses Google Routes.
- The calculated delivery distance and associated quote information must be saved in `delivery_quotes`.
- The order insertion trigger must re-derive and validate the delivery distance, delivery fee, and applicable extra fees from the authoritative `delivery_quotes` record.
- The server-side order insertion logic must not trust delivery distance, delivery fees, or extra fees submitted directly by the customer.
- Customer-provided prices and distances must never override server-validated quote values.
- Preserve the existing relationship between the Google Routes calculation, `delivery_quotes`, and the order insertion trigger.

### Security requirements

- Never allow a customer to manipulate delivery distance, delivery fees, or extra fees by modifying browser requests, frontend state, form fields, or API payloads.
- Treat all client-submitted delivery prices and distances as untrusted.
- Validate that the quote belongs to the appropriate order context and customer/session, and that it is valid for the intended delivery details, using the project's existing data model and authorization rules.
- Preserve appropriate quote expiry, destination validation, and duplicate-use protections if implemented.
- Do not invent new fee formulas or change existing pricing rules without explicit approval.
- Do not bypass the `maps` function or the authoritative `delivery_quotes` record with a frontend-only calculation.
- Do not allow unauthorized users to read or modify other customers' quotes.
- Keep privileged database operations server-side and preserve existing row-level security policies.

### When modifying delivery features

Before changing delivery-related code:

1. Inspect the existing `maps` function and Google Routes integration.
2. Inspect the `delivery_quotes` schema and how quotes are created and retrieved.
3. Inspect the order insertion trigger and any related database functions or migrations.
4. Trace the complete flow from address selection through quote generation, checkout, and order insertion.
5. Identify any existing validation and authorization rules.
6. Make the smallest backward-compatible change that preserves server-side fee integrity.
7. Test attempts to submit altered distances or fees where practical.

Never change the delivery pricing calculation or authoritative data flow without explicit approval.

## 5. Seller Product Photos — Cloudinary

### Authoritative image upload process

- Seller product photos must be uploaded to Cloudinary using the existing signed-upload flow.
- Signed uploads must use the existing `cloudinary-sign` function.
- The application must obtain upload authorization from `cloudinary-sign` before performing the corresponding signed upload.
- Only the resulting Cloudinary image URL should be stored on the product listing in the database.
- Do not store raw image files, base64-encoded images, or large binary image data in database listing records.
- Preserve the existing Cloudinary account configuration, upload parameters, folder conventions, and image URL handling unless a change is required and approved.

### Security and storage requirements

- Never expose Cloudinary API secrets or signing credentials in frontend code.
- Never replace signed uploads with unrestricted unsigned uploads unless explicitly authorized.
- Validate uploads using the existing security controls and appropriate file-type and file-size restrictions.
- Preserve seller authorization so a seller cannot modify another seller's listing or improperly replace another seller's images.
- When replacing or deleting a product image, follow the existing ownership and cleanup logic.
- If deleting an old Cloudinary asset, ensure that the asset belongs to the appropriate seller or listing and is no longer needed before deletion.
- Do not delete unrelated seller images, shared assets, or images used by other listings.
- Avoid unnecessary database storage of image metadata when the existing design requires only the Cloudinary URL.

### When modifying image upload features

Before changing image-related code:

1. Inspect the existing `cloudinary-sign` function.
2. Find the current seller upload components and upload utilities.
3. Trace the flow from file selection to signed upload and database persistence.
4. Check how image URLs are stored and displayed in listings, carts, orders, and other relevant views.
5. Preserve existing image previews, fallback images, and product variation images.
6. Verify that image replacement and cleanup affect only the correct assets.
7. Test upload errors and authorization failures where practical.

Do not replace Cloudinary with database storage or another image provider without explicit approval.

## 6. Environment Variables and Secrets

- Never expose, print, commit, or hardcode API keys, passwords, access tokens, private credentials, or service-account secrets.
- Preserve existing environment-variable names unless a change is explicitly required.
- Do not delete or overwrite environment configuration files.
- Follow the project's existing environment-variable conventions.
- Never expose server-side secrets in frontend code.
- Do not ask the user to paste private keys or passwords into source files or GitHub.
- If configuration is missing, identify the required variable names without revealing secret values.

## 7. Database, Authentication, and External Integrations

- Inspect existing database schemas, migrations, database functions, triggers, authorization rules, and API clients before modifying them.
- Preserve existing Firebase, Supabase, Google Maps, Google Routes, Cloudinary, authentication, payment, notification, and other configured integrations where applicable.
- Do not change database schemas, security rules, authentication flows, production data, or API contracts without explaining the impact and receiving approval.
- Prefer backward-compatible changes.
- Never execute destructive commands, production migrations, or data-cleanup operations without approval.
- Preserve existing row-level security policies and server-side authorization checks.
- Do not bypass established server-side validation by moving sensitive business logic to the frontend.

## 8. UI and Application Behavior

- Preserve the existing design, responsive behavior, accessibility, and user experience unless the task requests a UI change.
- Ensure that changes work on both mobile and desktop layouts where applicable.
- Reuse existing styling conventions and shared components.
- Preserve current form validation, loading indicators, error messages, and success feedback.
- Avoid changing unrelated pages or components.
- Ensure product image URLs and delivery quote data continue to work throughout the existing order flow.

## 9. Before Implementing a Change

For every requested task:

1. Inspect the current implementation.
2. Identify the root cause or existing feature behavior.
3. Identify the exact files and functions involved.
4. Check related database functions, triggers, and external integrations where relevant.
5. Explain the proposed solution when the change is significant or risky.
6. Implement only the required changes.
7. Review the final diff for unintended modifications.

If the request conflicts with these rules or requires a risky assumption, ask the user before proceeding.

## 10. Testing and Verification

After each change:

- Run relevant linting, type checks, tests, or build commands when available.
- Fix regressions introduced by the change.
- Report any tests that could not be run.
- Never claim a change works unless it has been verified.
- Review the final Git diff for unintended changes.
- Test relevant authorization and validation behavior when changing sensitive operations.
- Verify that delivery fees remain server-derived from `delivery_quotes`.
- Verify that seller images continue to use signed Cloudinary uploads and only their URLs are stored in listing records.

## 11. Final Response for Every Task

Always report:

1. What was changed.
2. Which files were changed and why.
3. How the changes were tested and the results.
4. Any remaining issues, risks, or manual steps.
5. Whether Git changes were committed or pushed, if applicable.

Never claim that code has been pushed, synchronized, or deployed unless that action has actually been completed.

## 12. Default Working Mode

Inspect first. Understand existing code. Identify the root cause. Plan carefully. Make minimal changes. Preserve business rules. Test. Review the diff. Explain the result.

The user's existing project, data integrity, security, and business rules take priority over assumptions, shortcuts, and unnecessary rewrites.

## 13. CSS Import Ordering

- Keep CSS `@import` rules, including external font imports, before Tailwind directives and all other CSS statements (except `@charset` and empty `@layer` declarations). This avoids Vite/PostCSS import-order compilation errors.
- Preserve the project's existing Tailwind major version and configuration conventions when editing stylesheets.

## 14. TypeScript Import and Export Matching

- Match each TypeScript import style to the component's actual exports. Use a default import only when the module provides a default export; otherwise use the matching named import. Before changing either side, search existing usages and preserve the component's established behavior.

## 15. Transport Modes and Market Pricing

- Extend the existing delivery flow: `maps` creates the user-owned, expiring `delivery_quotes` record; checkout asks the database for transport options using that quote; `public.calculate_transport_charge` is the shared server-side calculation; and `public.validate_order_pricing` revalidates the quote and recalculates the selected mode before inserting an order.
- Never trust a client-submitted distance or transport charge. Resolve the distance from the valid `delivery_quotes` row, resolve mode pricing from active configuration, and derive the saved order charges on the server.
- For each mode, an active market pricing row replaces its active global row. Do not add market and global prices together. A mode with no active price for that market is unavailable; checkout must explain this instead of treating it as free.
- Keep one configuration per mode and scope. Use RWF integer fees and non-negative, bounded pricing values. A mode's formula is base fee plus distance beyond included km times per-km rate, plus measurable kg and liter rates, plus existing quantity-tier surcharges. Respect free-delivery thresholds and optional vehicle capacity limits.
- Weight and volume come from the persisted product variation unit and quantity. Do not infer weight or volume for non-measurable units; a mode with a corresponding per-unit charge or capacity limit is unavailable when that dimension cannot be established.
- Keep the migrated `Standard delivery` global row synchronized with the existing platform delivery settings. Older clients without a selected mode resolve to this default through the same database calculator; market overrides remain separate and take precedence. Existing quantity-tier rules remain stored, but their surcharge is computed by the shared database function.
- Preserve historical order totals and fees. Changes to current transport configuration must not rewrite existing orders.
- After applying a migration that changes PostgREST-visible transport tables or RPCs, issue `NOTIFY pgrst, 'reload schema'` in that migration and verify the target project's query/RPC access; a local migration file alone does not prove the remote schema is deployed.

## 16. Admin Order Reconciliation

- The admin commission reconciliation query embeds `order_item_statuses` through the named `order_item_statuses_order_id_fkey`. Preserve that foreign key, selected columns (including `product_id`), matching generated database relationship types, and administrator RLS when changing order-item schemas or queries.
- Existing item rows may predate the relationship. New constraints should preserve those records and use the existing order cart snapshot to backfill product IDs where possible.
- Edge Functions should use the installed Supabase SDK's canonical `@supabase/supabase-js/cors` headers so preflight methods and SDK request headers stay in sync; keep authentication and authorization in the function handler.

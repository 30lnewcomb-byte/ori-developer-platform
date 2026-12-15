# Authentication and security

## Sign-in

The application uses Clerk through `@clerk/nextjs`.

- The root layout wraps the application in `ClerkProvider`.
- `proxy.ts` initializes Clerk request context.
- Protected workspace pages call `auth.protect()` at the page/resource boundary.
- API route handlers call `auth()` themselves and return JSON errors when no user is signed in.
- The public landing page remains accessible without a session.

Initializing authentication context in the proxy is not, by itself, authorization. Every protected page, Route Handler, and Server Action must enforce its own access policy.

## API authentication behavior

For the current Projects API:
- A signed-in Clerk session is required.
- The API derives project ownership from the verified server-side Clerk session.
- The API does not accept an owner ID from the request body.

## VM control boundary

The `/vm` page is an administrator-only control surface. A server-side Route Handler checks the Clerk user ID against `ORI_DEVELOPER_ADMIN_USER_IDS`, enforces same-origin requests, validates every action, and proxies requests to the same VM runtime used by Ori Platform. The VM API key is never sent to the browser.

The console supports status, workspace listing and reading, explicit file writes, and the existing allow-listed commands (`cat`, `echo`, `ls`, `pwd`, `python`, `python3`). It does not expose shell interpretation, network access, host paths, file deletion, or workspace reset. The VM runtime remains the final enforcement boundary.

Configure `ORI_VM_API_KEY` as a server-only deployment secret. `ORI_VM_URL` is optional and defaults to the current VM runtime hostname.

The VM status response is reduced before rendering. The Developer Platform does not display the absolute workspace path, process user ID, or raw command inventory.

## Authorization and data isolation

- Authenticate every protected resource on the server.
- Derive the acting identity from the verified Clerk session.
- Scope data queries to the authenticated owner or an explicitly authorized membership.
- Treat client-supplied IDs as selectors, not proof of permission.
- Do not expose shared VM workspace contents to ordinary developer accounts.

## Secret handling

- Never commit Clerk secret keys, database URLs, VM API keys, or provider credentials.
- Never place private credentials in `NEXT_PUBLIC_*` variables.
- Never log full secrets or return them in API responses.
- Keep administrative credentials separate from application workload credentials.
- The VM API key is used only in a server-side request to the VM runtime.

## Production authentication readiness

Production Clerk readiness must be verified separately. A public deployment using a Clerk development instance is not production-ready for real users. Before inviting external users, configure an owned domain and the corresponding Clerk production instance, then use production keys only in Vercel Production. Do not swap keys until the owned domain and Clerk production instance are ready.

## Future API keys

Ori-managed API key issuance, scopes, one-time secret display, rotation, and revocation are not implemented. Do not send a Bearer token expecting the Projects API to accept an Ori API key.


## Profiling boundary

The `/profiling` page is restricted to the same explicit administrator allowlist. Its server route reads authenticated aggregate metrics from `/v1/metrics` on Ori VM and Ori Intelligence. Model prompts, generated text, tool arguments, and file contents are not stored in the metrics. Profiles are process-local and reset when a service restarts.

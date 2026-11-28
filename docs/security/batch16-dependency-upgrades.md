# Batch 16 — frontend production dependency upgrade record

## Scope and result

Frontend only; every changed package stayed within its existing major. CMS dependencies were not changed. Nothing was pushed or deployed.

| Production audit | Critical | High | Moderate | Total |
|---|---:|---:|---:|---:|
| Before Batch 16 | 0 | 3 | 2 | 5 |
| After step 1 — Next/PostCSS chain | 0 | 1 | 0 | 1 |
| After step 2 — Sharp | 0 | 0 | 0 | 0 |
| Step 3 verification | 0 | 0 | 0 | 0 |

Real final command output:

```text
npm --prefix indianexaminfo-frontend audit --omit=dev
found 0 vulnerabilities
```

## Commits and package changes

1. `75241ff` — Next `15.5.28 → 15.5.29`, matching `eslint-config-next`, direct PostCSS `8.5.31`, and same-major overrides for PostCSS `8.5.31`, `source-map-js 1.2.2`, and `postcss-selector-parser 6.1.5`.
2. `335b782` — override Next's older Sharp with stable, advisory-patched Sharp `0.35.5`; allow only Sharp's native install script.
3. Step 3 — verification report and fresh evidence; no production finding remained to upgrade.

The first Next relock downgraded several already-patched transitive packages. Step 1 corrected that in the same commit with explicit same-major overrides; the final tree resolves Next's nested PostCSS to `8.5.31`, not `8.4.31`.

Lighthouse `12.8.2` and `puppeteer-core 23.11.1` were restored with `npm install --no-save` for QA after npm removed the previously extraneous tools. They are not product dependencies and are not in the lockfile.

## Gates after every step

Each step passed:

- Frontend Vitest: **80 files / 899 tests passed**.
- Frontend TypeScript: `tsc --noEmit` passed.
- Next production build: **156 static pages generated**.
- Local read-only crawl: **873 URLs, all HTTP 200, 2 known orphans, 0 duplicate titles, 0 canonical mismatches**.
- Five-page mobile Lighthouse spot check: home, SSC CGL, ambulance-driver vacancy, government-jobs listing, CLAT article.

| Step | Home LCP | Home CLS | Home a11y | SSC LCP | Vacancy LCP | Listing LCP | Blog LCP |
|---|---:|---:|---:|---:|---:|---:|---:|
| 1 | 3687 ms | 0 | 0.95 | 3443 ms | 3293 ms | 3744 ms | 3146 ms |
| 2 | 3594 ms | 0 | 0.95 | 3417 ms | 3390 ms | 3724 ms | 3090 ms |
| 3 | 3535 ms | 0 | 0.95 | 3420 ms | 3481 ms | 3634 ms | 3294 ms |

These are single-run dependency spot checks, not paired performance acceptance tests. Homepage acceptance uses the separate multi-run Batch 16 evidence.

Sharp image optimization was smoke-tested after step 2 with an allowed remote JPEG:

```text
200 image/jpeg
```

No major upgrade, `npm audit fix --force`, migration, provider call, social change, or Edge deployment was performed.

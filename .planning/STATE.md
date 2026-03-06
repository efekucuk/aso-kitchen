# ASO Kitchen - Project State

**Project:** ASO Kitchen
**Status:** Active (live product)
**Last activity:** 2026-03-06 - Completed quick task 3 (improve icon generation prompts)

## Current Position

Product is live at https://aso.kitchen. Using GSD quick tasks for maintenance and improvements.

### Quick Tasks Completed

| # | Description | Date | Commit | Directory |
|---|-------------|------|--------|-----------|
| 1 | Fix security vulnerabilities from audit | 2026-03-06 | 67ec214 | [1-fix-security-vulnerabilities-from-audit](./quick/1-fix-security-vulnerabilities-from-audit/) |
| 2 | Allow free users to keep images forever | 2026-03-06 | 5c2182e | [2-allow-free-users-to-keep-images-forever-](./quick/2-allow-free-users-to-keep-images-forever-/) |
| 3 | Improve icon generation prompts (text + quality) | 2026-03-06 | 6978195 | [3-improve-icon-generation-prompts-respect-](./quick/3-improve-icon-generation-prompts-respect-/) |

### Decisions

- SSRF protection via protocol + hostname allowlist (DNS-based private IP blocking not available in Edge/serverless)
- CSP with unsafe-inline/unsafe-eval for script-src (required by Next.js), restrictive on other directives
- API key timing-safe validation via prefix lookup + crypto.timingSafeEqual
- Regex-based text-request detection in prompts for zero-latency conditional text handling

### Blockers/Concerns

None currently.

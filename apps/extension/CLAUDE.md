# apps/extension rules
- WXT (Manifest V3, Chrome + Firefox). One adapter per service in `src/services/<service>.ts` implementing `ServiceAdapter`.
- Permissions: only what the manifest already has. Adding a permission or host = ADR + security-auditor review.
- Never touch DRM, never fetch or record video streams. Read on-screen captions or tab audio (user gesture) only.
- Content scripts: no innerHTML; shadow DOM for overlay; check `sender.id` on every runtime message.
- Shared logic lives in packages/*, not here.
- Adding a site, step by step: `docs/contributing/extension-site.md`. Refused services: `docs/contributing/rules.md`.

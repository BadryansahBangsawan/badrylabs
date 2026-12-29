# 0001. Public site and dashboard are two Workers

**Status:** accepted, 2026-12-29

The site is read by strangers and must load instantly. The dashboard can freeze customers of live apps. In one Worker they
would share secrets, bundle and deploys.

**Decision:** `apps/web` holds no secret and no database binding. It reads a published snapshot from KV and passes stories
and visits to `apps/hq` through a service binding. `apps/hq` has the database, the jobs, the API and the sign-in.

**Consequences:** a hole in the site exposes nothing. Publishing is a KV write, not a deploy. Two configs to keep, which is
acceptable; more services than these two are not wanted.

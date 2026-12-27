# Frontend boundaries

- FE is UI and API calls only.
- Do not add server code, database access, secrets, or business logic.
- API changes are requested from the BE team.
- Everything in a `VITE_` variable is public browser data. Never put credentials, signing keys, provider keys, or private values there.
- Treat the tenant path/ID and every request from the browser as untrusted. The BE authenticates users, authorizes tenant access, validates input, and enforces limits.

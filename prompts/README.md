# AI Prompt & Conversation History (`prompts/`)

Per the Incubyte TDD Kata submission requirements, this directory stores unedited exports of the AI development conversations used on this project (with only database credentials, API/PAT tokens, and local filesystem paths redacted).

## Included Exports

| File | AI Tool | Format | Notes |
|---|---|---|---|
| [`antigravity-gemini-session.jsonl`](antigravity-gemini-session.jsonl) | Gemini (Antigravity IDE) | Unedited JSONL transcript | Full raw session log from project audit, frontend/admin UI upgrades, Spring Boot migration, Render/Neon troubleshooting, and documentation/test verification. Redacted only credentials (`<REDACTED_DB_PASSWORD>`, `<REDACTED_DB_USER>`, `<REDACTED_NEON_HOST>`, `<REDACTED_TOKEN>`) and local machine paths (`<USER_HOME>`, `<WORKSPACE_ROOT>`). |

## External Sessions Requiring Manual Export (If Applicable)

Because ChatGPT web and earlier standalone Claude sessions run outside this IDE workspace and cannot be accessed programmatically from this environment, export and commit any additional conversations you ran in those tools directly into this directory before final submission (for example `chatgpt-session.md` or `claude-session.md` or public share links — unedited and unsummarized).

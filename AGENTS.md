<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

# Protected files

- Never delete, overwrite, rename, or empty `.env` or any `.env.*` file.
- Never remove or change existing variable names or values. Only append new variables, and only when I ask.
- Never run commands that touch these files (rm, mv, git clean, git checkout/restore/reset on them, sed -i, > redirection).
- Don't print or copy secret values into chat, logs, or commits.
- If a task seems to need changing .env, stop and ask me first. Put new keys in `.env.example` with placeholder values.
<!-- END:nextjs-agent-rules -->

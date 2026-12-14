# First public ShopAudit release

1. Review tracked files and commit history with the owner. Keep credentials, customer data, and private audit reports out of the public repo.
2. Merge the verified branch and recheck default-branch CI. Change repository visibility only with owner approval.
3. Ship a source release first. Pin the tested commit, verify a fresh build, and link the sample report. Publish npm packages only after verifying scope ownership and the installed CLI outside the workspace.
4. Share the tool with real Shopify theme developers and track actual issues, fixes, and feedback. Do not claim unmeasured adoption.
5. The [Codex for Open Source application](https://openai.com/form/codex-for-oss/) asks for a public repo and GitHub profile. Describe genuine maintainer work, such as triaging false positives, reviewing contributions, and maintaining releases.

Keep the dashboard local or restricted to trusted users. Use a static sample report for a public demo until hosted audit inputs and network egress are independently protected.

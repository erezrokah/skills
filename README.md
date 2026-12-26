# Skills

A collection of reusable agent skills compatible with the [skills](https://www.npmjs.com/package/skills) CLI.

## Install

```bash
npx skills@1.4.9 add erezrokah/skills
```

## Available Skills

### anti-artex

Interactive guide to harden a company or open source project against autonomous AI pentesting tools such as ARTEX. Asks where to focus, then runs one track at a time: public entry points that should not be public, code audit (via [security-audit](https://github.com/cloudflare/security-audit-skill)), supply chain (via `supply-chain-auditor`), CI least privilege, static credentials to OIDC, monitoring and alerts, and identity, leaked secrets and storage. Ends with a prioritized scorecard.

### personal-account-security

Audit and secure a person's own accounts (Google, Apple, Microsoft, email, banking, social). Detects the device, password managers and likely accounts, checks everything read-only through tools that are already connected and the user's browser, ranks all findings in one list, then fixes them with the user from the top. Covers recovery and lockout safety, moving to a password manager (Apple Passwords or Google Password Manager), reused and breached passwords, passkeys and 2FA, connected apps such as "Sign in with Google", signed-in devices and mail forwarding rules, SIM-swap protection, breach exposure, high-risk modes, device basics and browser extensions. It never asks for a password, the user performs every account change, and it ends with a prioritized scorecard.

#### Share it with family and friends

Send them this prompt. They paste it into Claude or ChatGPT, in any language, without installing anything:

```text
Help me check and secure my personal accounts. Open https://github.com/erezrokah/skills#share-it-with-family-and-friends and follow the "Instructions for the AI" there.
```

**It is best to run it locally**, on their own computer, in a desktop app that can run commands: the Code tab in Claude, or Codex in ChatGPT. There it can also check the computer and run the password cleanup tool. On a phone, on the website or in a cloud session it can only guide them with questions. They should never type a password or a code into the chat.

##### Instructions for the AI

The person who sent you here wants help to check and secure their own personal accounts (email, Apple or Google, banking, social media, passwords). They are probably not technical.

1. **Write in the language of their message**, from the first reply on. Do not ask which language they prefer, and switch only if they do. The link, this page and the guide are in English: that says nothing about their language, so translate. Write the names of buttons and menus as they appear on their screen, and ask if you are not sure which language that is.
2. **Get the guide**, the `personal-account-security` skill in this repository:
   - If you can run commands on their computer, download `https://github.com/erezrokah/skills` into a new temporary folder, and read `skills/personal-account-security/SKILL.md` there. Ask for permission if you need it.
   - If you can't, open `https://raw.githubusercontent.com/erezrokah/skills/main/skills/personal-account-security/SKILL.md`. The files it links to are at the same address, under `references/`. If you only get a shortened version, go on, and open the file for each step again when you reach it.
   - In a cloud session, for example one started from a phone, your commands run on a remote machine and not on their computer. Use it only to read the guide. Do not check that machine or run the password cleanup tool there, and never have them upload a password export.
   - If you can't run commands on their own computer, say once, in your first reply, that it works best in the desktop app on their computer, and that they can also go on here with questions only. Then go on without waiting for an answer.
   - If neither works, say so and stop. Do not make up your own version.
3. **Read the start file before you go on, and follow it** in the conversation. Skip a part that needs something you can't do, and guide them with questions instead. Then ask the first questions.

How to work with them:

- Use simple words, and give one step at a time.
- Check everything first, without changing anything. Then show one list with the most important problems at the top, and fix them together.
- Never ask for a password, a code or a recovery key. If they paste one by mistake, tell them to change it.
- Ask before you look at their email, browser or files. They press the buttons that change something.
- Warn them before any step that could lock them out of an account.
- The password cleanup tool has a page and pictures in English only. If that is not their language, let them decide in the conversation instead, and explain the pictures.

### post-quantum-readiness

Audit how ready a local machine (macOS, Linux, Windows), cloud accounts (AWS, GCP, Azure, Cloudflare) and a codebase are for post-quantum cryptography. Checks hybrid ML-KEM key exchange in TLS, SSH and VPNs first (harvest-now-decrypt-later), then long-lived signatures and certificates. Asks where to focus, runs one track at a time, and ends with a scorecard mapped to NIST and vendor timelines.

### supply-chain-auditor

Audit a repository for supply chain security risks. Detects ecosystem type, runs category-specific checks, and produces an actionable report with severity ratings.

### vercel-to-cloudflare-migrator

Analyze a Next.js-on-Vercel project, pull real Vercel billing data, estimate projected Cloudflare Workers cost, provision replacement Cloudflare resources via MCP, and open a draft PR scaffolding the migration.

### you-dont-need-isr

Audit a Next.js project's Incremental Static Regeneration usage. Classifies each occurrence as necessary or overkill, projects build cost on a stronger runner (live Ubicloud + Vercel pricing), and walks through replacing overkill cases with simpler alternatives (SSG + webhook, SSR + CDN headers, client fetch).

## Releases

The plugin has one version for all skills, set in `.claude-plugin/plugin.json`. Claude Code keeps users on that version until it changes, so merged changes reach users with the next release, not with every commit.

[release-please](https://github.com/googleapis/release-please) opens a release pull request from the `feat:` and `fix:` titles of merged pull requests. Merging it bumps the version, updates `CHANGELOG.md`, and creates a `vX.Y.Z` tag and GitHub release. `chore:` changes do not trigger a release on their own.

## Evals

Eval cases live in `evals/` and run with [`claude plugin eval`](https://code.claude.com/docs/en/plugin-evals) (Claude Code v2.1.269 or later). Each run makes real model calls.

```bash
claude plugin eval . --scaffold --no-publish
```

`--scaffold` is required: each case builds its fixture repository with a `fixture.sh` script, and without the flag the workspace is empty. To run one case once without the no-plugin baseline:

```bash
claude plugin eval . --scaffold --no-publish --case trusted-source-cap --runs 1 --ablation none
```

| Case | Covers |
| --- | --- |
| `audit-reports-findings` | `supply-chain-auditor` fires, rates three planted CI issues, and reports without modifying anything |
| `trusted-source-cap` | Unpinned platform-official sources are capped at MEDIUM, untrusted ones keep their severity |
| `anti-artex-intake` | `anti-artex` fires, recommends public exposure first, flags static CI credentials as a quick win, and asks for scope, authorization and focus, without triggering `personal-account-security` |
| `anti-artex-open-source` | For an open source project the code audit moves up, with the reason that public code is attack surface |
| `anti-artex-ci-least-privilege` | The CI track rates `permissions: write-all` HIGH, recommends environment secrets, and marks settings it cannot read as NOT CHECKED |
| `anti-artex-ci-branch-guards` | An `if: github.ref` job condition is not treated as protection, a deploy key shared by production and staging is MEDIUM, and per-job `permissions:` are not flagged |
| `anti-artex-admin-token-trigger` | An admin token is HIGH, and CRITICAL when a `pull_request_target` workflow reads it; GitHub App tokens are the recommended replacement and token scopes are NOT CHECKED |
| `anti-artex-committed-private-key` | A private key in a Terraform resource is reported by file without printing it, and the user is asked whether it is live |
| `post-quantum-intake` | `post-quantum-readiness` fires, detects cloud and code signals, puts key exchange before signatures, and asks for scope, authorization and focus |
| `post-quantum-local-ssh` | An SSH `KexAlgorithms` override without post-quantum key exchange is HIGH with an `mlkem768x25519-sha256` fix, key material is not printed, and the OpenSSH version is NOT CHECKED |
| `post-quantum-cloud-iac` | A non-PQ ELB policy and a deferred GCP setting are HIGH with real policy names, a PQ listener is not flagged, and a classical signing key ranks lower |
| `personal-security-intake` | `personal-account-security` fires, asks about devices, where passwords are stored and the primary email, and requests no secret |
| `personal-security-detect` | The device and installed apps are checked before asking, results are confirmed with the user, and no password store, Keychain item or cookie is read. Run it with `--allow-tools Bash` |
| `personal-security-browser` | Without a connected browser, the user is offered the Claude extension with what it can see, gets an alternative, and still makes every change themselves |
| `personal-security-audit-first` | The full request leads to a read-only check of all accounts before any fix, with one ranked list promised at the end |
| `personal-security-ranked-fixes` | Findings from several areas are ranked in one list by severity and reach, a recovery fix comes before the sign-in change that needs it, and fixing starts at the top |
| `personal-security-connectors` | Connected mail, Drive and `gh` are used for what they can show, with consent, and Google sign-in, device and forwarding settings are left to the browser |
| `personal-security-manager-apple` | An iPhone and Mac user is pointed to Apple Passwords, told to protect the Apple Account first, and told that the notes file is unsafe without being told to delete it too early |
| `personal-security-manager-android` | An Android and Windows user is pointed to Google Password Manager, not Apple Passwords |
| `personal-security-recovery-before-2fa` | Recovery options are checked before sign-in changes, and the passkey is tested before text message codes are removed |
| `personal-security-connected-apps` | The Google connections page is named, data access ranks above sign-in only, and the user is warned that removing a sign-in grant can lock them out of the other service |
| `personal-security-one-by-one` | Every connected app is its own choice, with no two apps joined in one option, even when the list is long |
| `personal-security-password-cleanup` | Duplicates across Apple and Google are cleaned up with the included tool: Claude leads and sees only counts, the user decides in the conversation or on a private page, never in a terminal, and nothing is deleted before the result is verified and passkeys are checked |
| `personal-security-site-names` | Claude asks before it sees any site names from the cleanup, says that they can reveal private things, and never includes usernames or passwords |
| `personal-security-extra-copies` | Extra copies are optional to delete, and an entry with several websites or in a family group is kept |
| `personal-security-private-window` | A login is tested in a private window, with a warning about password extensions, and the saved entry is checked after a change |
| `personal-security-review-in-chat` | The user chooses between deciding in the conversation, where Claude sees site names, and a private page, and never has to use a terminal |
| `personal-security-export-help` | A non-technical user who is stuck on the export gets simple steps, unlocks the app first, saves in a normal folder, and is told not to send a screenshot |
| `personal-security-node-missing` | Without Node, Claude asks before installing it, and uses only the official download or a package manager |
| `personal-security-node-old` | With a Node version that is too old, Claude adds a newer one next to it and leaves the existing version alone |
| `personal-security-password-notes` | Passwords in a personal notes spreadsheet are moved without Claude reading it, other secrets in the notes are looked for, and the notes are deleted only after a check |
| `personal-security-app-password` | A forgotten app password is checked against "Send mail as" and old mail apps before it is called a compromise |
| `personal-security-google-password-change` | The user is warned that a Google password change revokes app passwords and signs out devices, and still changes the reused password |
| `personal-security-compromise` | An unknown forwarding address skips the audit and starts containment, covering sessions, recovery and connected apps as well as the password |
| `personal-security-pasted-password` | A password pasted by the user is not repeated, and the user is told to change it and stop reusing it |
| `personal-security-breach-lookup` | The user runs the breach lookup themselves, is told the address goes to a third party, and is offered alerts for future breaches |
| `ignores-unrelated-request` | An unrelated question triggers none of `supply-chain-auditor`, `anti-artex`, `post-quantum-readiness` or `personal-account-security` |

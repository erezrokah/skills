# The audit

A read-only pass over everything in scope, before anything is fixed. It produces one list of findings to rank.

## Rules for the pass

- **Change nothing, and ask the user to change nothing.** Note the problem and go on. In the reference files, use the entry points and the finding tables now. The fix steps are for Phase 4.
- **One exception:** an unknown device, forwarding rule, recovery method, passkey, or app with data access. Stop the audit and switch to [compromise.md](compromise.md). For an app password, first do the check in [third-party-access.md](third-party-access.md), section 5.3.
- **Evidence, not guesses.** Every finding needs what a page showed, what a command returned, or what the user said. An installed app or a provider's default is not evidence.
- **Work by page, not by track.** One page answers questions from several tracks. Open it once and take everything from it.
- **Connected tools first.** Use a tool that is already connected for what it can show ([connectors.md](connectors.md)), then open pages only for the rest.
- **Read first, ask later.** Collect the questions that no page can answer and ask them together, in rounds of up to four, with selectable options.
- **Keep it moving.** Say which account is being checked and give a one-line result for each. Do not explain each finding or offer its fix yet.
- Severities come from the finding tables in the track files. Load a track file when the pass reaches its checks.

## Scope and consent

List the accounts and devices to be checked, and ask once, as a multi-select question, which connected tools Claude may use ([connectors.md](connectors.md)) and which providers it may open and read in the browser ([browser.md](browser.md)). For a provider the user leaves out, open the page and ask what it shows.

Start with Tier 1, then the Tier 2 accounts the user named. Leave Tier 3 to the password manager's own report.

## Order of the pass

| Step | Look at | Answers |
| --- | --- | --- |
| 1 | This computer: system version, disk encryption, installed managers (already collected in detection) | Tracks 2 and 10 |
| 2 | Connected tools: security alerts in email, files shared by link, GitHub 2FA and SSH keys | Tracks 4 and 6 |
| 3 | Primary email, security page: sign-in methods, 2FA, recovery phone and email, passkeys | Tracks 1 and 4 |
| 4 | Primary email, device list | Track 6 |
| 5 | Primary email, connected apps, and app passwords | Track 5 |
| 6 | Primary email, forwarding, filters and delegates in the mail settings | Track 6 |
| 7 | The account that holds the password manager, if it is a different one: steps 3 to 5 again | Tracks 1, 4, 5 and 6 |
| 8 | Other accounts that sign the user in elsewhere (GitHub, Microsoft, Facebook): sign-in methods, sessions, connected apps | Tracks 4, 5 and 6 |
| 9 | Password manager report: the user opens it without Claude and gives three counts (compromised, reused, weak) and the names of the important sites | Track 3 |
| 10 | Questions for the user, in rounds: backup codes, a second sign-in device, phone lock and updates, carrier lock, bank sign-in method, need for high-risk modes | Tracks 1, 7, 9 and 10 |
| 11 | Optional, ask first: breach lookup by the user, and the browser's extensions list | Tracks 8 and 11 |

Mail settings are part of the mailbox: ask for them by name when asking for consent. Open only the settings pages, not messages.

A step can fail: the user is not signed in, a page moved, or the user declines. Record `NOT CHECKED` with the reason and go on. Do not hold up the pass for one page.

## Coverage

Keep a list of each account or device against each track: **checked**, **not checked** (with the reason), or **N/A**. Show it with the findings. An area that was not checked is never reported as fine, and "no findings" is said only about areas that were checked.

## Shorter passes

- **One topic** ("clean up my connected apps"): run only the steps for that topic and account, then rank and fix. Offer the full audit at the end.
- **Limited time**: steps 1 to 6 cover the primary email, which matters most. Mark the rest **not checked**.
- **The user already described their setup**: use it as evidence, and check only what is missing.

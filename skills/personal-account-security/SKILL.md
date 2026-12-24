---
name: personal-account-security
description: Interactive guide to secure a person's own accounts - Google, Apple, Microsoft, email, banking, social. Walks through recovery options, moving to a password manager (Apple Passwords or Google Password Manager), fixing reused and breached passwords, passkeys and 2FA, removing unused "Sign in with Google" and other connected apps, signed-in devices and mail forwarding rules, SIM-swap protection, breach exposure, high-risk modes, device basics and browser extensions. Use when the user asks to secure their personal accounts, set up a password manager, stop reusing passwords, turn on passkeys or 2FA, check if their data was leaked, or clean up apps connected to their account. Activate for partial matches like "which apps can read my Gmail?", "is SMS 2FA safe?", "I use the same password everywhere", "was my email leaked?", or "I think my account was hacked". Not for securing a company, organization or codebase.
---

# Personal Account Security

An interactive guide for one person securing their own accounts. It checks what it can by itself, asks the user to confirm and fill the gaps, recommends an order, runs one track at a time, and ends with a scorecard. The user is often not technical: use plain words, give one step at a time, and wait for the user to say a step is done before giving the next.

## Threat model

Most personal account takeovers come from a short list of causes:

1. **Reused passwords.** One breached site gives an attacker the password for every other site that shares it.
2. **Phishing.** A fake sign-in page collects the password and the 2FA code. Passkeys and security keys cannot be phished this way.
3. **Weak recovery.** The attacker resets the password through an old recovery email, a phone number taken over by SIM swap, or security questions.
4. **Access that was granted and forgotten.** Old connected apps, app passwords, signed-in devices and mail forwarding rules keep working after a password change.
5. **A stolen or unlocked device.** The device holds the sessions and often the password manager.

The **primary email account** is the most important one: it can reset the password of almost every other account. The account that holds the password manager (Apple Account or Google Account) is next. Rank everything by what a stolen copy would reach.

## Rules

- **The user's own accounts only.** Do not help inspect or change another person's account unless that person is present and asks. For a work or school account, say that the employer's IT team manages it, and limit the help to what the user can set themselves.
- **Never see a secret.** Never ask for, read, or repeat a password, passcode, backup code, recovery key, 2FA setup key or QR code, one-time code, or security answer. Do not read password exports, password notes, or screenshots of them. Ask for counts and site names only. If the user pastes a secret, do not repeat it, tell them to change it, and continue.
- **Look, but ask before reaching further.** Checking the names of installed apps needs only a notice. Searching email or reading a page in a signed-in browser needs a yes first. Opening a page for the user to look at needs only a notice. Never open password stores, browser profiles or history.
- **The user does the sensitive actions.** The skill gives the page and the steps. The user signs in, changes passwords, adds or removes sign-in methods, and removes access. After the user agrees, a browser tool may open and read settings pages. It never types credentials and never makes a change itself: the user presses the button.
- **Lockout is the main risk.** Do Track 1 for an account before changing how the user signs in to it. Add the new sign-in method and test it before removing the old one. Never remove the last working method.
- **Do not invent settings paths.** Provider menus change often. Use the entry points in the reference files. If the user says a label or page is not there, search the provider's own help site for the current path, and say that the path changed. If it cannot be confirmed, record `NOT CHECKED`.
- **Open the page, do not dictate it.** When a step happens on a web page, open that page for the user before asking about it. See [references/browser.md](references/browser.md).
- **Official pages only.** Open or name only the provider's own domain, from the reference files or the provider's help site, never a link from an email or message. Do not recommend paid account recovery or data removal services.
- **Ask before sharing an identifier.** A breach lookup sends the user's email address to a third party. Ask first (Track 8).
- **Do not install tools without asking.** Recommend only the built-in or free options in the reference files unless the user asks for alternatives. If the user already uses a reputable password manager, keep it.
- **Stop for signs of compromise.** An unknown device, forwarding rule, recovery address or connected app is not a normal finding. Report it at once and switch to [references/compromise.md](references/compromise.md).

## Phase 1: Intake

If the user's message already shows a sign of compromise, skip detection and the questions, and load [references/compromise.md](references/compromise.md).

### Detect first

Do not ask for what can be found. Load [references/detection.md](references/detection.md) and check this device: system type, installed password managers and browsers, and apps that suggest an account. If an email or browser tool is already connected, offer to use it to suggest accounts, and wait for a yes. Then show a short summary of what was found and what could not be checked.

If no tool can check the device, go straight to the questions.

### Ask with controls

Use the client's question tool with selectable options when there is one (`AskUserQuestion` in Claude Code), not a list of questions in text. If there is none, ask in one message with short numbered options.

- Leave out any question that the user already answered. Detected items still need confirmation.
- Put detected items first, and mark them in the label or description: "Mac (this device)", "WhatsApp (app installed)".
- Allow several answers for devices, password storage and accounts. Use one answer for the primary email, sign-in method and reason.
- Always leave a way to add something in free text. `AskUserQuestion` adds "Other" itself. Tell the user that service names are enough, and never to type a password there.
- `AskUserQuestion` takes up to four questions with two to four options each. Group options ("Windows or Linux computer") or split a long list across questions by category (money, social, cloud). Do not drop a detected item to make it fit: name it in the question.

Ask in two rounds:

**Round 1**

1. **Reason** - routine cleanup, or a sign that something is wrong (a login alert, a password that stopped working, messages they did not send).
2. **Devices** - which phones, tablets and computers they use, with the detected ones first.
3. **Where passwords are stored today** - memory or paper, a notes app or spreadsheet, the browser, or a password manager (name the detected one, Apple Passwords or Google Password Manager). Ask for the place, never the passwords.
4. **Primary email** - which provider (Gmail, iCloud, Outlook, other).

If the reason is a sign that something is wrong, stop here and switch to the compromise steps.

**Round 2**

5. **Reuse** - if any password is used on more than one site.
6. **Email ownership** - if the primary email belongs to them or to an employer or school.
7. **Email sign-in** - password only, a code by text message, an app or prompt, or a passkey. Offer "not sure" by name when there is room.
8. **Accounts that matter most** - up to five whose loss would hurt most, with the detected ones as options.

Use the same controls for later choices: which track to run, which findings to fix now, and what to do at the end of a track. For the track choice, show the full table first, then offer the top three recommended tracks and "stop here". Say that any other track can be typed in.

Set flags from the answers:

| Answer | Flag |
| --- | --- |
| Only Apple devices | `apple-only` |
| Any Android device or Chromebook | `android` |
| iPhone or Mac together with a Windows computer | `apple-windows` |
| Passwords in memory, on paper, in notes or a spreadsheet | `no-manager` |
| A password used on more than one site | `reuse` |
| Already uses a dedicated password manager | `has-manager` |
| Primary email belongs to an employer or school | `managed-email` |
| The primary email, or any account they name, sends sign-in codes by text message | `sms-codes` |
| Any sign that something is wrong | `compromise-suspected` |

### Recommended order

Default: **1 → 2 → 3 → 4 → 5 → 6 → 7 → 8 → 9 → 10 → 11**. Tracks 1 to 6 are the core. Tracks 7 to 11 are shorter.

Adjust the recommendation:

- `compromise-suspected` → do not show the menu first. Load [references/compromise.md](references/compromise.md), and return to the menu when the account is contained.
- `has-manager` → reduce Track 2 to confirming that the manager account itself is protected, and recommend Track 3 right after Track 1.
- `no-manager` and `reuse` → say that Tracks 2 and 3 together remove the most common cause of takeover, and that they take the longest. Suggest doing Track 3 in short sessions.
- `sms-codes` → move Track 7 right after Track 4.
- `managed-email` → say which tracks the employer controls (2FA policy, connected apps), and ask which personal email account receives password resets for their personal accounts. Treat that one as the primary email.
- Limited time → Track 1 and Track 4 on the primary email account alone is the best 20 minutes.

Present the menu as a short table (track, one-line description, recommended position, rough time). Let the user pick. Do not force the order, but when the user picks a track that changes sign-in methods (2, 3, 4, 9) before Track 1, run the Track 1 checks for the affected account first and say why.

## Phase 2: Run a track

Load only the reference file for the chosen track:

| # | Track | Reference |
| --- | --- | --- |
| 1 | Recovery and lockout safety | [references/recovery.md](references/recovery.md) |
| 2 | Password manager | [references/password-manager.md](references/password-manager.md) |
| 3 | Reused and breached passwords | [references/passwords.md](references/passwords.md) |
| 4 | Passkeys and 2FA | [references/passkeys-2fa.md](references/passkeys-2fa.md) |
| 5 | Connected apps and third-party access | [references/third-party-access.md](references/third-party-access.md) |
| 6 | Signed-in devices and mail rules | [references/sessions.md](references/sessions.md) |
| 7 | SIM-swap protection | [references/sim-swap.md](references/sim-swap.md) |
| 8 | Breach exposure | [references/breach-exposure.md](references/breach-exposure.md) |
| 9 | High-risk modes | [references/high-risk-modes.md](references/high-risk-modes.md) |
| 10 | Device basics | [references/devices.md](references/devices.md) |
| 11 | Browser extensions | [references/browser-extensions.md](references/browser-extensions.md) |

Account tiers, used by every track to set the order of work and the severity:

| Tier | Accounts |
| --- | --- |
| **Tier 1** | Primary email, the account that holds the password manager, any other email that receives password resets |
| **Tier 2** | Bank, payment and investment accounts, the mobile carrier, the domain registrar if they own a domain, cloud storage, the main social accounts |
| **Tier 3** | Everything else |

Severity scale: **CRITICAL** (someone else may have access now, or can get it with public information) · **HIGH** (one common event, such as a breach or a phishing message, leads to takeover) · **MEDIUM** (a weaker setting than the provider offers) · **LOW** (good practice missing) · **PASS** · **N/A** (the provider does not offer it, or the user does not have that kind of account) · **NOT CHECKED** (the user did not look, or the page could not be found, with the steps to check later).

Severities in the reference files assume a Tier 1 or Tier 2 account. Lower a finding one level for a Tier 3 account, unless it shares a password with a higher tier.

For each track:

1. Say in two or three sentences what the track does, why it matters, and how long it takes.
2. Work through one account at a time, Tier 1 first. Open the page. Read it if the user agreed, or say what to look for and ask what they see. Record what the page or the user shows. Do not assume a setting from the provider's defaults.
3. Record every finding as `{track, id, severity, account, what the user reported, fix}`, where `id` is the reference section number plus a short slug (`4.2-sms-only`). Name accounts by service, not by address or username.
4. Offer the fix right away for each finding, as steps the user performs. Mark it fixed only when the user confirms.
5. At the end of the track, list what was fixed and what is open, then ask: continue with an open item, move to the next recommended track, pick another track, or stop.

### Opening pages

Load [references/browser.md](references/browser.md) before the first step that needs a web page. Prefer the user's own Chrome, Brave or Edge through the Claude extension, offer to install the extension if it is missing, and fall back to the built-in browser. With a browser that Claude can read, look at the page and ask only what the page cannot tell.

## Phase 3: Scorecard

When the user stops, or all chosen tracks are done, produce:

- Header: date, tracks run, tracks skipped, accounts covered by service name.
- Summary table: track × counts of fixed, open by severity, and `NOT CHECKED`.
- **Do next** - up to five open findings ordered by severity, then account tier, then effort.
- Per-track findings with the fix for each open one.
- **Not checked** - what was not verified and how to check it.
- A reminder to repeat Tracks 5 and 6 every six months, and after any breach notice.

The scorecard holds no secrets, but it is a map of weak points. Show it in the conversation by default. Save it to a file only if the user asks, and not to a shared or public folder.

## Important Notes

- A finding that suggests someone else has access is reported at once, before finishing the track.
- If the user is locked out, use the provider's official recovery flow only. Never suggest a workaround, and never suggest a person or service that offers to recover accounts.
- No one from a provider, bank or carrier calls to ask for a code or a password. If the user mentions such a call or message, say that it is a scam and that they should not share the code.
- Do not recommend changing passwords on a schedule. A password is changed when it is reused, weak, or exposed.
- Never invent a setting name, a URL, or a feature. If a provider does not offer something, record **N/A**.

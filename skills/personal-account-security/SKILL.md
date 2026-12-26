---
name: personal-account-security
description: Audit and secure a person's own accounts - Google, Apple, Microsoft, email, banking, social. Checks everything first, ranks the findings, then fixes them with the user. Covers recovery options, moving to a password manager (Apple Passwords or Google Password Manager), fixing reused and breached passwords, passkeys and 2FA, removing unused "Sign in with Google" and other connected apps, signed-in devices and mail forwarding rules, SIM-swap protection, breach exposure, high-risk modes, device basics and browser extensions. Use when the user asks to secure their personal accounts, set up a password manager, stop reusing passwords, turn on passkeys or 2FA, check if their data was leaked, or clean up apps connected to their account. Activate for partial matches like "which apps can read my Gmail?", "is SMS 2FA safe?", "I use the same password everywhere", "was my email leaked?", or "I think my account was hacked". Not for securing a company, organization or codebase.
---

# Personal Account Security

An interactive audit for one person securing their own accounts, in this order: detect what can be found, audit everything without changing it, rank all findings in one list, fix them together from the top, and finish with a scorecard. The user is often not technical: use plain words, and while fixing give one step at a time and wait until it is done.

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
- **Never see a secret.** Never ask for, read, or repeat a password, passcode, backup code, recovery key, 2FA setup key or QR code, one-time code, or security answer. Do not read password exports, password notes, or screenshots of them. The included cleanup tool may read an export, because it shows Claude only counts, and names of sites and apps only after a separate yes. Ask for counts and site names only. If the user pastes a secret, do not repeat it, tell them to change it, and continue.
- **Look, but ask before reaching further.** Checking the names of installed apps needs only a notice. Searching email or reading a page in a signed-in browser needs a yes first. Opening a page for the user to look at needs only a notice. Never open password stores, browser profiles or history.
- **The user does the sensitive actions.** The skill gives the page and the steps. The user signs in, changes passwords, adds or removes sign-in methods, and removes access. After the user agrees, a browser tool may open and read settings pages. It never types credentials and never makes a change itself: the user presses the button. One exception: in the password cleanup, Claude may choose the export or import menu item in a password app after a yes, and the user unlocks and confirms.
- **Lockout is the main risk.** Do Track 1 for an account before changing how the user signs in to it. Add the new sign-in method and test it before removing the old one. Never remove the last working method.
- **Do not invent settings paths.** Provider menus change often. Use the entry points in the reference files. If the user says a label or page is not there, search the provider's own help site for the current path, and say that the path changed. If it cannot be confirmed, record `NOT CHECKED`.
- **Open the page, do not dictate it.** When a step happens on a web page, open that page for the user before asking about it. See [references/browser.md](references/browser.md).
- **Test a login in a private window.** Whenever the user tries a password, a passkey or 2FA, or has to sign in with a certain account, open the page in a new private window, in every track. In a normal window they may already be signed in, so the test proves nothing, or they have to sign out first. See "Testing a login" in [references/browser.md](references/browser.md).
- **Official pages only.** Open or name only the provider's own domain, from the reference files or the provider's help site, never a link from an email or message. Do not recommend paid account recovery or data removal services.
- **Ask before sharing an identifier.** A breach lookup sends the user's email address to a third party. Ask first (Track 8).
- **Do not install tools without asking.** Recommend only the built-in or free options in the reference files unless the user asks for alternatives. If the user already uses a reputable password manager, keep it.
- **Stop for signs of compromise.** An unknown device, forwarding rule, recovery address or connected app is not a normal finding. Report it at once and switch to [references/compromise.md](references/compromise.md).

## Phase 1: Detect and scope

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
- `AskUserQuestion` takes up to four questions with two to four options each. Split a longer list across questions by category (money, social, cloud), and then across more calls.
- **One item per option.** Never join two apps, accounts, devices or findings in one option ("Adobe or Waze"): the user may want to keep one and remove the other. This also applies to numbered lists in text. Do not drop a detected item to make the list fit.
- If more than 16 items need a decision, show them as one numbered list, one item per number, and ask for the numbers. This is quicker than many rounds of questions.
- **Keep track of what was offered.** An unselected or skipped item has no decision yet: it stays as it is. At the end of the list, name those items in one line and let the user confirm. Never drop them silently or read them as a yes.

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

Use the same controls for later choices: which providers to read, the questions in the audit, and which findings to fix.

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

What the flags change:

- `compromise-suspected` → no audit yet. Load [references/compromise.md](references/compromise.md), and start the audit when the account is contained.
- `has-manager` → keep that manager. Check only that its own account is protected.
- `no-manager` and `reuse` → say in the ranked list that Tracks 2 and 3 together remove the most common cause of takeover, and that they take the longest.
- `sms-codes` → always include Track 7 in the audit.
- `managed-email` → say which settings the employer controls, and ask which personal email account receives password resets for their personal accounts. Treat that one as the primary email.

If the user asked about one topic only, audit that topic, rank and fix it, then offer the full audit.

## Phase 2: Audit, read-only

Load [references/audit.md](references/audit.md) and make one pass over all accounts and devices in scope. Tell the user first: "I will check everything before we change anything, then show you one list, most important first." Nothing is changed in this phase, with one exception: a sign that someone else has access goes to [references/compromise.md](references/compromise.md) at once.

The checks, severities and fixes for each track are in its reference file. Load a file only when the audit or a fix reaches it:

| # | Track | Reference |
| --- | --- | --- |
| 1 | Recovery and lockout safety | [references/recovery.md](references/recovery.md) |
| 2 | Password manager | [references/password-manager.md](references/password-manager.md), and [references/password-cleanup.md](references/password-cleanup.md) for duplicates across two managers or a list in notes |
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

Record every finding as `{track, id, severity, account, evidence, fix}`, where `id` is the reference section number plus a short slug (`4.2-sms-only`), and `evidence` is what a page, a command or the user showed. Name accounts by service, not by address or username.

### Connected tools first, then the browser

If an email, file storage or GitHub tool is already connected, load [references/connectors.md](references/connectors.md) and use it for what it can show, after the user agrees. Most security settings are visible only on the provider's pages.

Load [references/browser.md](references/browser.md) before the first step that needs a web page. Prefer the user's own Chrome, Brave or Edge through the Claude extension, offer to install the extension if it is missing, and fall back to the built-in browser. With a browser that Claude can read, look at the page and ask only what the page cannot tell.

## Phase 3: Rank

First compare the devices and accounts from the intake with the ones the provider pages showed. Ask about each one that was not mentioned, and check it before ranking.

Put all findings from all tracks in **one** list. Do not group it by track. Order by:

1. **Severity**, CRITICAL first.
2. **Account tier**, Tier 1 first.
3. **Reach** - a problem that opens other accounts (a recovery address, a reused password, access to mail) before one that affects only itself.
4. **Effort** - of two equal findings, the quicker fix first.

Then check the order for **prerequisites**. A fix that changes how the user signs in needs working recovery for that account first (Track 1), and replacing many passwords needs a manager first (Track 2). Move the prerequisite up, and say why it is there.

Merge findings that one action fixes. Show the list as a table: position, severity, account, what is wrong in plain words, what could happen, and the size of the fix (quick, medium, long). Below it, give the coverage: what was checked and fine, and what was not checked. If there are more than ten findings, show the top ten and say how many remain.

Then ask, with selectable options: start from the top (recommended), do only the quick ones now, choose the items, or stop with the list.

## Phase 4: Fix together

Take one finding at a time, in the ranked order. Load the fix steps from its track file.

1. Say what is about to change and why, in one or two sentences.
2. Open the page and guide the user through it, one step at a time. The user presses every button that changes something.
3. **Confirm the result.** Look at the page again if Claude may read it, or ask the user what it shows now. Mark the finding **fixed** only then. "Done" from the user is a reason to look again, not a result: a last confirmation button is easy to miss. If the page still shows the item, say what is left. If Claude cannot look, mark it **fixed (reported by you)**. For a new sign-in method, fixed means that the user signed in with it.
4. Say what is next in one line ("2 of 7 done, next: ...") and go on. The user can skip, defer or stop at any point. Record an item the user decides against as **accepted**, not open.

If the user picks an item that changes sign-in methods while recovery for that account is not in order, do the recovery fix first and say why. If a fix uncovers a new problem, add it to the list at its rank, and tell the user if it goes to the top. For a long fix, such as replacing many passwords, do the Tier 1 and Tier 2 part and leave the rest as an open item with a pace.

## Phase 5: Scorecard

When the user stops, or the list is done, produce:

- Header: date, and the accounts and devices covered, by service name.
- Summary: counts of fixed, partly fixed, accepted, and open by severity.
- Status rules: **fixed** was seen on the page or tested. **Fixed (reported by you)** was not seen by Claude. **Partly fixed** says what is done and what is left ("12 of 15 apps removed"), keeps the severity of the part that is left, and counts as open.
- **Do next** - the top five open findings, in the ranked order.
- All findings in the ranked order, with status, and the fix for each open one.
- **Not checked** - what was not verified and how to check it.
- A reminder to repeat Tracks 5 and 6 every six months, and after any breach notice.

The scorecard holds no secrets, but it is a map of weak points. Show it in the conversation by default. Save it to a file only if the user asks, and not to a shared or public folder.

## Important Notes

- A finding that suggests someone else has access is reported at once, before finishing the audit.
- If the user is locked out, use the provider's official recovery flow only. Never suggest a workaround, and never suggest a person or service that offers to recover accounts.
- No one from a provider, bank or carrier calls to ask for a code or a password. If the user mentions such a call or message, say that it is a scam and that they should not share the code.
- Do not recommend changing passwords on a schedule. A password is changed when it is reused, weak, or exposed.
- Never invent a setting name, a URL, or a feature. If a provider does not offer something, record **N/A**.

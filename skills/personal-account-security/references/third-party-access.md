# Track 5: Connected Apps and Third-Party Access

Every "Sign in with Google", "Connect your calendar" or "Allow access" leaves a grant that keeps working until it is removed. It survives a password change and is not asked for 2FA again. The goal: only apps the user knows and still uses, each with no more access than it needs.

## 5.1: Kinds of access

| Kind | What it can do | Priority |
| --- | --- | --- |
| **Data access** - the app can read or change mail, files, contacts, calendar, photos, or post as the user | Reads or acts without the user present | Review first |
| **App passwords and legacy access** - a separate password made for an old mail app or device | Full mailbox access with no 2FA | Review first |
| **Sign-in only** - "Sign in with Google / Apple / Facebook / Microsoft" | Sees name, email and profile picture. Lets the user log in to the other service | Review second |
| **The user's account connected to others** - a social account linked to a game, a music service linked to a speaker | Depends on the service | Review last |

## 5.2: Where the lists are

| Provider | Entry point |
| --- | --- |
| Google | `myaccount.google.com/connections` - third-party apps and services, with a filter for apps that have access to Google data versus sign-in only. App passwords: `myaccount.google.com/apppasswords` |
| Apple | Settings → [name] → **Sign in with Apple** on iPhone, iPad or Mac (older versions: Password & Security → Apps Using Apple ID). App-specific passwords: `account.apple.com`, Sign-In and Security |
| Microsoft | `account.microsoft.com/privacy/app-access` - apps and services that can access the account's data. If the page does not open, look under Privacy on `account.microsoft.com` for apps and services. A work or school account uses `myapps.microsoft.com` instead |
| GitHub | Settings → **Applications**: Authorized OAuth Apps, Authorized GitHub Apps, Installed GitHub Apps. Also review personal access tokens (Developer settings) and SSH keys |
| Facebook, Instagram, X, LinkedIn, Discord, Dropbox, Slack, Spotify and others | Each has a list of connected apps under its security, privacy or account settings. The names and paths change often: search the provider's own help site for "connected apps" or "apps and websites" and give the user the current path. Do not state a path from memory |

Ask which of these the user has ever used to sign in elsewhere or connect things to. Cover the primary email provider first, then Apple, then the rest.

If a browser tool is available and the user agrees, the skill may read the list page in the user's signed-in session to save them reading it out. It reads only: the user removes each entry.

**In the same message that sends the user to a list, say: do not remove anything yet.** Removing a "Sign in with ..." entry can lock them out of a service they still use (section 5.4), and with the list open they may start removing entries before that comes up.

## 5.3: Review each entry

During the audit, only sort the entries. The removals come in the fix phase. If Claude can read the page, take the names and access from it, and ask only about entries whose use is unclear. Ask about several entries at a time, but give each entry its own option, with the name as the page shows it and what it can access. Never join two entries in one option: the user may still need one of them. Say that entries left unselected stay connected. For more than 16 entries, use one numbered list and ask for the numbers. An answer that covers two entries at once is not a decision on either: ask again for each one before listing it for removal.

For each entry the questions are:

1. Do you recognize it?
2. Have you used it in the last year?
3. What can it access? (Open the entry's details.)

| Finding | Severity | Action |
| --- | --- | --- |
| Not recognized, with access to mail, files or contacts | **CRITICAL** | Remove now, then run Track 6 for that account. Treat as possible compromise |
| Not recognized, sign-in only | **MEDIUM** | Remove. Often an old sign-up the user forgot |
| Recognized, unused, with data access | **HIGH** | Remove |
| An app password or legacy access entry the user cannot tie to a device in use | **HIGH** | Delete it |
| Any app password in use | **MEDIUM** | Replace the old mail app or device with one that signs in normally, then delete it |
| Recognized, in use, with more access than its job needs (a calendar tool that can read all mail) | **MEDIUM** | Remove and reconnect with fewer permissions if the app offers them, or accept and note it |
| Recognized, unused, sign-in only | **LOW** | Remove after the check in 5.4 |
| Recognized and in use, access fits | **PASS** | |

A mail app that asks for the email password itself, instead of sending the user to the provider's sign-in page, holds that password. Record it as **HIGH** and recommend a mail app that uses the provider's sign-in.

## 5.4: Before removing a sign-in grant

Removing "Sign in with Google" or "Sign in with Apple" for a service does not delete the account at that service, and it can leave the user unable to sign in there.

- If the user still wants that service: sign in to it first and add a password (saved in the manager) or a passkey, then remove the grant. Or keep the grant: one in active use is a **PASS**.
- If the user does not want that service: delete the account at the service first if they want their data gone, then remove the grant. Removing the grant alone leaves the data the service already has.
- Apple: stopping Sign in with Apple for one app applies to every app from the same developer, and the hidden relay email address stops forwarding.

## 5.5: Remove

The user removes each entry on the provider's page (the button is named "Remove access", "Delete connection", "Stop using", "Revoke" or similar). Removal takes effect at once and can be undone by connecting the app again.

After the cleanup, record how many entries remain per provider, and the date. A list that was never reviewed and holds more than about twenty entries is itself worth noting as **MEDIUM**: the user cannot tell what is normal.

## 5.6: New grants

Mention once:

- Read the consent screen. "See, edit, create and delete all your email" for an app that is not a mail app is a reason to cancel.
- Prefer "Sign in with Apple" or a passkey over creating one more password, and prefer either over giving a service broad data access.
- A consent screen that appears after clicking a link in a message, for an app the user did not go looking for, is a phishing technique. Cancel it.

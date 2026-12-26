# Track 4: Passkeys and 2FA

A second factor stops an attacker who has the password. A passkey replaces the password and cannot be given to a fake site.

## 4.1: The ladder

From strongest to weakest:

1. **Passkey or hardware security key.** Tied to the real site, so phishing does not work.
2. **Authenticator app code, or a prompt on a signed-in device.** Stops password reuse attacks. A convincing fake page can still collect a code or get a prompt approved.
3. **Code by text message or call.** Also exposed to SIM swap (Track 7).
4. **Password only.**

The aim is step 1 for Tier 1 accounts where the provider offers it, at least step 2 for Tier 1 and Tier 2, and never step 4 for either.

## 4.2: Inventory

For each Tier 1 and Tier 2 account, ask the user to open the sign-in or security settings and say which methods are listed.

| Provider | Entry point |
| --- | --- |
| Google | `myaccount.google.com/security`, the section on how you sign in: passkeys and security keys, 2-Step Verification, authenticator, phone |
| Apple | Two-factor authentication is on for almost every Apple Account and cannot be turned off on most. Settings → [name] → Sign-In & Security shows trusted numbers and security keys |
| Microsoft | `account.microsoft.com/security`, the sign-in methods list |
| Other | Security settings, usually named two-factor, 2-step, or passkeys. A bank that offers only text message codes is common |

| Finding | Severity |
| --- | --- |
| Tier 1 account with password only | **CRITICAL** when its password is reused or compromised (Track 3), otherwise **HIGH** |
| Tier 2 account with password only, where the provider offers 2FA | **HIGH** |
| Tier 1 account with text message as the only second factor, where the provider offers a passkey or authenticator | **MEDIUM**, **HIGH** when the carrier account has no lock (Track 7) |
| Passkey available for a Tier 1 account and not set up | **MEDIUM** |
| The provider offers nothing better than text message | **N/A** for this track. Do Track 7 |
| 2FA on, but no backup codes and one device | **HIGH** (Track 1, sections 1.2 and 1.3) |
| Authenticator app whose codes exist on one phone with no backup or sync | **HIGH** - losing the phone loses every code |

## 4.3: Add a method

Before starting on an account, Track 1 must be done for it.

**Passkey:**

1. On the account's security page, choose to create a passkey.
2. Save it in the password manager from Track 2 (Apple Passwords or Google Password Manager), so it syncs to the user's other devices. A passkey saved only to one computer's local store stays on that computer.
3. Test it: sign in with the passkey in a new private window ([browser.md](browser.md), "Testing a login"), before changing anything else. Stay signed in in the normal window until that works.

On a computer where the manager cannot fill passkeys (for example a Windows computer for an Apple Passwords user), the browser offers to use a passkey from a phone: it shows a QR code, and the user scans it with the phone that holds the passkey. Test this once on that computer.

**Authenticator app**, when there is no passkey option:

1. Use an authenticator that syncs or backs up: verification codes in Apple Passwords, Google Authenticator signed in to a Google Account, or the user's password manager.
2. The site shows a QR code. The user scans it. They do not send it, photograph it or paste it here: it is a secret.
3. Enter the first code to confirm, then save the backup codes (Track 1, section 1.2).

Keeping the passwords and the codes in the same manager is acceptable for most people: it is far better than no 2FA, and the manager's own account is protected by a passkey or device. Say that a user with higher risk may want the codes in a separate app.

**Hardware security key**, for a user who wants the strongest option or is doing Track 9: buy two from the maker or a known retailer, register both, keep one at home.

## 4.4: Remove a weaker method

Only after the new method was tested, and only when two working methods remain (for example a synced passkey plus backup codes).

- Removing text message codes from a Tier 1 account closes the SIM-swap path. Recommend it when the condition above holds.
- Some providers keep the phone as a recovery method even when it is removed from 2FA. Check the recovery section again afterward.
- Do not remove the password from an account ("passwordless") unless the user asks and has two passkey-capable devices.

## 4.5: Habits to mention once

- Approve a sign-in prompt only when the user started the sign-in themselves, a moment ago. An unexpected prompt means someone has the password: deny it and change the password (Track 3).
- A code is typed only into the site or app the user opened themselves. No real support agent asks for one by phone, text or chat.
- A passkey prompt on an unfamiliar site that looks like a known one will fail. That failure is the protection working, not a bug to work around by typing the password.

# Track 1: Recovery and Lockout Safety

Recovery settings decide two things: if the user can get back in after losing a phone, and if an attacker can get in without the password. Check them for each Tier 1 account, then for the Tier 2 accounts in scope, and fix them before any other fix changes how the user signs in.

## 1.1: Recovery email and phone

Ask the user to open the account's security page and read out which recovery methods are listed. They say the kind and if they still control it, not the full address or number.

| Provider | Entry point |
| --- | --- |
| Google | `myaccount.google.com/security`, the section on how you sign in, recovery phone and recovery email |
| Apple | Settings → [name] → Sign-In & Security on iPhone or Mac, or `account.apple.com`. Look at trusted phone numbers |
| Microsoft | `account.microsoft.com/security`, the sign-in methods list |
| Other | The account's security or sign-in settings |

| Finding | Severity |
| --- | --- |
| A recovery email or phone the user does not recognize | **CRITICAL** - switch to [compromise.md](compromise.md) |
| A recovery email or phone the user no longer controls (old number, closed mailbox, former employer or school address, a former partner's phone) | **HIGH** - whoever holds it can reset the account |
| No recovery method at all | **HIGH** - one lost phone locks the user out |
| Only one recovery method | **MEDIUM** |
| The recovery email is itself protected by a weak or reused password, or has no 2FA | **HIGH** - add that account to Tier 1 and secure it too |

A phone number is a weak recovery method (Track 7), but a recovery phone the user controls is better than none. Do not remove it as part of a recovery fix.

## 1.2: Backup codes

Most providers issue one-time backup codes once 2FA is on. They are the way back in when the phone is gone.

- Ask if the user has backup codes for each Tier 1 account, and where they are kept. Do not ask to see them.
- Good places: printed and kept with other important papers, or in the password manager when the manager is on a different account than the one the codes are for.
- Bad places: a screenshot in the camera roll, an email to themselves, a notes app that syncs to the same account the codes unlock.

| Finding | Severity |
| --- | --- |
| 2FA is on and there are no backup codes or second method | **HIGH** |
| Backup codes are stored only inside the account they unlock | **MEDIUM** |
| Backup codes are in email or a shared document | **HIGH** - generate a new set, which cancels the old one |

Google: the backup codes entry is under 2-Step Verification on the security page. Apple Accounts rely on trusted devices and trusted phone numbers instead of backup codes: the recovery options are in section 1.4.

## 1.3: A second sign-in device

A passkey on a single phone is lost with that phone unless it is in a password manager that syncs.

- Ask how many devices can approve a sign-in or hold a passkey for the account.
- One device and no backup codes: **HIGH**.
- Fix: a passkey stored in the password manager (it syncs to the user's other devices), a second passkey on another device, or a hardware security key kept at home.

## 1.4: Recovery contacts and recovery keys

Offer these, do not push them:

- **Apple recovery contact** - a trusted person who can help the user get back in. They get no access to the account. Set under Sign-In & Security. Recommended for every Apple user: **LOW** if absent.
- **Apple recovery key** - a 28-character key that replaces Apple's standard recovery. Losing both the key and the devices means losing the account for good. Recommend it only together with Track 9, and only if the user has a safe place for it.
- **Google recovery contacts** - trusted people who can confirm a code to help the user back in. They get no access to the account. Added from the same section of the security page as the other sign-in methods. Not available for Google Workspace accounts or accounts in the Advanced Protection Program. Recommended for a personal account: **LOW** if absent.

For either provider, the contact should be someone the user knows well and can reach quickly, and who would not read out a code to a stranger who calls them.

## 1.5: Security questions

Where a site still uses security questions, real answers can be found or guessed. Fix: make up a random answer and save it in the password manager entry for that site. A real answer to a question on a Tier 1 or Tier 2 account: **MEDIUM**.

## Before this is fixed

For each Tier 1 account, the user should be able to say yes to: "If I lost my phone today, I know how I would get back into this account." If not, recovery is not fixed for that account.

# Track 2: Password Manager

A password manager makes a different random password for every site practical, and it only fills a password on the site it was saved for, which stops most phishing pages. The goal of this track: every password in one manager, and that manager well protected.

## 2.1: Choose the manager

One manager, not two. Recommend by devices:

| Devices | Recommend | Notes |
| --- | --- | --- |
| Apple devices only (`apple-only`) | **Apple Passwords** | Free and built in. A separate Passwords app from iOS 18, iPadOS 18 and macOS 15. On older versions the same store is under Settings → Passwords. Syncs through iCloud Keychain. Holds passwords, passkeys and verification codes |
| Apple devices and a Windows computer (`apple-windows`) | **Apple Passwords** | On Windows, install iCloud for Windows and turn on Passwords. The iCloud Passwords extension fills passwords in Chrome, Edge and Firefox. Do not promise that it fills passkeys on Windows: see Track 4, section 4.3 |
| Any Android device or Chromebook (`android`) | **Google Password Manager** | Free with a Google Account, built into Android and Chrome. Apple Passwords has no Android app, so it does not fit a mixed household of iPhone and Android for the same person |
| Android phone and a Mac or iPad | **Google Password Manager** | Works in Chrome on macOS and iOS. On iPhone and iPad (iOS 17 or later) Chrome can be set as the autofill provider |
| Linux, or a browser other than Chrome and Safari as the main browser | Ask | Google Password Manager works only through Chrome. The browser's own manager, or a dedicated manager the user picks, may fit better |
| Already uses a dedicated manager (`has-manager`) | **Keep it** | Do not migrate for its own sake. Go to 2.4 |

If the user asks about paid or other managers, answer honestly, but do not rank brands. The requirement is: one manager, on every device they use, protected as in 2.4.

Passwords on paper kept at home are safer than reused passwords, and are a reasonable choice for someone who will not use a manager. Say so, then explain what a manager adds: unique passwords without effort, and protection against fake sign-in pages. Passwords in memory only means reuse: **HIGH**. A notes app, document or spreadsheet: **HIGH**. A paper list at home with unique passwords: **LOW**.

## 2.2: Protect the manager's account first

The account that holds the manager now protects everything. Before moving passwords in:

- Run Track 1 for that account (Apple Account or Google Account).
- Confirm 2FA or a passkey is on for it (Track 4). Not on: **HIGH**, fix before continuing.
- **Apple Passwords** is unlocked by the device passcode. A 4-digit passcode, or one someone else knows: **HIGH**. Recommend 6 digits or more, and Stolen Device Protection on iPhone (Track 9).
- **Google Password Manager** passkeys are protected by the device screen lock or a Google Password Manager PIN, which Chrome asks the user to set on a computer or iPhone. The user must remember this PIN: it is needed on each new device.

## 2.3: Move the passwords in

Ask how many passwords there are, roughly, and where. Never ask to see them.

**From a browser or another manager** (export and import):

1. Export from the old place. Try to open the right menu for the user first, then show the picture ("Try first, then show how" in [password-cleanup.md](password-cleanup.md)). The export is a plain text file with every password in it.
2. Import into the new manager. Apple Passwords on a Mac: File → Import Passwords from File. Google Password Manager: `passwords.google.com` → Settings → Import. Both take a CSV file. If the user cannot find the option, search the provider's help site for the current steps.
3. Open two or three entries in the new manager to confirm the import worked.
4. **Delete the export file, then empty the trash.** Check the Downloads folder too. Never save it to a synced or shared folder, and never email it. An export left on disk: **HIGH**.
5. Turn off password saving in the old place, and delete the passwords there once the new manager has been in use for a week or two. Two managers both offering to save causes mistakes.

**When both places already hold passwords**, a plain import adds duplicates and does not replace old entries. Offer the cleanup in [password-cleanup.md](password-cleanup.md) instead.

**From a spreadsheet or a long list in notes:** see "Passwords in personal notes" in [password-cleanup.md](password-cleanup.md).

**From memory, paper, or a short note:** there is nothing to import. Turn on the manager, and let it offer to save each password as the user signs in to each site over the next weeks. Start with Tier 1 and Tier 2 accounts today. When Track 3 replaces a password, the old written copy is obsolete and can be destroyed. A notes file or spreadsheet of passwords is deleted when its last entry has been moved.

**From an old manager whose master password is forgotten:** try the manager's own recovery first, because deleting the account also deletes every login in it. For LastPass, only if recovery fails and the user does not need what is in there: `lastpass.com/delete_account.php` starts the deletion, which LastPass calls permanent and irreversible. The page does not say if it works without the master password, so say that you are not sure, and let the user follow what it shows. Replace the passwords of Tier 1 and Tier 2 accounts that were saved there and are still in use.

## 2.4: Confirm it works everywhere

| Check | Finding |
| --- | --- |
| The manager fills passwords on every device the user signs in from | Missing on a device: **MEDIUM** - the user will fall back to typing and reusing |
| The manager offers to create a strong password on a new sign-up | Turned off: **MEDIUM** |
| The user knows how to open the manager and look up a password by hand | No: walk through it once |
| Old passwords are still saved in a second place (another browser, an old manager, a notes file) | **MEDIUM**, **HIGH** when that place is a plain file or an account without 2FA. Confirm that the entries are in the main manager, then the user deletes the old copy and turns off saving there |
| A shared computer or shared device user account has access to the manager | **HIGH** - use separate user accounts on shared devices |
| A family member needs some passwords | Use the manager's sharing feature, not a message or a note. Apple Passwords has shared groups. For Google Password Manager, search Google's help site for the current sharing options before describing them |

This track does not change any password. Track 3 does.

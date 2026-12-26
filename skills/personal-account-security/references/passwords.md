# Track 3: Reused and Breached Passwords

Needs a password manager with the passwords in it (Track 2). The manager finds the problems. The skill never sees a password.

## 3.1: Run the manager's audit

| Manager | Where |
| --- | --- |
| Apple Passwords | The **Security** section of the Passwords app. It lists passwords that are compromised, reused or easy to guess |
| Google Password Manager | `passwords.google.com` → **Password Checkup**. It sorts results into compromised, reused and weak |
| Another manager | Its security report. Most have one. If not, ask the user which sites share a password |

Ask the user for three numbers (compromised, reused, weak), then for the names of the flagged sites that are in Tier 1 or Tier 2. Site names only.

If the same logins are saved in two managers, or the list is full of duplicates, offer [password-cleanup.md](password-cleanup.md) first. Tier 1 and Tier 2 accounts with a compromised password do not wait for it.

If the passwords are not in a manager yet, ask instead: "Which accounts share a password with at least one other account?" and work from that list.

## 3.2: Rate

| Finding | Severity |
| --- | --- |
| A Tier 1 or Tier 2 account with a compromised password | **CRITICAL** when it has no 2FA, **HIGH** when it has |
| A Tier 1 or Tier 2 account whose password is also used elsewhere | **HIGH** |
| A Tier 1 or Tier 2 account with a weak password | **HIGH** |
| A Tier 3 account with a compromised password | **MEDIUM** |
| Tier 3 accounts that share a password only with each other | **LOW**, but each one that stores a payment card or an address is **MEDIUM** |
| A group of accounts that share a password with a Tier 1 account | Rate the whole group as the Tier 1 finding: the weakest site in the group sets the risk |

Do not apply the one-level reduction for Tier 3 from the main skill a second time here: this table already accounts for tier.

## 3.3: Fix, in this order

1. Primary email.
2. The account that holds the password manager.
3. Bank, payment and investment accounts.
4. The mobile carrier account.
5. Other Tier 2 accounts.
6. Tier 3 accounts that are compromised, then the rest of the reused ones.

For each account:

1. Confirm Track 1 is done for it, so a mistake does not lock the user out.
2. Go to the site directly (typed address, bookmark, or the manager's "change password" link), not through a link in an email.
3. Use the manager's suggested strong password. The user does not need to read it or remember it.
4. Confirm the manager saved the new password over the old one, and that no duplicate old entry remains.
5. If the site offers "sign out of all other devices" during the change, accept it.
6. If the site offers a passkey, note it for Track 4 instead of stopping now.

**Before changing a Google Account password**, tell the user what it does, so nothing breaks by surprise:

- It revokes every app password. A mail app, a printer or a Gmail "Send mail as" address that uses one stops working. Look at `myaccount.google.com/apppasswords` first and note what each one is for.
- It signs the account out almost everywhere. The devices used to confirm a sign-in, and some connected apps and home devices, stay signed in: check those in Tracks 5 and 6.
- Email or file tools connected to Claude, and the browser session, may have to be connected or signed in again. Finish the reads that need them first, unless there is a sign of compromise: then change the password at once.
- The user must know the new password by heart or have it in the manager on a second device before they confirm.

The two passwords the user does need to remember: the device passcode, and the password of the account that holds the manager. For that one, recommend a long passphrase of several unrelated words that is used nowhere else. The user makes it up: do not suggest one.

## 3.4: Pace

A long list is normal and is not an emergency once Tier 1 and Tier 2 are done.

- Do Tier 1 and Tier 2 in this session.
- For the rest, suggest five accounts per sitting, or changing each one the next time the user signs in to it.
- Offer to close accounts the user no longer wants instead of fixing them. Closing is optional and done by the user on the site.

## 3.5: Do not

- Do not ask the user to type a password into the conversation, into a "strength checker", or into any site other than the one it belongs to.
- Do not recommend changing passwords on a schedule.
- Do not suggest a pattern (a base word plus the site name). Patterns are reuse.

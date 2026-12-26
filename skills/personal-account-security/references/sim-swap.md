# Track 7: SIM-Swap Protection

In a SIM swap or port-out, an attacker convinces the mobile carrier to move the user's number to a SIM or carrier they control. From then on they receive the user's calls and text messages, including sign-in codes and password reset codes. The defence has two halves: make the number harder to move, and make the number matter less.

## 7.1: Lock the number at the carrier

Carriers offer free locks, usually off by default. The user turns them on in the carrier's app or account page, or by calling the carrier from the number on their bill.

| Carrier (United States) | What to ask for |
| --- | --- |
| Verizon | **SIM Protection** (blocks SIM and device changes) and **Number Lock** (blocks transfers to another carrier). Two separate settings |
| T-Mobile | **SIM Protection** and **Port Out Protection**. Two separate settings |
| AT&T | **Wireless Account Lock** |
| Any other carrier, any other country | Ask for "SIM swap protection" and "port-out protection" or "number transfer lock", and an account PIN or passphrase that staff must ask for. Names differ: search the carrier's own help site and give the user the current name. Do not state a feature name from memory |

| Finding | Severity |
| --- | --- |
| No lock, and a Tier 1 or Tier 2 account uses text message codes or has the phone as a recovery method | **HIGH** |
| No lock, and no important account depends on the number | **MEDIUM** |
| No account PIN or passphrase with the carrier | **MEDIUM** |
| The carrier offers no lock | **N/A** here. Section 7.3 matters more |

A lock has to be turned off again by the user before they change phone, SIM or carrier. Say so, so it is not a surprise later.

**When the help site says nothing**, which is common for smaller carriers and outside the United States, do not guess. Record `NOT CHECKED`, and give the user these questions for a call or shop visit, using the number on their bill:

1. Can you block SIM replacement and number transfer on my line until I ask for it in person or with a PIN?
2. Can you add a PIN or password that staff must ask for before any change?
3. How will you tell me if someone asks for a new SIM or a transfer?

If the answer is no, record **N/A**, and move the important accounts off that number (section 7.3).

## 7.2: Secure the carrier account

The carrier's online account can turn the lock off, so it is a Tier 2 account:

- A unique password from the manager (Track 3). Reused or weak: **HIGH**.
- The strongest 2FA the carrier offers (Track 4).
- Remove authorized users who should no longer be on the account.

## 7.3: Depend on the number less

For each Tier 1 and Tier 2 account that uses text message codes:

- Where the provider offers a passkey or authenticator app, move to it (Track 4), then remove the text message option when two other methods work.
- Where text message is the only option (many banks), keep it and rely on the lock in 7.1. Turn on the bank's sign-in and transaction alerts.
- Check if the phone number alone can reset the account's password. If so, and the provider allows it, remove the phone as a recovery method once another one exists (Track 1).

## 7.4: Recognize a swap

Tell the user once: if the phone suddenly shows no service where it normally works, or a message arrives saying the SIM or number was changed, call the carrier at once from another phone, then check the primary email and bank accounts. If that has already happened, switch to [compromise.md](compromise.md).

# When Something Is Already Wrong

Use this instead of the audit when the user reports a sign of compromise, or when the audit finds one: an unknown device, forwarding rule, recovery address, passkey or connected app, a password that stopped working, messages the user did not send, or a phone that lost service without reason.

Stay calm and concrete. Give one step at a time. The order matters: each step closes a way back in before the next.

## Step 0: Money and safety first

- Money moved or a card used: the user calls the bank now, on the number printed on the card or statement. Then continue here.
- Phone lost service unexpectedly: the user calls the carrier from another phone and asks if the SIM or number was changed (Track 7).
- The user believes a person close to them has access: removing that access may be noticed. Ask if it is safe to continue, and say that a domestic violence helpline can help plan the steps. Do not push.

## Step 1: Use a device you trust

Work from a device the user owns, that is up to date, and that shows no sign of trouble. If the only computer shows pop-ups, unknown extensions or remote-control software someone asked them to install, use a phone on mobile data instead, and do not sign in on that computer until it is cleaned or reset.

## Step 2: Can the user still sign in?

**Yes** - continue to step 3.

**No** - use the provider's official recovery only:

| Provider | Recovery |
| --- | --- |
| Google | `g.co/recover` |
| Apple | `iforgot.apple.com` |
| Microsoft | `account.live.com/acsr` |
| Other | The "forgot password" or "account hacked" link on the provider's own sign-in page |

Recovery works best from a device and network the user has used with the account before. It can take days. There is no faster way: anyone who offers to recover an account for a fee or through "a contact at the company" is running a second scam. Meanwhile, secure the other accounts that reset through this one, starting with the bank, by changing their recovery email to one the user controls.

## Step 3: Contain the primary email

In this order, on the account itself:

1. **Change the password** to a new one from the password manager, or a new long passphrase if there is no manager yet. Not a variation of an old one.
2. **Sign out all other sessions and devices** (Track 6, section 6.1).
3. **Recovery email and phone:** remove any the user does not know or control (Track 1, section 1.1).
4. **Mail forwarding, rules, delegates, reply-to:** remove any the user did not create (Track 6, section 6.2). Note what the rule matched.
5. **Passkeys, security keys, app passwords:** remove unknown ones.
6. **Connected apps:** remove unknown ones and any with mail access that the user does not use (Track 5). Do this before trusting that the rules stay deleted.
7. **Turn on 2FA or a passkey**, and save new backup codes (Tracks 4 and 1). Old backup codes are replaced.
8. Check the sent mail, the trash, and recent security alerts to see what the intruder did: password resets requested, messages sent to contacts.

## Step 4: Follow the trail

- Every account that had a password reset email in the last weeks: change its password and check its sessions.
- Every account that shared the compromised password: change it (Track 3). These are **CRITICAL** until done.
- The account that holds the password manager, if it is a different one: run step 3 on it.
- Bank and payment accounts: review recent activity, turn on alerts.
- If messages were sent from the account, tell the contacts not to act on them. A short message from the user is enough.

## Step 5: Find the cause

Ask what happened shortly before: a sign-in page opened from a message, a call from "support", a code read out to someone, a file or app installed on request, a password reused from a breached site, a phone or laptop lost. The cause decides what else to do:

| Cause | Also do |
| --- | --- |
| Signed in on a fake page | Track 4: move to a passkey |
| Gave a code or remote access to a caller | Remove the remote-control software, check the device (Track 10 and 11), tell the bank |
| Reused or breached password | Tracks 2 and 3 |
| SIM swap | Track 7, and move Tier 1 accounts off text message codes |
| Malicious extension or app | Track 11, then change the passwords typed on that device |
| Unknown | Tracks 5, 6, 10 and 11 in that order |

## Step 6: Report, when it applies

- Identity documents exposed, or money lost: the user's national fraud or identity theft reporting service, and the police where the bank asks for a report.
- Work accounts or work data involved: the employer's IT or security team, today.

Then start or resume the audit. Record what was found here as findings of the matching tracks, marked fixed or open, and rank them with the rest.

## Limits

This skill cannot tell if a device has malware, and it does not do forensics. If the signs point to a targeted attack (Track 9, section 9.4), or the account keeps being retaken after these steps, say so and recommend professional help: the provider's support, the bank's fraud team, or a digital security helpline for people at risk.

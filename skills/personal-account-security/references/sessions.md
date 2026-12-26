# Track 6: Signed-In Devices and Mail Rules

An attacker who got in once tries to stay in: a session that stays signed in, a rule that forwards mail, a second address that can reset the password. None of these are removed by changing the password. This track looks for them. On a healthy account it takes ten minutes and finds nothing.

Any unknown entry in sections 6.1 to 6.3 is **CRITICAL**. Report it at once and switch to [compromise.md](compromise.md).

## 6.1: Signed-in devices and sessions

| Provider | Entry point |
| --- | --- |
| Google | `myaccount.google.com/device-activity` |
| Apple | Settings → [name], the device list at the bottom, or `account.apple.com` → Devices |
| Microsoft | `account.microsoft.com/devices`, and recent sign-in activity under `account.microsoft.com/security` |
| GitHub | Settings → Sessions |
| Other | Security settings, usually "where you're logged in", "active sessions" or "devices" |

For each entry ask: is this a device you own and still use?

| Finding | Severity | Action |
| --- | --- | --- |
| A device or location the user cannot explain | **CRITICAL** | Sign it out, then [compromise.md](compromise.md) |
| A device the user sold, gave away, lost, or returned to an employer | **HIGH** | Sign it out and remove it from the account |
| An old device the user still has but does not use | **LOW** | Sign it out |
| A session on a shared or public computer | **HIGH** | Sign it out |

Locations shown by providers are approximate, and a VPN or mobile network can show another city. An unfamiliar city with a familiar device and time is usually not an intruder. An unfamiliar device is.

**Apple:** if the web page refuses to remove a device, remove it in Settings → [name] on another iPhone, iPad or Mac that is signed in to the same account. A device that is still signed in can come back to the list when it next connects: sign out on the device itself, or erase it through Find My if it is out of reach.

Compare this list with the devices named at the start. A tablet, watch, TV or work computer that was not mentioned is a question first ("Is this yours?"), and once confirmed it is added to the scope of Track 10.

## 6.2: Mail forwarding, rules and delegates

For each email account in Tier 1.

**Gmail** (Settings gear → See all settings):

- **Forwarding and POP/IMAP** - forwarding should be off, or go to an address the user set up. An address can be listed there while forwarding is off: look at which choice is selected, with a screenshot if Claude reads the page. POP and IMAP on with no mail app that needs them: turn off.
- **Filters and Blocked Addresses** - a filter can forward mail by itself, also when forwarding is off on the other tab. Look for "Forward to" in each one. Read every filter. Ask of each: did you create it? A filter that forwards, deletes, archives or marks as read mail from a bank, from the provider's security alerts, or containing words like "password" or "invoice", and that the user did not create, is an attacker's rule.
- **Mail delegation** (people with access to the account), "Send mail as" and the reply-to address. Any entry the user did not add. If the user cannot find these, search Google's help site for "mail delegation" for the current location.

**Outlook.com** (Settings gear → Mail):

- **Forwarding** - should be off or go to a known address.
- **Rules** - same reading as Gmail filters.

**iCloud Mail and others:** forwarding and rules are in the mail settings on the web. Search the provider's help site for the current path if the user cannot find them.

| Finding | Severity |
| --- | --- |
| Forwarding, account-wide or in a filter, to an address the user does not know | **CRITICAL** |
| A filter or rule the user did not create that hides, deletes or forwards mail | **CRITICAL** |
| An unknown delegate, "send as" address, or changed reply-to | **CRITICAL** |
| Forwarding to an old address of the user's own that they no longer secure | **HIGH** |
| POP or IMAP on with nothing using it | **LOW** |

Remove the entry before changing the password, and note what it matched: it shows what the attacker was after. A malicious connected app can put a deleted rule back, so run Track 5 for the account in the same sitting.

## 6.3: Other places access hides

Ask about each, briefly:

- **Recovery email and phone** - covered in Track 1, section 1.1. Look again if anything above was found.
- **Passkeys and security keys list** - every entry should be a device or manager the user knows. Unknown entry: **CRITICAL**.
- **App passwords** - an entry the user does not remember may belong to "Send mail as" or an old mail app. Do the check in [third-party-access.md](third-party-access.md), section 5.3, before calling it a compromise.
- **Family or household groups** (Apple Family Sharing, Google family group) - unknown member: **CRITICAL**. A former partner still in the group: **HIGH**.
- **Shared calendars, shared albums, shared location, files shared by link** - still shared with people who should no longer see them: **MEDIUM**, **HIGH** where location is shared with someone the user does not want to have it. A connected file storage tool can list the files open by link: [connectors.md](connectors.md), section C.2. If the user describes a person who may react badly to being removed, do not push the change: say that removing access may be noticed, and that a domestic violence helpline can help plan it safely.
- **Linked accounts** - a second account that can sign in as this one or receives its mail.

## 6.4: Alerts

Confirm that security alerts for each Tier 1 account reach an address or device the user reads, and are not filtered away. Alerts going to a dead address: **MEDIUM**.

Run the provider's own checkup once as a cross-check: Google Security Checkup at `myaccount.google.com/security-checkup`. Record what it flags.

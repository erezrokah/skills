# Track 8: Breach Exposure

Finds out which services have leaked the user's data, so the right passwords get changed and the user knows what scammers may already know about them.

## 8.1: Sources

Use them in this order:

1. **The password manager's audit** (Track 3, section 3.1). It already flags saved passwords that appear in known breaches, without sending anything new anywhere. If Track 3 was done, start from its result.
2. **Breach notices the user received.** Ask if they remember any "we had a security incident" emails. A real notice does not ask the user to click a link and sign in: they go to the site directly.
3. **A breach lookup service**, such as Have I Been Pwned (`haveibeenpwned.com`). It shows which known breaches include an email address.

The lookup sends the email address to a third party. Before suggesting it, say so and ask if the user wants to. The user types the address on the site themselves: do not run the lookup for them, and do not put the address in a URL or a search query. If they decline, record `NOT CHECKED` and continue with sources 1 and 2.

**Alerts for future breaches.** A lookup only covers breaches known today. Offer the free alerts at `haveibeenpwned.com/NotifyMe`, which email the user when their address appears in a new breach. Unlike a single lookup, signing up leaves the address stored with the service, so say so and let the user decide. The user enters the address themselves, then opens the verification link in the email that arrives: a link they requested a moment ago is fine to open. Suggest it for each email address they use to sign in to accounts. Not signed up: **LOW**. Declined: record it as a decision, not an open finding.

When an alert arrives later, the user goes to the breached service directly and changes that password (Track 3). An alert they did not sign up for, or one that asks for a password, is a scam.

Never type a password into a breach lookup site, and never suggest it.

## 8.2: Read the result

For each breach the user reports, ask for the service name, the rough year, and what kinds of data it lists (password, phone, address, date of birth, payment data). Not the data itself.

| Finding | Severity |
| --- | --- |
| A breach that included passwords, and the password for that service was not changed since | **HIGH** |
| The same, and that password is or was also used on a Tier 1 or Tier 2 account | **CRITICAL** - change the Tier 1 and Tier 2 passwords first (Track 3) |
| A breach of a service the user forgot they had | **MEDIUM** - change the password or close the account |
| A breach that exposed phone number, address or date of birth | **LOW** - cannot be undone, see 8.3 |
| A breach that exposed payment card data | **MEDIUM** - check statements, and ask the bank for a new card if the card is still in use |
| A breach that exposed a government ID or tax number | **HIGH** - follow the guidance of the user's national identity theft or consumer protection authority. Do not improvise legal steps |
| No breaches found | **PASS**, with the note that lookups only know published breaches |

## 8.3: What exposure means in practice

Leaked personal details cannot be changed, but they change what to expect:

- Scam calls, texts and emails that quote real details (an old password, an address, the last digits of a number) are built from breach data. Knowing a detail does not make the caller real.
- An email that shows one of the user's old passwords and demands payment is a mass scam. If that password is still in use anywhere, change it. Otherwise ignore it.
- Security questions based on leaked facts are useless: replace the answers (Track 1, section 1.5).

## 8.4: Do not

- Do not recommend paid "dark web monitoring", "data removal" or identity protection products as a required step. If the user asks about one, explain what it does and does not do, and that the free steps in this skill cover the account takeover risk.
- Do not search for the user's data in leaked data sets, paste sites or forums.

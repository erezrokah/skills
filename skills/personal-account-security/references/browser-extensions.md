# Track 11: Browser Extensions

A browser extension with access to "all sites" can read every page the user opens, including mail and banking, and the passwords and codes typed into them. Extensions are also sold and updated: one that was harmless when installed can change owner and behaviour later.

## 11.1: List them

The user opens the extensions page in each browser they use, on each computer, and reads out the names.

| Browser | Where |
| --- | --- |
| Chrome | `chrome://extensions` |
| Edge | `edge://extensions` |
| Firefox | `about:addons` |
| Safari | Safari → Settings → Extensions |
| Brave, Arc, Vivaldi and other Chromium browsers | Their extensions page, usually the same as Chrome's |

Do not read the browser's profile folder from disk to build the list: it sits next to saved passwords and cookies.

## 11.2: Review each one

For each extension ask:

1. Do you know what it does, and did you install it?
2. Have you used it in the last few months?
3. What does its details page say it can access?

| Finding | Severity | Action |
| --- | --- | --- |
| The user did not install it and cannot explain it | **HIGH** | Remove. If the browser also shows changed search engine, new tabs or pop-ups, also change the passwords typed in that browser recently (Track 3) and run Track 6 |
| Installed from outside the browser's official store, or loaded in developer mode, and not something the user is developing | **HIGH** | Remove |
| The browser reports it as disabled for policy violation, or as removed from the store | **HIGH** | Remove |
| Unused, with access to all sites | **MEDIUM** | Remove |
| In use, with access to all sites, where the job needs only one site or a click | **MEDIUM** | Set site access to "on click" or to specific sites, where the browser offers it |
| Coupon, shopping, free VPN, PDF converter or "search helper" extensions | **MEDIUM** | Explain that this category often earns money from browsing data. The user decides |
| Unused, with narrow access | **LOW** | Remove |
| Known, in use, access fits the job | **PASS** | |

The password manager's own extension, and a content blocker from a known maker, are expected and need broad access. Do not flag them for that. If the Claude extension was added for this session, say that it also has broad access, and offer to remove it at the end if the user has no other use for it.

Fewer is better. Each extension the user keeps is one more party trusted with their browsing.

## 11.3: Browser settings worth one look

- The browser's own safety check (in Chrome, search the settings for "Safety Check"). Record what it flags.
- Sync: if the browser syncs to an account, extensions removed here are removed on the other computers too, and extensions installed elsewhere arrive here. The account that the browser syncs to is a Tier 1 account when it holds saved passwords.
- Saved payment cards and addresses in a browser on a shared computer: **MEDIUM** (Track 10, section 10.5).
- Notification permissions granted to sites the user does not know: remove. These produce fake "virus found" alerts.

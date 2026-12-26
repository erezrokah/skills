# Cleaning up passwords across managers

For a user whose passwords are saved in more than one place, or with many duplicates and old entries. Part of Track 2 (one manager) and Track 3 (reused passwords). Offer it, do not push it: for a short list, the manager's own screens are enough.

Do this **before** replacing reused and compromised passwords, because it shortens that list. A Tier 1 or Tier 2 account with a compromised password does not wait for it.

## The user runs it, not Claude

- The user runs every command here in their **own terminal app** (Terminal, Windows Terminal), not through Claude and not in a terminal panel that Claude can read. The output lists their sites and usernames.
- Never open, list or search the work folder or an export file. Never run a password manager's command line tool while it is unlocked: many list and get commands can print the whole vault.
- Ask only for the counts that `scan` shows, or the text of an error. If the user pastes entries, do not repeat them.

## Which tool

| Passwords end up in | Use |
| --- | --- |
| Apple Passwords or Google Password Manager | The included tool below. Neither has an official command line tool that could do this |
| A dedicated manager the user keeps | Its own import and duplicate or health report first. Its official command line tool is optional, for a user who already works in a terminal |

Do not recommend an unofficial tool that reads Apple Passwords or a browser's password store.

Official command line tools, checked in the vendors' documentation in December 2026. Check again before giving a command:

| Manager | Tool | Can edit | Delete |
| --- | --- | --- | --- |
| 1Password | `op` | Yes | Yes. Kept 30 days in Recently Deleted, or use `--archive` |
| Bitwarden | `bw` | Yes | Yes. Goes to the trash for 30 days, unless `--permanent` is used |
| Proton Pass | `pass-cli` | Yes | **Permanent.** Delete in the app instead |
| KeePassXC | `keepassxc-cli` | Yes | To the recycle bin if the database has one, otherwise permanent. Copy the database file first |
| LastPass | `lpass` | Yes | Yes. The documentation does not say if it can be undone |
| Dashlane | `dcli` | No, read only | No |

## The included tool

[`scripts/password-tidy.mjs`](../scripts/password-tidy.mjs) is one Node file with no packages to install. It compares exports on the user's computer, and never prints a password or signs in anywhere. It writes an import file and a checklist: it cannot change a password manager by itself.

**Node:** ask the user to run `node --version`. It needs version 22 or later. If it is missing, ask before suggesting to install it, and use only the official download at `https://nodejs.org` or a package manager the user already has. If they do not want it, do the cleanup by hand in the manager's own list.

Tell the user first:

- The exports are **unencrypted files with every password**. Do it in one sitting on their own computer, and delete them the same day.
- Do not run it on a work or shared computer.

Give the commands with the full path to the script, one at a time:

| Step | Command | What it does |
| --- | --- | --- |
| 1 | `node <path> start --to apple` (or `--to google`) | Makes the work folder in the home folder, and shows how to export. The files are named after their source: `apple.csv`, `google.csv`, `firefox.csv` |
| 2 | `node <path> scan` | Counts duplicates, conflicts and missing entries. With `--check-domains` it also finds sites whose domain is gone: this shows the site names to their DNS provider, so let them choose |
| 3 | `node <path> review` | One login at a time: open the site, try the passwords, keep one, or drop the login. Stop after one or two failed tries, to avoid a lockout |
| 4 | `node <path> finish` | Writes `import.csv` and `todo.txt`. The user imports the file and works through the list, but deletes nothing yet |
| 5 | `node <path> verify` | After a new export named `after.csv`: confirms that every kept password arrived |
| 6 | `node <path> clean` | Deletes the exports and everything the tool wrote |

After step 2, compare the counts with what the apps show. If they are far apart, stop: the export was not read correctly.

- On Windows and Linux the tool does not copy passwords, because the clipboard can be kept in a history or synced. The user copies them from the manager.
- Google Password Manager does not import verification codes. `todo.txt` lists the logins that need the code set up again.
- "Domain is gone" does not mean that every other account is in use. The tool cannot find old accounts on sites that still exist.

## Before anything is deleted

1. `verify` passed. Until then, delete nothing in either place.
2. **Look for passkeys** in the place that will be cleared. Google's "Delete all Google Password Manager data" also deletes the passkeys saved there. For each passkey, create a new one in the main manager and test it first.
3. The user deletes the old copies, and turns off saving there (section 2.3 of [password-manager.md](password-manager.md)).
4. The user runs `clean`, then checks Downloads and the trash.

| Finding | Severity |
| --- | --- |
| Export files or the work folder still on disk after the cleanup | **HIGH** |
| The same logins kept in two managers, with different passwords | **MEDIUM** |
| Entries for sites that no longer exist | **LOW** |

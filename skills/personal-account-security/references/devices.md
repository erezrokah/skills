# Track 10: Device Basics

The devices hold the signed-in sessions, the passkeys and the password manager. An unlocked or unpatched device undoes the other tracks.

Go through each device from the intake. Ask the user what the settings show. On the computer this session runs on, the skill may read a setting with a read-only command after asking (section 10.6). It changes nothing.

## 10.1: Screen lock

| Finding | Severity |
| --- | --- |
| No passcode, PIN or password on a phone, tablet or laptop | **CRITICAL** on a device that holds the password manager, otherwise **HIGH** |
| A 4-digit code, a pattern, or a code that is a birthday or a repeated digit | **MEDIUM** - use 6 digits or more |
| Someone else knows the code and should not | **HIGH** - change it |
| Auto-lock longer than a few minutes, or off | **MEDIUM** |
| Fingerprint or face unlock off | **LOW** - it makes a longer passcode practical, and lets the user avoid typing it in public |
| Message previews and reply shown on the lock screen | **LOW** - sign-in codes are readable without unlocking. Set previews to show when unlocked |

## 10.2: Updates

- Automatic operating system updates on, and the device on a version that still gets security updates. Off or far behind: **HIGH**.
- A phone, tablet or computer too old to get security updates: **HIGH** when it is used for email or banking. Fix is replacing it or moving sensitive use to a supported device. Say so plainly, and do not push a purchase.
- Browser set to update itself (restart it when it asks). Apps set to update automatically.

## 10.3: Encryption

| Device | Check |
| --- | --- |
| iPhone, iPad, recent Android | Encrypted when a passcode is set. Nothing else to do |
| Mac | **FileVault** on, in System Settings under Privacy & Security |
| Windows | **Device encryption** or **BitLocker** on, in Settings under Privacy & security. Not every Windows edition has both |
| Linux | Disk encryption is chosen at install time. Ask |

Encryption off on a laptop that leaves the house: **HIGH**. On a desktop that stays home: **MEDIUM**.

The recovery key for FileVault or BitLocker is a secret. Ask where it is kept, never what it is. Not saved anywhere the user can find: **MEDIUM**, since a forgotten password then loses the data.

## 10.4: Find, lock and erase

- **Find My** (Apple) or **Find Hub** (Google, formerly Find My Device) on for every phone, tablet and laptop. Off: **MEDIUM**.
- The user knows they can mark a lost device as lost and erase it from another device or the web. Walk through where, without doing it.
- A backup exists (iCloud, Google, or local), so that erasing a lost device is an easy decision. No backup: **MEDIUM**.

## 10.5: Shared, old and borrowed devices

| Finding | Severity |
| --- | --- |
| A computer shared with others under one user account, signed in to the user's email or manager | **HIGH** - create separate user accounts |
| An old device in a drawer, still signed in | **LOW** - sign out on the device, erase it, and then remove it from the account if it is still listed (Track 6, section 6.1) |
| A device sold or given away without being erased | **HIGH** - sign it out remotely and change the passwords it held (Track 6) |
| Signing in to Tier 1 accounts on public or borrowed computers | **MEDIUM** - avoid it, or use a private window and sign out afterward |
| A phone that was jailbroken or rooted, or apps installed from outside the official store | **MEDIUM** - explain that it removes protections the other tracks rely on |

## 10.6: Read-only checks on this computer

Only on the user's own computer, only after asking, and only these:

| System | Command | Reads |
| --- | --- | --- |
| macOS | `fdesetup status` | If FileVault is on |
| macOS | `sw_vers` | The macOS version |
| Linux | `lsblk -o NAME,TYPE,FSTYPE,MOUNTPOINT` | If a `crypt` volume is in use |

Do not run commands that need administrator rights, and do not read browser profiles, keychains or password stores. For everything else, ask the user what the settings screen shows. A command that fails or is not available: `NOT CHECKED`.

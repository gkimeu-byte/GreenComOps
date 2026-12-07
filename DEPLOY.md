# Green Com Marketing & Bids Control Centre — going live

Version 1.0.0 · PHP 8.1+ / MySQL · Microsoft 365 sign-in · Android app (Trusted Web Activity)

## What is in this folder

| Path | What it is |
|---|---|
| `public_html/` | Everything that is uploaded to the web server |
| `public_html/_gc/` | Private server code, configuration, SOP texts and starting data (blocked from browsers) |
| `public_html/install/` | One-time installer (delete it after installing) |
| `android/` | Android app project. `android/keystore/` is the signing key: **back it up** |
| `tools/` | Local testing, seed builder, icon maker and `build-apk.ps1` (never uploaded) |

## 1. Choose the address and hosting

1. Pick the address, for example `https://ops.greencom.co.ke`.
2. In the hosting control panel (DirectAdmin or cPanel), create the subdomain and point its DNS record at the server.
3. Turn on HTTPS for it (Let's Encrypt in the control panel). The app and Microsoft sign-in require HTTPS.
4. Check that PHP is 8.1 or newer with `pdo_mysql`, `curl`, `openssl` and `mbstring` (the installer checks too).
5. Create an empty MySQL/MariaDB database and a user with full rights on it. Note the name, user and password.

## 2. Register the app in Microsoft 365 (Entra ID)

Done once by the Microsoft 365 administrator:

1. Open https://entra.microsoft.com, then **App registrations**, then **New registration**.
2. Name: `Green Com Control Centre`. Supported account types: **Accounts in this organizational directory only**.
3. Redirect URI: platform **Web**, value `https://ops.greencom.co.ke/auth/callback.php` (your address + `/auth/callback.php`).
4. After creating it, copy the **Application (client) ID** and the **Directory (tenant) ID** from the Overview page.
5. **Certificates & secrets**, then **New client secret**. Choose 24 months, copy the secret **Value** at once, and put a reminder in the calendar to renew it before it expires.
6. **API permissions**: keep Microsoft Graph **User.Read** (delegated). Click **Grant admin consent for Green Com**.

Staff then sign in with their normal Green Com email and password. Only `@greencom.co.ke` accounts that are listed and active in the system get in.

## 3. Upload and install

1. Upload the **contents** of `public_html/` into the subdomain's document root (keep the folder structure, including `.htaccess` files and `_gc/`).
2. Make `_gc/` writable by PHP (755 is usually enough on DirectAdmin).
3. Open `https://ops.greencom.co.ke/install/` and fill in the web address, database, the three Microsoft values and the first system administrator (name, company email, role and an emergency password of at least 12 characters). Leave **Import the starting data** ticked to bring in the 167 tenders, policy settings and sample records.
4. Click **Install**, then **delete the `install` folder** from the server.

## 4. First sign-in and staff accounts

1. Go to `https://ops.greencom.co.ke/login.php`, choose **Sign in with Microsoft** (or **Administrator emergency access** with the password you set).
2. Open **Policy & settings → Staff accounts and roles**. Add every staff member with their company email, role and level, and save:
   - Director (level 2), MD/CEO (level 3), Finance, Bid Manager, Senior Associate, Junior Associate, Marketing Manager (level 1), Marketing Officer, Legal Reviewer, Technical Lead.
   - Tick **System admin** only for the people who manage accounts and settings. System admins do not see commission.
3. Ask each person to sign in once with Microsoft and confirm they see their own pages.
4. When everyone has checked the samples, remove them: **Policy & settings → Go-live → Remove sample records** (system admin).

### Notifications, e-mail and deadline reminders

Everyone sees notifications in the system straight away (the bell at the top right). For e-mail and reliable reminders:

1. **E-mail through Microsoft 365 (recommended).** In Entra ID, open the same app registration used for sign-in → **API permissions → Add → Microsoft Graph → Application permissions → Mail.Send** → **Grant admin consent**. Create (or pick) the mailbox the messages come from, e.g. a shared mailbox `controlcentre@greencom.co.ke`. Optional but wise: limit the app to that one mailbox with an Exchange application access policy.
2. In the Control Centre: **Policy & settings → Notifications, e-mail and reminders** → *Send e-mail through: Microsoft 365*, *Send from mailbox*, Save → **Send me a test e-mail**. (If Microsoft 365 is not possible, choose *The hosting server's mail*; those messages are more likely to land in junk.)
3. **Scheduled job.** DirectAdmin → **Cron Jobs** → every 15 minutes:
   `php /home/USER/domains/ops.greencom.co.ke/public_html/_gc/cron.php`
   Without it, reminders still run, but only when someone is using the system.

What is sent:
- **Approvals:** the moment something needs someone's approval (marketing fees at each level and the Finance check, meeting reviews, Bid/No-Bid decisions, arithmetic checks, legal review, Director bid approval, handover acknowledgement, completion letters, contract gate 5, commission payouts), the next approver is notified. When they act, it disappears from their list and the next person in the chain is notified.
- **Outcomes:** the requester hears when their fee is approved, rejected, paid or blocked, or their meeting is approved or rejected. The bid team hears the Bid/No-Bid decision and the Director's bid approval. Staff hear when their commission payout is approved or paid.
- **Deadline reminders:**
  - tender closing at 7, 3 and 1 days, and on the day (to the bid team and marketing lead, plus the Director in the last day)
  - the 48-hour submission day
  - when to send clarification questions
  - next actions due
  - bid validity ending
  - unretired marketing fees
  - meeting minutes not written within 24 hours
  - client follow-up dates
  - company documents expiring
  - performance securities expiring
- **Waiting approvals:** re-sent each working day (up to 5 times). After the escalation period (3 days by default), the Director is told who it is waiting on.
- E-mail goes out on working days between 07:00 and 19:00 Nairobi time. Several items for one person are combined into one message. Each person can choose which e-mails they get: bell → **E-mail settings**.

### SOPs (Marketing and Bidding)

- Everyone signed in reads both SOPs under **SOPs & procedures** (and at `/sop/?doc=marketing` or `/sop/?doc=bidding`).
- **Only a user whose role is exactly `Director` can change them** (Edit SOP → Publish new version). The server checks this in `api/sop.php`; MD/CEO and system admins can read the version history but cannot edit.
- Every publish keeps the previous version (History → View / Restore), records who changed what in the audit log, and refuses a save if someone published in the meantime.
- Edited text is cleaned on the server: scripts, images, styles and non-https links are removed.
- The issued text lives in `_gc/sop_marketing.php` and `_gc/sop_bidding.php`; **Reset to issued text** returns to it. Local test: `tools/test_sop.ps1`.

## 5. Optional: switch on the Claude AI features

The AI features (read tender documents, suggest scores, draft clarification questions and answers, weekly brief, Ask Claude) call Claude through Green Com's own Anthropic account.

1. Install the Anthropic PHP SDK into `_gc/vendor`: on a computer with Composer, run `composer install` inside `public_html/_gc/` and upload the resulting `vendor/` folder (or run it over SSH on the server).
2. Create an API key at https://console.anthropic.com (an account billed to Green Com).
3. In **Policy & settings → System settings**: paste the key, tick **Switch on the Claude AI features**, save, and reload. The default model is `claude-opus-5-5`; each person is limited to 40 AI requests per hour (adjustable).

The key stays on the server and is never sent to browsers. Every request is counted per person.

## 6. Android app

On this PC (Android Studio is installed):

```powershell
cd C:\Users\Home\GreenComOps\tools
.\build-apk.ps1 -Url https://ops.greencom.co.ke/ -VersionCode 1 -VersionName 1.0
```

This writes `public_html/download/GreenCom-v1.0.apk` and `public_html/.well-known/assetlinks.json`. Upload both. `assetlinks.json` must be reachable at `https://<host>/.well-known/assetlinks.json` (the root of the host, even if the system is installed in a sub-folder); without it the app shows a browser address bar.

Staff download it from `https://ops.greencom.co.ke/download/`. iPhone users add the site to their home screen (it is an installable web app).

**Keep `android/keystore/` safe** (USB drive and company cloud). Every future update of the app must be signed with it. For a new version, raise `-VersionCode` by 1.

## 7. Security and running costs

- HTTPS is enforced by `.htaccess`. `_gc/` is blocked from browsers.
- Every sign-in, change, refusal and setting is in the **audit log** (Director and system admins).
- Roles are enforced by the server: commission rules, contracts, invoices and payouts are sent only to the Director, MD/CEO and Finance; bid prices only to the bid team; sign-offs can only be written by their owner and are time-stamped by the server.
- Emergency sign-in is for system administrators only, locks after 5 failed attempts for 15 minutes, and can be switched off with `'emergency_login' => false` in `_gc/config.php` once Microsoft sign-in works.
- Renew the Microsoft client secret before it expires (step 2.5); when renewed, update `client_secret` in `_gc/config.php`.
- Back up the MySQL database daily (hosting backups) and keep a copy of `_gc/config.php`.

## Local testing (this PC)

```powershell
cd C:\Users\Home\GreenComOps
php -c tools\php.ini tools\install_local.php      # fresh SQLite install with test accounts
php -c tools\php.ini -S localhost:8099 -t public_html tools\router.php
.\tools\test_live.ps1                             # role and security checks
```

Local test accounts use the password in `tools/install_local.php` and exist only in `tools/local.sqlite`.

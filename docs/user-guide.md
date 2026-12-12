# Finance Manager: step-by-step guide

A simple guide to installing the app and using it day to day. No technical knowledge needed.

> **Your data stays on your phone.** The app has no account, no server and no internet
> access. Nobody else, not even the app's maker, can see your payments.

**What you need:** an Android phone (Android 7 or newer). There's no iPhone version yet.

---

## 1. Install the app (about 3 minutes)

1. **On your Android phone, open the download page.** Scan this code with the phone's camera,
   or open [github.com/Giri-Garikipati/finance-manager/releases/latest](https://github.com/Giri-Garikipati/finance-manager/releases/latest).

   <img src="screenshots/install-qr.png" width="180" alt="QR code that opens the latest release">

2. **Download the app.** Under **Assets**, tap the file named `finance-manager-` and a version
   number, ending in `.apk`. If Chrome warns that the file might be harmful, tap
   **Download anyway**: it says that about every app that doesn't come from the Play Store.
3. **Open it** when the download finishes.
4. **Allow the install.** Android asks to allow installing apps from your browser: tap
   **Settings**, switch on **Allow from this source**, then go back.
5. **Tap Install.** If Google Play Protect or your phone shows a safety warning, choose
   **Install anyway** (or **More details → Install anyway**).
6. **Open Finance Manager.** You'll see a blue screen with white bars, then an empty Home screen.

*Why the warnings?* The app isn't in the Play Store, so Android can't vouch for it. Each version
is built from the public code in this repository and signed with the same key, and you can read
every line of that code here.

---

## 2. Your first 5 minutes

1. **Add your regular money in and out.** Tap **Add** (the + at the bottom).
   - For your salary or pocket money: tap **Income**, enter the amount and a name (like
     "Pocket money"), choose **Repeats: Monthly**, and **Save**.
   - Do the same for regular bills and subscriptions (rent, phone plan, Netflix), as **Expense**.
   - The app adds them by itself each time they come due.
2. **Decide what "Safe to spend today" starts from.** On **Home**, tap **How it's worked out** on
   the Safe to spend card, then **Change** at the bottom. Choose **My income** (the money you received this month), or
   **A budget I set** and type an amount, like 12000.
3. **Tell the app how much money you have.** On **Home**, tap the **Your money** line, then
   **Set what I have**, and type what you have right now (bank accounts + cash + wallets). From then on it keeps a
   running total, with each month's leftover carried into the next.
4. **Turn on reminders.** **Settings → Notifications → On**, then tap **Allow** when Android asks.
   You'll get a notification on the day each repeating payment is due, and reminders while
   someone owes you money.

---

## 3. Every day

- **Add a payment as it happens.** **Add** → amount → what it was → tap a category →
  **Save expense**. The date and time are filled in for you (today, "Now"). To change the date,
  tap it: a calendar opens, with **Today** and **Yesterday** on top.
- **Paid for someone else?** (Groceries for Mom, a ticket for a friend.) Tick **Paid for someone
  else** under the name, tap who it was for (or type a new name) and when to remind you. It
  isn't counted as your spending, so Safe to spend stays the same.
  - When they pay you back: tap **Received the money** on the reminder, or tap **Owed to you** on
    Home, then **Mom paid me back** (change the amount if it's only part). The payback is added to
    your payments by itself.
- **Check Home.**
  - **Safe to spend today** shows how much you can spend today and still last the month. Tap
    **How it's worked out** to see the sum.
  - Below it: what came in, went out and was saved this month.
  - **Your money** shows all the money you have. Tap it to see each month's start, money in and
    out, and what was left. If it doesn't match your bank and wallet, tap **Correct it** there and
    type what you really have.
  - Then where your money went (tap a category for more detail), and **More charts** for the
    last six months, tags and payment methods.
  - To look at another month, tap the month at the top right and pick one.
- **Find a payment.** The **Payments** tab has search and filters (category, payment method,
  tag). Tap a payment to change or delete it.
- **See your subscriptions.** The **Subscriptions** tab shows what they cost per month and per
  year. Tap one to pause, cancel or change it.

---

## 4. Import your bank statement (optional)

Instead of typing everything, you can bring in your bank's list of payments.

1. **Download your statement as a CSV file** from your bank's app or website (look for
   "Account statement" → "Download", and choose **CSV**). PDF won't work; if your bank only
   offers Excel, open it in Excel or Google Sheets and save it as CSV.
2. In the app: **Settings → Bank statements → Import bank statement → Choose CSV file**.
3. **The first time only,** check which column is the date, the description and the amount.
   The app guesses, shows how the first rows read, and remembers it next time.
4. **Review.** The app sorts most payments for you (for example, Swiggy goes to Food delivery).
   - Rows it can't sort say **No category yet**: tap that and pick one. It then asks
     **"Always sort it like this?"**. Tap **Always**, and it remembers for next time.
   - Rows that look like a payment you already typed in are left unticked, so nothing is counted
     twice. Rows imported before are skipped.
5. **Tap Import.** Nothing is saved before this.

To see or change what gets sorted where: **Settings → Bank statements → Sorting rules**.

---

## 5. Back up your data (important)

Your payments exist **only on your phone**. If the phone is lost, broken or reset, they're gone
unless you have a backup.

1. **Settings → Backup → Back up now.**
2. Choose a password and type it twice. **Write it down or keep it in a password manager: if
   you forget it, nobody can open the backup.**
3. When the share menu opens, save the file somewhere **off the phone**: Google Drive, email it
   to yourself, or your laptop. It's locked with your password, so that's safe.

Do this about once a month, and after a big import. The app reminds you on Home when your last
backup is getting old.

**New phone?** Install the app (step 1), then **Settings → Backup → Restore from a backup**,
pick the file and type its password. Everything comes back.

---

## 6. Update to a new version

1. Open the [download page](https://github.com/Giri-Garikipati/finance-manager/releases/latest)
   again (or scan the code above).
2. Download the newest `.apk` and open it. Android asks **"Do you want to update this app?"**.
   Tap **Update**.

All your payments, categories and settings stay. Back up first if you want to be extra careful.

---

## 7. Make it yours

- **Categories, payment methods, tags and people:** Settings → Your lists. Add, rename or delete
  any of them.
- **Light or dark:** Settings → Appearance (it follows your phone unless you choose).
- **Backup reminder:** Settings → Backup → Remind me on Home after (1 week to 2 months, or Off).
- **Notifications:** Settings → Notifications: the time they arrive, and "Hide amounts" to
  keep the ₹ off your lock screen.

---

## Questions

**Does it need the internet?** No. It can't use the internet at all: Android blocks it.

**Where is my data?** Only on your phone, and in the backup files you make yourself. The app
doesn't copy it anywhere, not even to Google.

**Can I use it on an iPhone?** Not yet.

**A notification came late.** Some phones (OnePlus, Xiaomi and others) delay apps to save
battery. In your phone's battery settings, set Finance Manager to **Don't optimise** (or
**Unrestricted**).

**Something isn't working.** Open an issue on this repository and describe what happened. Please
don't include your real payments.

# Test files

Files for trying the app by hand. All of them hold **fake data only**: never real payments.

## sample-backup.fmbackup

A backup made from the app's fake sample payments (the same ones as "Load sample payments"
in Settings), on 29 Nov 2026.

- Password: `sample-backup-2026` (a test password for fake data; real backups use your own)
- Try it: Settings → Restore from a backup → Choose file → pick this file.
- It also guards against breaking old backups: a test in `src/backup/backup.test.js` opens
  this file, so if a later change can't read it, the tests fail.

## Sample bank statements (CSV)

Fake statements in the layouts Indian banks commonly use, for trying
Settings → Import bank statement. None of these are real accounts or payments.

- `sample-statement-out-and-in.csv`: account lines at the top, then separate
  "Withdrawal" and "Deposit" columns, amounts like "1,299.00", dates like 01/11/26,
  and balance lines at the end. A few rows match the app's sample payments, so the
  review shows "maybe already added".
- `sample-statement-dr-cr.csv`: one Amount column and a "Dr / Cr" column, dates like
  01 Nov 2026.
- `sample-statement-minus-sign.csv`: one Amount column where money out has a minus
  sign, dates like 2026-11-02.
- `sample-statement-with-problems.csv`: two identical rows (both are imported), a date
  that doesn't exist, a row with no amount, one with both amounts, and one with words
  instead of an amount (these four are listed and skipped).

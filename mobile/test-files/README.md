# Test files

Files for trying the app by hand. All of them hold **fake data only**: never real payments.

## sample-backup.fmbackup

A backup made from the app's fake sample payments (the same ones as "Load sample payments"
in Settings), on 29 Nov 2026.

- Password: `sample-backup-2026` (a test password for fake data; real backups use your own)
- Try it: Settings → Restore from a backup → Choose file → pick this file.
- It also guards against breaking old backups: a test in `src/backup/backup.test.js` opens
  this file, so if a later change can't read it, the tests fail.

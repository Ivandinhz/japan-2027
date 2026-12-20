# JAPAN 2027 🇯🇵

Trip planner for Tokyo → Kyoto → Osaka, 13–27 January 2027.

- **Site:** GitHub Pages, from this repo's `main` branch.
- **Data:** a Firebase Firestore database in its own free (Spark) project.
- **Privacy:** the site asks for a shared trip password. The database rules in
  `firestore.rules` only let that one login read or change anything, so the code
  here holds no trip details or booking refs.

## Making changes

The planner is first edited as `../index.html` (the Claude version), then:

```bash
python3 build.py
```

That rebuilds `index.html` here with the Firebase connection and password screen.
Commit and push, and GitHub Pages updates in a minute or two.

## Backup

`backup/` is ignored by git. To restore, sign in on the site, scroll to the
bottom and use **Restore from backup file**.

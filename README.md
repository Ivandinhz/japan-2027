# JAPAN 2027 🇯🇵

Trip planner for Tokyo → Kyoto → Osaka, 13–27 January 2027.

- **Site:** GitHub Pages, from this repo's `main` branch. `index.html` is the whole app.
- **Data:** a Firebase Firestore database in its own free (Spark) project.
- **Privacy:** the site asks for a shared trip password. The database rules in
  `firestore.rules` only let that one login read or change anything, so the code
  here holds no trip details or booking refs.

## Making changes

Edit `index.html`, commit and push. GitHub Pages updates in a minute or two.

## Data

`scripts/db.js` reads and changes the data using the Firebase CLI's sign-in
(`firebase login`). Run `node scripts/db.js` for the commands, including `backup`.

`backup/` is ignored by git. To restore from the site itself, sign in, scroll to
the bottom and use **Restore from backup file**.

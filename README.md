# AttendWise (College Buddy)

AttendWise is Parvizul's private attendance companion: overall and subject-wise
attendance, daily Present/Absent/Cancelled marking, timetable, holidays and
vacations, the official Gauhati University academic-calendar reference,
statistics, forecasts ("how many can I miss / must I attend"), attendance
reports with CSV export and print, correction notes, semester workspaces, and
backup export/restore. Earlier exams, assignments, marks and GPA records are
preserved read-only under "Existing academic records"; the app is now
attendance-first.

- Live app: https://hoqueparvizul-commits.github.io/college-buddy/
- Sign-in: Google only (Firebase Authentication). Each verified Google account
  has one private Firestore document; owner-only rules are in
  `auth/firestore.rules`. Existing device records are never auto-merged or
  overwritten — import/copy is always an explicit choice.
- The Firebase web config in `auth/firebase-config.mjs` is public browser
  configuration, not a credential. Real protection is Firebase Auth plus the
  Firestore rules; keep the API key restricted (HTTP referrers / APIs) in
  Google Cloud Console.
- Static PWA, no build step. GitHub Pages serves the root of `main`;
  `sw.js` caches the shell for offline opening (sign-in/sync need network).
- Reminders are in-app notices, not push notifications.

## Development

Plain HTML/CSS/JS (`index.html`) plus ES modules in `auth/`. When changing
`index.html` or `auth/app-account.mjs`, bump the displayed version, the
`?v=` query and the `sw.js` cache name together so installed PWAs update.
The "College Buddy attendance smoke" GitHub Actions workflow runs the
synthetic browser/unit checks on pull requests and pushes to `main`.
Never commit real student records, tokens or service-account keys.

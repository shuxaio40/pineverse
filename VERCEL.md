# PineVerse on Vercel

Use a Turso database initialized from the separately supplied PineVerse-Turso SQLite file. It contains 27 characters and avatars. Keep the SQLite file outside the public GitHub repository. Import it into a new database once. Do not overwrite that database on later deployments.

In Vercel, import the GitHub repository and set these Production environment variables:

- TURSO_DATABASE_URL and TURSO_AUTH_TOKEN from Turso
- PINE_PUBLIC_ORIGIN, the exact HTTPS production URL without a trailing slash
- PINE_ACCESS_CODE, a random 16–64 character administrator access code
- PINE_FRIEND_GATE_PASSWORD, a separate random 16–128 character invitation password

Provision accounts from a trusted terminal with the two Turso environment variables set. Set PINEVERSE_ADMIN_PASSWORD and run npm run admin for the administrator. Set PINE_FRIEND_PASSWORD and run npm exec -- tsx scripts/friend.ts USERNAME for each friend. Remove password variables afterwards. The admin page is at /admin.

Production and previews must use separate databases. This configuration expects a single canonical hostname and no cloud secrets in Git. Verify login, avatar uploads, posting, and private messages in the deployed environment before giving out the URL.

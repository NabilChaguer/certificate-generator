This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.

## Databases (minimum setup for the jury)

This project includes a minimal relational and a minimal NoSQL component so it meets common evaluation criteria without extra complexity.

- SQL: Prisma + SQLite
	- schema: `prisma/schema.prisma` (model `Certificate`)
	- dev DB file: `.env` contains `DATABASE_URL="file:./dev.db"`
	- commands:

```bash
# generate client
npx prisma generate

# run migration (creates `dev.db`)
npx prisma migrate dev --name init

# open Prisma Studio
npx prisma studio
```

- NoSQL: simple file-based store
	- implemented at `src/lib/noSql.ts`
	- stores records in `data/nosql.json`
	- no external service required; it's a tiny JSON store used to demonstrate a NoSQL access layer

## Minimal runtime / deploy notes

- Local dev

```bash
npm install
npx prisma generate
npx prisma migrate dev --name init
npm run dev
```

- On Fly.io (production)

1. Create a managed Postgres instance (recommended) or provide a remote `DATABASE_URL`.
2. Set `DATABASE_URL` in Fly environment variables (`fly secrets set DATABASE_URL=...`).
3. (First deploy) run migrations on the remote DB during release. The `fly.toml` in this repo
	defines a release command to run Prisma migrations automatically.

Example deploy flow:

```bash
# set DB secret (example)
fly secrets set DATABASE_URL='postgres://user:pass@host:5432/dbname'

# deploy the app (Fly will run the release command to apply migrations)
fly deploy

# open the app
fly open
```

If you prefer to run migrations manually, you can run:

```bash
fly ssh console -C "npx prisma migrate deploy"
```

The app will use the configured `DATABASE_URL` for Prisma (Postgres in production is recommended). The local SQLite is used only for convenience during development.


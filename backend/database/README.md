# Deprecated Database Folder

`backend/database/` is a legacy folder and is **not** used by the current migration tooling.

## Use These Paths Instead

- Active migrations: `database/migrations/`
- Active migration runner: `database/scripts/migrate.js`
- NPM commands:
  - `npm run db:migrate`
  - `npm run db:migrate:status`
  - `npm run db:migrate:rollback`

## Why This Exists

This folder remains for historical/reference files used by older tests/scripts.  
Do not add new migrations here.

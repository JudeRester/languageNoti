# PostgreSQL Account Setup

Status: active

## Terminology

These are different identities:

- Linux account `postgres`: operating-system owner of the PostgreSQL service
- PostgreSQL role `postgres`: database superuser, usually administered through `sudo -u postgres`
- PostgreSQL role `language_noti_app`: recommended non-superuser login used by this application
- PostgreSQL database `language_noti`: project database owned by `language_noti_app`

The application must not assume that the host `postgres` role password is `postgres`. That credential is guaranteed only by this repository's optional `docker-compose.yml`.

## Current Host State

Observed on 2026-07-16:

- PostgreSQL 16 cluster `main` is online on port 5432.
- The server accepts connections on `localhost:5432`.
- TCP authentication requires a password.
- PostgreSQL role `language_noti_app` and database `language_noti` are configured.
- The application connects as `language_noti_app` to `language_noti`.
- The committed Prisma migration is applied and `npm run preflight` reports `"ok": true`.
- The runtime `.env` exists with mode `600` and is excluded from Git.

The setup commands below remain the canonical procedure for a new host. They are already complete on the evaluated workspace.

## Recommended Host Setup

Inspect existing roles and databases first:

```bash
sudo -u postgres psql -X -d postgres -c '\du'
sudo -u postgres psql -X -d postgres -c '\l'
```

If they do not already exist, create a dedicated login and database:

```bash
sudo -u postgres createuser --login --pwprompt language_noti_app
sudo -u postgres createdb --owner=language_noti_app language_noti
```

`--pwprompt` avoids putting the password in shell history. Do not use the PostgreSQL superuser as the long-running application account.

If the role exists but its password is unknown, reset it interactively:

```bash
sudo -u postgres psql -X -d postgres
\password language_noti_app
\q
```

If the database exists with the wrong owner, review its contents before changing ownership. For an empty project database:

```bash
sudo -u postgres psql -X -d postgres \
  -c 'ALTER DATABASE language_noti OWNER TO language_noti_app;'
```

The database owner has the privileges Prisma needs to create the committed schema and migration tables. Do not grant superuser, role creation, or database creation privileges to `language_noti_app`.

## Configure the Application

```bash
cp .env.example .env
chmod 600 .env
${EDITOR:-vi} .env
```

Set:

```dotenv
DATABASE_URL="postgresql://language_noti_app:YOUR_PASSWORD@localhost:5432/language_noti?schema=public"
```

Replace `YOUR_PASSWORD`; never commit it. Percent-encode URI-reserved password characters, or use a strong URI-safe password for the local sandbox.

Load the file:

```bash
source ./scripts/load-env.sh .env
```

This exports:

- `DATABASE_URL` for Prisma
- `PSQL_DATABASE_URL` for `psql` and `pg_isready`; Prisma-only `schema=public` is removed automatically

## Verify Before Migration

```bash
pg_isready -d "$PSQL_DATABASE_URL"
psql "$PSQL_DATABASE_URL" -XAtqc \
  "select current_database(), current_user, current_setting('server_version');"
```

Expected identity:

```text
language_noti|language_noti_app|16.x
```

Then run:

```bash
./scripts/preflight-diagnostics.sh
npm run prisma:validate
npm run prisma:generate
npm run prisma:migrate:deploy
npm run preflight
```

## Optional Docker Compose Account

Only when `npm run db:up` is the selected database provider, `docker-compose.yml` defines:

- role: `postgres`
- password: `postgres`
- database: `language_noti`

Use the commented Compose URL in `.env.example` for that path. The current host PostgreSQL already occupies port 5432, so starting the Compose service without stopping or remapping one provider will cause a port conflict.

Choose one database provider for a verification run and record its identity in the evidence pack.

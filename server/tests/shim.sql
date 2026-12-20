-- A tiny stand in for the tables Neon Auth keeps, so everything can be tested on plain Postgres.
create schema neon_auth;
create table neon_auth."user" (
  id uuid primary key default gen_random_uuid(), name text not null default '', email text not null unique, "emailVerified" boolean not null default false,
  "createdAt" timestamptz not null default now(), "updatedAt" timestamptz not null default now(), banned boolean);
create table neon_auth.session (
  id uuid primary key default gen_random_uuid(), token text not null unique, "userId" uuid not null references neon_auth."user" (id) on delete cascade,
  "expiresAt" timestamptz not null default now() + interval '7 days', "createdAt" timestamptz not null default now(), "updatedAt" timestamptz not null default now());

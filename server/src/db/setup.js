/**
 * One-command database setup:   npm run setup   (from the project root)
 *
 *  1. Checks the Node.js version.
 *  2. Creates server/.env if it is missing (asks for your PostgreSQL password).
 *  3. Connects to PostgreSQL and creates the ChargeFinder database if it does not exist.
 *  4. Applies the migrations (tables, constraints, PostGIS when available).
 *  5. Loads the sample data when the database is empty (or always with --seed).
 *
 * Safe to run again: existing data is kept unless you pass --seed.
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import readline from 'node:readline';
import { fileURLToPath } from 'node:url';
import pg from 'pg';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SERVER_DIR = path.resolve(__dirname, '../..');
const ENV_PATH = path.join(SERVER_DIR, '.env');
const ENV_EXAMPLE = path.join(SERVER_DIR, '.env.example');
const forceSeed = process.argv.includes('--seed');

const green = (s) => `\x1b[32m${s}\x1b[0m`;
const red = (s) => `\x1b[31m${s}\x1b[0m`;
const yellow = (s) => `\x1b[33m${s}\x1b[0m`;
const step = (s) => console.log(`\n${green('▶')} ${s}`);
const fail = (msg) => { console.error(`\n${red('✖')} ${msg}\n`); process.exit(1); };

// ---------------------------------------------------------------------------
step('Checking Node.js version');
const [major, minor] = process.versions.node.split('.').map(Number);
const nodeOk = (major === 20 && minor >= 19) || (major === 22 && minor >= 12) || major >= 23;
if (!nodeOk) {
  fail(`Node.js ${process.versions.node} is too old. ChargeFinder needs Node.js 20.19+ or 22.12+ (the React build tool, Vite, requires it).\n` +
    '  Download the LTS version from https://nodejs.org, reinstall, close and reopen VS Code, then run "npm run setup" again.');
}
console.log(`  Node.js ${process.versions.node} ✔`);

// ---------------------------------------------------------------------------
step('Checking server/.env');
if (!fs.existsSync(ENV_PATH)) {
  console.log('  server/.env does not exist yet, so let\'s create it.');
  console.log('  Enter the details of your PostgreSQL installation (press Enter to accept the value in brackets).');
  const rl = readline.createInterface({ input: process.stdin, terminal: false });
  const lines = rl[Symbol.asyncIterator]();
  const ask = async (q, def) => {
    process.stdout.write(`  ${q} [${def}]: `);
    const { value } = await lines.next();
    if (!process.stdin.isTTY) process.stdout.write('\n');
    return (value ?? '').trim() || def;
  };
  const host = await ask('PostgreSQL host', 'localhost');
  const port = await ask('PostgreSQL port', '5432');
  const user = await ask('PostgreSQL user', 'postgres');
  const password = await ask('Password for that user (the one you chose when installing PostgreSQL)', 'postgres');
  const database = await ask('Database name for ChargeFinder', 'chargefinder');
  rl.close();
  const url = `postgresql://${encodeURIComponent(user)}:${encodeURIComponent(password)}@${host}:${port}/${database}`;
  const testUrl = `postgresql://${encodeURIComponent(user)}:${encodeURIComponent(password)}@${host}:${port}/${database}_test`;
  let env = fs.readFileSync(ENV_EXAMPLE, 'utf8');
  env = env.replace(/^DATABASE_URL=.*$/m, `DATABASE_URL=${url}`)
    .replace(/^TEST_DATABASE_URL=.*$/m, `TEST_DATABASE_URL=${testUrl}`)
    .replace(/^JWT_SECRET=.*$/m, `JWT_SECRET=${crypto.randomBytes(48).toString('hex')}`);
  fs.writeFileSync(ENV_PATH, env);
  console.log(`  Created server/.env ${green('✔')}  (edit it later if your details change)`);
} else {
  console.log('  server/.env found ✔');
}

// Load configuration only now, so the new .env is picked up.
const { config } = await import('../config/env.js');

// ---------------------------------------------------------------------------
step('Connecting to PostgreSQL');
const target = new URL(config.databaseUrl);
const dbName = decodeURIComponent(target.pathname.slice(1));
const ssl = config.databaseSsl ? { rejectUnauthorized: false } : undefined;

async function tryConnect(url) {
  const client = new pg.Client({ connectionString: url, ssl });
  await client.connect();
  return client;
}

let client;
try {
  client = await tryConnect(config.databaseUrl);
  console.log(`  Connected to database "${dbName}" ✔`);
} catch (err) {
  if (err.code === '3D000') {
    console.log(`  Database "${dbName}" does not exist, creating it…`);
    const adminUrl = new URL(config.databaseUrl);
    adminUrl.pathname = '/postgres';
    let admin;
    try {
      admin = await tryConnect(adminUrl.toString());
      await admin.query(`CREATE DATABASE "${dbName.replace(/"/g, '')}"`);
      console.log(`  Created database "${dbName}" ✔`);
    } catch (e) {
      fail(`Could not create database "${dbName}": ${e.message}\n` +
        `  Create it yourself in pgAdmin or psql:  CREATE DATABASE ${dbName};\n  then run "npm run setup" again.`);
    } finally {
      await admin?.end().catch(() => {});
    }
    client = await tryConnect(config.databaseUrl);
  } else if (err.code === '28P01' || /password authentication/i.test(err.message)) {
    fail(`PostgreSQL rejected the user name or password in server/.env (${err.message}).\n` +
      '  Open server/.env and fix DATABASE_URL, e.g.\n' +
      '    DATABASE_URL=postgresql://postgres:YOUR_POSTGRES_PASSWORD@localhost:5432/chargefinder\n' +
      '  (or delete server/.env and run "npm run setup" again to be asked).');
  } else if (err.code === 'ECONNREFUSED' || /ECONNREFUSED|connect/i.test(err.message)) {
    fail(`Could not reach PostgreSQL at ${target.host} (${err.message}).\n` +
      '  Is PostgreSQL installed and running?\n' +
      '   • Windows: press Win+R, type services.msc, find "postgresql-x64-NN" and click Start.\n' +
      '   • macOS (Homebrew): brew services start postgresql@16\n' +
      '   • Linux: sudo service postgresql start\n' +
      '  Also check that the port in server/.env (default 5432) matches your installation.');
  } else {
    fail(`Could not connect to PostgreSQL: ${err.message}`);
  }
}
const { rows: ver } = await client.query('SHOW server_version');
console.log(`  PostgreSQL ${ver[0].server_version}`);
const { rows: avail } = await client.query(`SELECT name FROM pg_available_extensions WHERE name = 'postgis'`);
console.log(avail.length
  ? '  PostGIS is installed on this server ✔'
  : yellow('  PostGIS is not installed: the app will use the built-in Haversine fallback for distances (everything still works).'));
await client.end();

// ---------------------------------------------------------------------------
step('Creating / updating tables');
const { migrate } = await import('./migrate.js');
const { pool } = await import('./pool.js');
try {
  await migrate({ log: (m) => console.log(`  ${m}`) });
} catch (err) {
  await pool.end();
  fail(err.message);
}

// ---------------------------------------------------------------------------
step('Sample data');
const { seed, DEMO_PASSWORDS } = await import('./seed.js');
const { rows: users } = await pool.query('SELECT COUNT(*)::int AS n FROM users');
if (users[0].n === 0 || forceSeed) {
  await seed({ log: (...m) => console.log('  ', ...m) });
} else {
  console.log(`  Database already has ${users[0].n} user(s); keeping existing data. (Use "npm run db:reset" to start fresh.)`);
}
await pool.end();

console.log(`\n${green('✔ ChargeFinder is ready.')}

  Start the app:      npm run dev
  Then open:          http://localhost:5173

  Demo accounts:
    Admin     admin@chargefinder.pk      ${DEMO_PASSWORDS.admin}
    Operator  operator@chargefinder.pk   ${DEMO_PASSWORDS.operator}
    Driver    driver@chargefinder.pk     ${DEMO_PASSWORDS.driver}
`);

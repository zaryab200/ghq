// Runs before "npm run dev" / "npm start": catches the most common setup mistakes early.
import fs from 'node:fs';
const problems = [];
const [major, minor] = process.versions.node.split('.').map(Number);
if (!((major === 20 && minor >= 19) || (major === 22 && minor >= 12) || major >= 23)) {
  problems.push(`Node.js ${process.versions.node} is too old: install Node.js 22 LTS from https://nodejs.org (Vite needs 20.19+ or 22.12+).`);
}
if (!fs.existsSync('server/node_modules')) problems.push('Server packages are not installed: run "npm run setup" (or "npm run install:all").');
if (!fs.existsSync('client/node_modules')) problems.push('Client packages are not installed: run "npm run setup" (or "npm run install:all").');
if (!fs.existsSync('server/.env')) problems.push('server/.env is missing: run "npm run setup" (it asks for your PostgreSQL password and creates it).');
if (problems.length) {
  console.error('\n\x1b[31mChargeFinder cannot start yet:\x1b[0m');
  for (const p of problems) console.error('  • ' + p);
  console.error('');
  process.exit(1);
}

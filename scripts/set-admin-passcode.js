#!/usr/bin/env node
// Generate an ADMIN_PANEL_SECRET value for the Async admin panel.
//
// Usage:
//   node scripts/set-admin-passcode.js            # prompts for a passcode, writes scrypt hash to .env
//   node scripts/set-admin-passcode.js --print    # prompts, prints the hash (paste into host env settings)
//   printf '%s' 'my passcode' | node scripts/set-admin-passcode.js --stdin --print
//
// The .env file is gitignored and only read locally by server.js. Hosted
// deployments (Vercel etc.) need ADMIN_PANEL_SECRET set in their dashboard.
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const readline = require('readline');

function hashPasscode(pass) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(pass, salt, 64).toString('hex');
  return `scrypt$${salt}$${hash}`;
}

function readHidden(promptText) {
  return new Promise((resolve) => {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: true });
    const onData = (ch) => {
      const s = ch.toString();
      if (s === '\n' || s === '\r' || s === '\u0004') {
        process.stdin.removeListener('data', onData);
      } else {
        readline.clearLine(process.stdout, 0);
        readline.cursorTo(process.stdout, 0);
        process.stdout.write(promptText);
      }
    };
    process.stdin.on('data', onData);
    rl.question(promptText, (answer) => {
      rl.close();
      process.stdout.write('\n');
      resolve(answer);
    });
  });
}

function readStdin() {
  return new Promise((resolve) => {
    let data = '';
    process.stdin.setEncoding('utf8');
    process.stdin.on('data', (c) => { data += c; });
    process.stdin.on('end', () => resolve(data.replace(/\r?\n$/, '')));
  });
}

function writeEnv(secret) {
  const envPath = path.join(__dirname, '..', '.env');
  let lines = [];
  if (fs.existsSync(envPath)) {
    lines = fs.readFileSync(envPath, 'utf8').split(/\r?\n/).filter((l) => l.length && !/^\s*ADMIN_PANEL_SECRET\s*=/.test(l));
  }
  lines.push(`ADMIN_PANEL_SECRET=${secret}`);
  fs.writeFileSync(envPath, lines.join('\n') + '\n', { mode: 0o600 });
  return envPath;
}

(async () => {
  const args = process.argv.slice(2);
  const printOnly = args.includes('--print');
  let pass;
  if (args.includes('--stdin')) {
    pass = await readStdin();
  } else {
    pass = await readHidden('New admin passcode: ');
    const confirm = await readHidden('Confirm passcode: ');
    if (pass !== confirm) {
      console.error('Passcodes did not match.');
      process.exit(1);
    }
  }
  pass = String(pass).trim();
  if (pass.length < 6) {
    console.error('Passcode must be at least 6 characters.');
    process.exit(1);
  }
  const secret = hashPasscode(pass);
  if (printOnly) {
    console.log(secret);
  } else {
    const envPath = writeEnv(secret);
    console.log(`Saved hashed ADMIN_PANEL_SECRET to ${envPath}. Restart the server to apply it.`);
  }
})();

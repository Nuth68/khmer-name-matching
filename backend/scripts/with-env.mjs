#!/usr/bin/env node
//
// Run a command with backend/.env loaded, matching the Nest app and migration
// runner. Variables already exported by the caller win, so CI can override
// local values. Never prints environment values.

import { spawn } from 'node:child_process';
import { resolve } from 'node:path';
import { config } from 'dotenv';

config({ path: resolve(process.cwd(), '.env'), quiet: true });

const [command, ...args] = process.argv.slice(2);

if (!command) {
  console.error('Usage: node scripts/with-env.mjs <command> [args...]');
  process.exit(2);
}

const child = spawn(command, args, { stdio: 'inherit', env: process.env });

child.on('error', (error) => {
  console.error(`Failed to start "${command}": ${error.message}`);
  process.exit(1);
});

child.on('exit', (code, signal) => {
  if (signal) {
    process.kill(process.pid, signal);
    return;
  }

  process.exit(code ?? 1);
});

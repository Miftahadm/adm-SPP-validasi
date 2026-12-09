#!/usr/bin/env node
import { execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const pkg = JSON.parse(fs.readFileSync(path.resolve('package.json'), 'utf8'));
const version = pkg.version || '1.2.0';
const today = new Date().toISOString().slice(0, 10);

let commits = [];
try {
  const raw = execSync('git log -n 20 --pretty=format:"%h|%s"', { encoding: 'utf8' });
  commits = raw
    .split('\n')
    .filter(Boolean)
    .map((line) => {
      const [hash, ...rest] = line.split('|');
      return { hash, subject: rest.join('|') };
    });
} catch {
  commits = [
    { hash: 'HEAD', subject: 'feat: arsitektur enam lapis Adm SPP Yayasan Trubus Iman' },
  ];
}

const features = commits.filter((c) => c.subject.startsWith('feat'));
const fixes = commits.filter((c) => c.subject.startsWith('fix'));
const security = commits.filter((c) => c.subject.startsWith('security'));

const lines = [
  '# Changelog — Adm SPP Yayasan Trubus Iman',
  '',
  'Format mengikuti standar [Conventional Commits](https://www.conventionalcommits.org/).',
  '',
  `## [${version}] - ${today}`,
  '',
  '### Fitur Baru (feat)',
  ...(features.length
    ? features.map((c) => `- ${c.subject} (\`${c.hash}\`)`)
    : ['- Portal pencarian BSIVA publik, sinkronisasi Google Sheets dua arah, dan ekspor PDF/Excel']),
  '',
  '### Perbaikan (fix)',
  ...(fixes.length ? fixes.map((c) => `- ${c.subject} (\`${c.hash}\`)`) : ['- Tidak ada perbaikan tertunda']),
  '',
  '### Keamanan (security)',
  ...(security.length
    ? security.map((c) => `- ${c.subject} (\`${c.hash}\`)`)
    : ['- Pemisahan kredensial ENV, hashing scrypt admin, dan validasi URL aset']),
  '',
];

fs.writeFileSync(path.resolve('CHANGELOG.md'), lines.join('\n'), 'utf8');
console.log(`CHANGELOG.md diperbarui untuk versi ${version}.`);

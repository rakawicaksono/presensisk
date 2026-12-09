import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const outDir = path.join(root, 'www');

fs.rmSync(outDir, { recursive: true, force: true });
fs.mkdirSync(outDir, { recursive: true });

const files = [
  'index.html',
  'style.css',
  'app.js',
  'app-config.js',
  'manifest.webmanifest',
  'favicon.ico'
];

for (const file of files) {
  const src = path.join(root, file);
  if (fs.existsSync(src)) {
    fs.copyFileSync(src, path.join(outDir, file));
  }
}

const iconsSrc = path.join(root, 'icons');
const iconsDest = path.join(outDir, 'icons');
if (fs.existsSync(iconsSrc)) {
  fs.cpSync(iconsSrc, iconsDest, { recursive: true });
}

const serverUrl = String(process.env.PRESENSI_SERVER_URL || '').trim().replace(/\/+$/, '');
if (serverUrl) {
  const configJs = `window.PRESENSI_CONFIG = { serverUrl: ${JSON.stringify(serverUrl)} };\n`;
  fs.writeFileSync(path.join(outDir, 'app-config.js'), configJs, 'utf8');
}

const capConfigPath = path.join(root, 'capacitor.config.json');
if (fs.existsSync(capConfigPath) && process.env.CAP_HOSTED_URL) {
  const capConfig = JSON.parse(fs.readFileSync(capConfigPath, 'utf8'));
  const hostedUrl = String(process.env.CAP_HOSTED_URL).trim().replace(/\/+$/, '');
  if (hostedUrl) {
    capConfig.server = { ...(capConfig.server || {}), url: hostedUrl, cleartext: hostedUrl.startsWith('http://') };
    fs.writeFileSync(capConfigPath, JSON.stringify(capConfig, null, 2) + '\n', 'utf8');
  }
}

console.log('Synced frontend assets to www/' + (serverUrl ? ` (serverUrl: ${serverUrl})` : ''));

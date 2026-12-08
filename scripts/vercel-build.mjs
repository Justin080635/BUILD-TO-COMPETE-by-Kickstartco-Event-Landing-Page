import fs from 'node:fs';
import path from 'node:path';

const distDir = path.resolve(process.cwd(), 'dist');
const indexHtmlPath = path.join(distDir, 'index.html');
const appTemplatePath = path.join(distDir, '_app.html');

if (!fs.existsSync(indexHtmlPath)) {
  throw new Error('Vite build output dist/index.html was not found.');
}

// Move dist/index.html to dist/_app.html so Vercel routes "/" through the
// Express serverless function for per-route SEO & Open Graph head injection,
// while static assets (/assets/*, /og/*, /src/assets/*) remain served by CDN.
fs.renameSync(indexHtmlPath, appTemplatePath);

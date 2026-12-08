import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export interface FirebaseAppletConfig {
  projectId: string;
  appId?: string;
  apiKey?: string;
  authDomain?: string;
  firestoreDatabaseId?: string;
}

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT_FALLBACK = path.resolve(__dirname, '..');

export function resolveProjectPath(...segments: string[]): string {
  const fromCwd = path.resolve(process.cwd(), ...segments);
  if (fs.existsSync(fromCwd)) {
    return fromCwd;
  }
  return path.resolve(REPO_ROOT_FALLBACK, ...segments);
}

let cachedConfig: FirebaseAppletConfig | null | undefined;

export function readFirebaseAppletConfig(): FirebaseAppletConfig | null {
  if (cachedConfig !== undefined) {
    return cachedConfig;
  }

  try {
    const configPath = resolveProjectPath('firebase-applet-config.json');
    cachedConfig = JSON.parse(fs.readFileSync(configPath, 'utf-8')) as FirebaseAppletConfig;
  } catch {
    cachedConfig = null;
  }

  return cachedConfig;
}

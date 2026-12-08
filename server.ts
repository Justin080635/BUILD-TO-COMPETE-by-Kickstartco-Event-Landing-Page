import 'dotenv/config';
import { createExpressApp } from './server/app.ts';
import { startEmailSchedulerIfServerMode } from './server/emailEngine.ts';

const isProd = process.env.NODE_ENV === 'production';
const PORT = isProd ? Number(process.env.PORT) || 3000 : 3000;

async function startServer() {
  let vite: import('vite').ViteDevServer | null = null;
  if (!isProd) {
    const { createServer } = await import('vite');
    vite = await createServer({
      server: { middlewareMode: true },
      appType: 'custom',
    });
  }

  const app = createExpressApp({
    isProd,
    isServerless: false,
    viteDevServer: vite,
  });

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server listening on http://0.0.0.0:${PORT}`);
    void startEmailSchedulerIfServerMode();
  });
}

void startServer();

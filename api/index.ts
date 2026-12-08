import { createExpressApp } from '../server/app.ts';

const app = createExpressApp({
  isProd: true,
  isServerless: true,
});

export default app;

// The app shows the same planner page as the website. Only the page is needed: the app has its own icon and is always offline.
import { copyFileSync, mkdirSync } from 'node:fs';

const root = new URL('../', import.meta.url);
mkdirSync(new URL('www/', root), { recursive: true });
copyFileSync(new URL('../my-2027/index.html', root), new URL('www/index.html', root));

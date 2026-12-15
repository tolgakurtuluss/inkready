// The web app imports ./vendor/capacitor-core.mjs only inside the Android app,
// so the file is added to the Android copy of web/ and not to the website.
import { copyFileSync, mkdirSync } from 'node:fs';
const dest = new URL('./android/app/src/main/assets/public/vendor/', import.meta.url);
mkdirSync(dest, { recursive: true });
copyFileSync(new URL('./node_modules/@capacitor/core/dist/index.js', import.meta.url), new URL('capacitor-core.mjs', dest));
console.log('capacitor core → android assets/public/vendor/capacitor-core.mjs');

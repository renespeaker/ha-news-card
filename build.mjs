// Fügt src/logic.js, src/warnmap.js, src/alert.js und src/card.js zu einer einzigen Datei ohne Abhängigkeiten zusammen.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';

// Die Bibliothek bekommt einen eigenen Rahmen, damit sich keine Namen überschneiden.
const qr = `const qrcode = (() => {\n${readFileSync('src/qrcode.js', 'utf8').replace(/^export (?=const qrcode )/m, '').replace(/^export [\s\S]*?;\n?$/gm, '')}\nreturn qrcode;\n})();`;
const logic = readFileSync('src/logic.js', 'utf8').replace(/^export /gm, '');
const map = readFileSync('src/warnmap.js', 'utf8').replace(/^import \{.*\} from '\.\/logic\.js';\n/m, '').replace(/^export /gm, '');
const alert = readFileSync('src/alert.js', 'utf8').replace(/^import \{.*\} from '\.\/(logic|warnmap)\.js';\n/gm, '').replace(/^export /gm, '');
const card = readFileSync('src/card.js', 'utf8').replace(/^import .* from '\.\/qrcode\.js';\n/, '').replace(/^import \{[\s\S]*?\} from '\.\/logic\.js';\n/, '').replace(/^import .* from '\.\/alert\.js';\n/m, '');
if (/^import /m.test(card + alert + map) || /^export /m.test(logic)) throw new Error('Unerwarteter import/export im Quelltext');

mkdirSync('dist', { recursive: true });
writeFileSync('dist/ha-news-card.js', `/* ha-news-card – erzeugt aus src/, nicht von Hand ändern */\n(() => {\n${qr}\n${logic}\n${map}\n${alert}\n${card}\n})();\n`);
console.log('dist/ha-news-card.js geschrieben');

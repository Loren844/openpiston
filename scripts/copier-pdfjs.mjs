// Copie les ressources de pdf.js (polices standard, CMaps, wasm, ICC) dans web/public/pdfjs
// pour que l'aperçu PDF fonctionne sans aucun accès réseau externe.
import { cpSync, existsSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';

const src = join(import.meta.dirname, '..', 'node_modules', 'pdfjs-dist');
const dest = join(import.meta.dirname, '..', 'web', 'public', 'pdfjs');
mkdirSync(dest, { recursive: true });
for (const d of ['cmaps', 'standard_fonts', 'wasm', 'iccs']) {
  if (existsSync(join(src, d))) cpSync(join(src, d), join(dest, d), { recursive: true });
}
console.log('pdf.js : ressources copiées dans web/public/pdfjs');

#!/usr/bin/env node
// Génère les CV et lettres FICTIFS du jeu d'exemple (exemple/depot/cv, exemple/depot/lettres) :
// un .pdf minimal (écrit à la main, sans dépendance) et, si demandé, un .tex équivalent.
// Usage : node scripts/generer-pdf-exemple.mjs
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

const RACINE = join(import.meta.dirname, '..', 'exemple', 'depot');
const BANDEAU = 'EXEMPLE - DONNÉES FICTIVES';

/** Codes WinAnsi des caractères hors Latin-1 utilisés dans les textes. */
const WINANSI = { '€': 0x80, '’': 0x92, '‘': 0x91, '“': 0x93, '”': 0x94, '–': 0x96, '—': 0x97, 'œ': 0x9c, 'Œ': 0x8c, '…': 0x85, '•': 0x95 };

function echapper(texte) {
  let s = '';
  for (const c of texte) {
    const code = WINANSI[c] ?? c.charCodeAt(0);
    if (c === '(' || c === ')' || c === '\\') s += '\\' + c;
    else if (code > 126 || code < 32) s += '\\' + code.toString(8).padStart(3, '0');
    else s += c;
  }
  return s;
}

function couper(ligne, max = 92) {
  if (ligne.length <= max) return [ligne];
  const mots = ligne.split(' ');
  const res = [];
  let cour = '';
  for (const m of mots) {
    if ((cour + ' ' + m).trim().length > max) {
      res.push(cour);
      cour = '  ' + m;
    } else cour = (cour + ' ' + m).trimStart();
  }
  if (cour) res.push(cour);
  return res;
}

/** PDF A4 : titre en gras, lignes en Helvetica 10,5 pt, plusieurs pages si besoin. */
function pdf(titre, lignes) {
  const toutes = lignes.flatMap((l) => couper(l));
  const parPage = 58;
  const pages = [];
  for (let i = 0; i < Math.max(1, toutes.length); i += parPage) pages.push(toutes.slice(i, i + parPage));

  const objets = [];
  const ajouter = (contenu) => objets.push(contenu) && objets.length;
  const catalogue = ajouter(null);
  const racinePages = ajouter(null);
  const police = ajouter('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>');
  const gras = ajouter('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>');
  const idsPages = [];
  pages.forEach((lignesPage, n) => {
    let flux = 'BT\n';
    flux += `/F2 8 Tf 0.75 0 0 rg 56 810 Td (${echapper(BANDEAU)}) Tj\n0 0 0 rg\n`;
    if (n === 0) flux += `/F2 16 Tf 0 -34 Td (${echapper(titre)}) Tj\n/F1 10.5 Tf 0 -26 Td\n`;
    else flux += `/F1 10.5 Tf 0 -30 Td\n`;
    for (const l of lignesPage) flux += `(${echapper(l)}) Tj 0 -13 Td\n`;
    flux += `ET\nBT /F1 8 Tf 0.4 0.4 0.4 rg 500 30 Td (${n + 1} / ${pages.length}) Tj ET\n`;
    const contenu = ajouter(`<< /Length ${Buffer.byteLength(flux, 'latin1')} >>\nstream\n${flux}endstream`);
    idsPages.push(
      ajouter(
        `<< /Type /Page /Parent ${racinePages} 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 ${police} 0 R /F2 ${gras} 0 R >> >> /Contents ${contenu} 0 R >>`,
      ),
    );
  });
  objets[catalogue - 1] = `<< /Type /Catalog /Pages ${racinePages} 0 R >>`;
  objets[racinePages - 1] = `<< /Type /Pages /Kids [${idsPages.map((i) => `${i} 0 R`).join(' ')}] /Count ${idsPages.length} >>`;

  let sortie = '%PDF-1.4\n%\xe2\xe3\xcf\xd3\n';
  const positions = [];
  objets.forEach((o, i) => {
    positions.push(Buffer.byteLength(sortie, 'latin1'));
    sortie += `${i + 1} 0 obj\n${o}\nendobj\n`;
  });
  const xref = Buffer.byteLength(sortie, 'latin1');
  sortie += `xref\n0 ${objets.length + 1}\n0000000000 65535 f \n`;
  for (const p of positions) sortie += `${String(p).padStart(10, '0')} 00000 n \n`;
  sortie += `trailer\n<< /Size ${objets.length + 1} /Root ${catalogue} 0 R /Info << /Title (${echapper(titre)}) /Producer (OpenPiston - exemple) >> >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(sortie, 'latin1');
}

function tex(titre, lignes) {
  const esc = (s) => s.replace(/([&%$#_{}])/g, '\\$1').replace(/€/g, '\\euro{}');
  return `% ${BANDEAU}
\\documentclass[11pt,a4paper]{article}
\\usepackage[utf8]{inputenc}
\\usepackage[T1]{fontenc}
\\usepackage[french]{babel}
\\usepackage[a4paper,margin=2cm]{geometry}
\\usepackage{eurosym}
\\usepackage{parskip}
\\pagestyle{empty}
\\begin{document}
{\\footnotesize\\textbf{${BANDEAU}}}

{\\Large\\textbf{${esc(titre)}}}

${lignes.map((l) => (l === '' ? '' : esc(l) + '\\\\')).join('\n')}
\\end{document}
`;
}

const CV_BASE = (accroche, competences) => [
  'Camille Exemple — camille@exemple.invalid — 06 00 00 00 00 — Paris',
  accroche,
  '',
  'COMPÉTENCES',
  competences,
  '',
  'EXPÉRIENCE',
  'Ingénieur·e logiciel embarqué, alternance — Entreprise Fictive SA (sept. 2024 – aujourd’hui)',
  '• Développement d’un outil Rust en ligne de commande pour générer des tests.',
  '• Mise en place de pipelines GitLab CI et bring-up sur Raspberry Pi.',
  'Stage robotique — Laboratoire Imaginaire (mai – août 2026)',
  '• Asservissement visuel d’un bras 4 axes, ROS 2, MoveIt 2.',
  '',
  'FORMATION',
  'Diplôme d’ingénieur systèmes embarqués — École Exemple (2024 – 2027)',
  '',
  'PROJETS',
  '• Émulateur CHIP-8 en Rust + SDL2.',
];

const LETTRE = (dest, objet, corps) => [
  'Camille Exemple',
  'camille@exemple.invalid',
  '',
  dest,
  '',
  `Objet : ${objet}`,
  '',
  'Madame, Monsieur,',
  '',
  ...corps,
  '',
  'Je vous prie d’agréer, Madame, Monsieur, mes salutations distinguées.',
  '',
  'Camille Exemple',
];

const LONG = Array.from({ length: 50 }, (_, i) => `Paragraphe de remplissage n° ${i + 1} pour tester l’affichage sur deux pages.`);

const DOCUMENTS = [
  {
    chemin: 'cv/2026-10-29_cortex-mobilite_ingenieur-logiciel-temps-reel',
    titre: 'CV — Ingénieur·e logiciel temps réel',
    lignes: CV_BASE('Ingénieur·e logiciel embarqué, Rust et C++ temps réel · CDI à Paris dès septembre 2027', 'Rust, C++, C, Python · ARM, FreeRTOS · GitLab CI, Docker'),
    tex: true,
  },
  {
    chemin: 'lettres/2026-10-29_cortex-mobilite_ingenieur-logiciel-temps-reel',
    titre: 'Lettre — Cortex Mobilité',
    lignes: LETTRE('Cortex Mobilité — Paris 13e', 'candidature au poste d’ingénieur logiciel temps réel – Rust/C++', [
      'Votre offre d’ingénieur logiciel temps réel a retenu toute mon attention : le développement Rust sur cible ARM',
      'correspond à ce que je pratique en alternance depuis 2024.',
      ...LONG,
    ]),
    tex: true,
  },
  {
    // Ancien nommage, volontairement : montre le rattachement approximatif (« à confirmer » ou sûr selon le score).
    chemin: 'cv/cv-avelor-systemes-embarques-2026-10-22',
    titre: 'CV — Ingénieur·e systèmes embarqués',
    lignes: CV_BASE('Ingénieur·e systèmes embarqués junior · CDI dès septembre 2027', 'C, Python · STM32, Zephyr · bancs de test'),
    tex: false,
  },
  {
    chemin: 'lettres/2026-10-22_avelor_ingenieur-systemes-embarques-junior',
    titre: 'Lettre — Avelor Aéronautique (exemple)',
    lignes: LETTRE('Avelor Aéronautique — Éragny', 'candidature au poste d’ingénieur systèmes embarqués junior', ['Lettre fictive pour tester le rattachement avec un nommage à tirets bas.']),
    tex: true,
  },
  {
    chemin: 'cv/2026-11-05_pixelune_software-engineer-low-level',
    titre: 'CV — Software Engineer, low-level',
    lignes: CV_BASE('Embedded / low-level software engineer · Paris · September 2027', 'C, C++, Rust · SIMD, emulation · Git'),
    tex: true,
  },
  {
    chemin: 'cv/2026-12-03_cortex-mobilite_ingenieur-logiciel-embarque-automobile',
    titre: 'CV — Ingénieur·e logiciel embarqué automobile',
    lignes: CV_BASE('Ingénieur·e logiciel embarqué automobile · CDI dès septembre 2027', 'C, Rust · SOME/IP, AUTOSAR (notions) · GitLab CI'),
    tex: true,
  },
  {
    chemin: 'lettres/2026-12-03_cortex-mobilite_ingenieur-logiciel-embarque-automobile',
    titre: 'Lettre — Cortex Mobilité (automobile)',
    lignes: LETTRE('Cortex Mobilité — Guyancourt', 'candidature au poste d’ingénieur logiciel embarqué automobile', ['Lettre fictive.']),
    tex: true,
  },
  {
    chemin: 'lettres/2026-11-30_globex_candidature-spontanee',
    titre: 'Lettre — Globex (non rattachée)',
    lignes: LETTRE('Globex', 'candidature spontanée', ['Aucune offre Globex dans le journal : ce document doit apparaître dans « non rattachés ».']),
    tex: false,
  },
  { chemin: 'cv/cv-fr-2026-10', titre: 'CV général', lignes: CV_BASE('CV général (non lié à une offre)', 'C, C++, Rust, Python'), tex: false },
  { chemin: 'lettres/_squelette-general', titre: 'Squelette de lettre', lignes: ['Modèle : ignoré par OpenPiston.'], tex: true },
];

for (const d of DOCUMENTS) {
  const base = join(RACINE, d.chemin);
  mkdirSync(dirname(base), { recursive: true });
  writeFileSync(base + '.pdf', pdf(d.titre, d.lignes));
  if (d.tex) writeFileSync(base + '.tex', tex(d.titre, d.lignes));
}
console.log(`${DOCUMENTS.length} documents fictifs écrits dans ${RACINE}`);

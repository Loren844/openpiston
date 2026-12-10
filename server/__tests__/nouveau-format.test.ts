// Convention du journal depuis le 2026-12-09 : colonne ID, colonne « Sources » (`Site : URL ; Site : URL`),
// colonne « Remarques », fichiers nommés exactement `<ID>.md|.tex|.pdf`.
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { GRANDS_GROUPES_PAR_DEFAUT } from '../parse/entreprises.ts';
import { construireJeu, type Lecteur } from '../parse/index.ts';
import { cleColonne } from '../parse/journal.ts';
import { extraireLiens } from '../parse/urls.ts';

const FIXTURE = join(import.meta.dirname, 'fixtures', 'nouveau-format');

function lecteurMemoire(fichiers: Record<string, string>, autres: string[] = []): Lecteur {
  return { lister: () => [...Object.keys(fichiers), ...autres], lire: (c) => fichiers[c] ?? null };
}

// Orbitane est fictive : ajoutée à la liste pour tester le badge « grand groupe » venant de la liste.
const GROUPES_FIXTURE = { grandsGroupes: [...GRANDS_GROUPES_PAR_DEFAUT, { nom: 'Orbitane', alias: [] }], ciblesPrioritaires: [] };

function lecteurReel(): Lecteur {
  const fichiers: Record<string, string> = {};
  for (const f of readdirSync(join(FIXTURE, 'offres'))) fichiers[`offres/${f}`] = readFileSync(join(FIXTURE, 'offres', f), 'utf8');
  const listing = readFileSync(join(FIXTURE, 'listing-cv-lettres.txt'), 'utf8').split('\n').filter(Boolean);
  return lecteurMemoire(fichiers, listing);
}

describe('colonnes du nouveau format', () => {
  it('reconnaît ID, Sources et Remarques', () => {
    expect(cleColonne('ID')).toBe('id');
    expect(cleColonne('Sources')).toBe('url');
    expect(cleColonne('Source')).toBe('source');
    expect(cleColonne('Remarques')).toBe('remarques');
  });

  it('lit « Site : URL ; Site : URL » avec le nom de chaque site', () => {
    expect(
      extraireLiens('Orbitane Carrières : https://carrieres.orbitane.example/fr/fr/apply?jobSeqNo=X ; Welcome to the Jungle : https://www.welcometothejungle.com/fr/a'),
    ).toEqual([
      { site: 'Orbitane Carrières', url: 'https://carrieres.orbitane.example/fr/fr/apply?jobSeqNo=X' },
      { site: 'Welcome to the Jungle', url: 'https://www.welcometothejungle.com/fr/a' },
    ]);
  });

  it('accepte aussi les liens Markdown et les URL sans libellé', () => {
    expect(extraireLiens('[LinkedIn](https://linkedin.com/jobs/view/1) ; https://a.fr/x')).toEqual([
      { site: 'LinkedIn', url: 'https://linkedin.com/jobs/view/1' },
      { site: null, url: 'https://a.fr/x' },
    ]);
  });
});

describe('journal fictif, nouveau format', () => {
  const jeu = construireJeu(lecteurReel(), GROUPES_FIXTURE);
  const parId = (id: string) => jeu.offres.find((o) => o.id === id)!;
  const nom = (id?: string) => jeu.documents.find((d) => d.id === id)?.nom;

  it('lit 4 offres envoyées et 6 écartées, sans avertissement', () => {
    expect(jeu.offres.filter((o) => o.provenance === 'envoyee')).toHaveLength(4);
    expect(jeu.offres.filter((o) => o.provenance === 'ecartee')).toHaveLength(6);
    expect(jeu.avertissements).toEqual([]);
  });

  it('utilise l’ID du journal comme identifiant', () => {
    expect(jeu.offres.filter((o) => o.provenance === 'envoyee').map((o) => o.id).sort()).toEqual([
      '2026-12-08_motrice-automobile_ingenieur-electronique-software-freinage',
      '2026-12-08_orbitane_ingenieur-servomecanismes',
      '2026-12-08_orbitane_integrateur-logiciel-temps-reel',
      '2026-12-08_simulys_ingenieur-rd-logiciel-cpp-simulation-ia',
    ]);
  });

  it('liste toutes les sources avec le nom écrit dans le journal, la principale en premier', () => {
    const orbitane = parId('2026-12-08_orbitane_integrateur-logiciel-temps-reel');
    expect(orbitane.sources.map((s) => s.site)).toEqual(['Orbitane Careers', 'Welcome to the Jungle']);
    const ds = parId('2026-12-08_simulys_ingenieur-rd-logiciel-cpp-simulation-ia');
    expect(ds.sources.map((s) => s.site)).toEqual(['Simulys Careers', 'LinkedIn']);
  });

  it('rattache la fiche, le CV et la lettre par l’ID exact', () => {
    const orbitane = parId('2026-12-08_orbitane_integrateur-logiciel-temps-reel');
    expect(orbitane.fiche?.chemin).toBe('offres/2026-12-08_orbitane_integrateur-logiciel-temps-reel.md');
    expect(nom(orbitane.cv?.documentId)).toBe('2026-12-08_orbitane_integrateur-logiciel-temps-reel');
    expect(orbitane.cv).toMatchObject({ confiance: 'auto', score: 1 });
    expect(jeu.documents.find((d) => d.id === orbitane.lettre?.documentId)?.dossier).toBe('lettres');
    expect(orbitane.lettre).toMatchObject({ confiance: 'auto', score: 1 });
    expect(jeu.documentsNonRattaches).toEqual([]);
  });

  it('n’attribue aucun document à l’autre offre Orbitane', () => {
    const servo = parId('2026-12-08_orbitane_ingenieur-servomecanismes');
    expect(servo.cv).toBeNull();
    expect(servo.lettre).toBeNull();
  });

  it('lit les remarques et en tire l’expérience écrite (contradiction Simulys)', () => {
    const ds = parId('2026-12-08_simulys_ingenieur-rd-logiciel-cpp-simulation-ia');
    expect(ds.remarques).toMatch(/^Contradiction dans l'annonce/);
    expect(ds.experience).toMatchObject({ niveau: 'alerte', annees: 4, origine: 'remarques' });
    expect(ds.experience.extrait).toMatch(/4 to 5 years.*première expérience/);
    expect(ds.publieeBrut).toBe('2026-11-15 (republiée sur LinkedIn le 2026-12-07)');
    expect(ds.publiee).toBe('2026-11-15');
  });

  it('garde les écartées avec leur source nommée', () => {
    const bellatel = jeu.offres.find((o) => o.entreprise?.startsWith('Bellatel'))!;
    expect(bellatel.sources.map((s) => s.site)).toEqual(['LinkedIn']);
    expect(bellatel).toMatchObject({ statut: 'ecartee', idDepot: null });
  });
});

describe('ID en double', () => {
  it('fusionne deux lignes au même ID et le signale', () => {
    const md = [
      '| ID | Date digest | Poste | Entreprise | Sources |',
      '|---|---|---|---|---|',
      '| 2026-12-01_acme_dev | 2026-12-01 | Dev | ACME | LinkedIn : https://www.linkedin.com/jobs/view/111111111 |',
      '| 2026-12-01_acme_dev | 2026-12-08 | Dev | ACME | Indeed : https://fr.indeed.com/viewjob?jk=abc |',
    ].join('\n');
    const jeu = construireJeu(lecteurMemoire({ 'offres/envoyees.md': md }), { grandsGroupes: [], ciblesPrioritaires: [] });
    expect(jeu.offres).toHaveLength(1);
    expect(jeu.offres[0].sources.map((s) => s.site)).toEqual(['LinkedIn', 'Indeed']);
    expect(jeu.avertissements[0].message).toMatch(/Même ID/);
  });
});

import { describe, expect, it } from 'vitest';
import { decider, ecrireBrouillon, effacerBrouillon, lireBrouillon } from './brouillon';
import { differences, surlignage } from './diff';

const lignes = (n: number, f = (i: number) => `ligne ${i}`) => Array.from({ length: n }, (_, i) => f(i + 1)).join('\n');

describe('differences', () => {
  it('identique', () => {
    const r = differences('a\nb', 'a\nb');
    expect(r).toMatchObject({ identique: true, ajouts: 0, suppressions: 0, blocs: [] });
  });

  it('une ligne modifiée au milieu : suppression puis ajout, avec 3 lignes de contexte', () => {
    const avant = lignes(20);
    const apres = avant.replace('ligne 10', 'ligne dix');
    const r = differences(avant, apres);
    expect(r).toMatchObject({ ajouts: 1, suppressions: 1, identique: false, masqueesApres: 7 });
    expect(r.blocs).toHaveLength(1);
    expect(r.blocs[0].masqueesAvant).toBe(6);
    expect(r.blocs[0].lignes.map((l) => [l.type, l.avant, l.apres])).toEqual([
      ['egal', 7, 7],
      ['egal', 8, 8],
      ['egal', 9, 9],
      ['suppression', 10, null],
      ['ajout', null, 10],
      ['egal', 11, 11],
      ['egal', 12, 12],
      ['egal', 13, 13],
    ]);
    expect(r.blocs[0].lignes[3].surligne).toEqual([6, 8]);
    expect(r.blocs[0].lignes[4].surligne).toEqual([6, 9]);
  });

  it('ajouts et suppressions éloignés : deux blocs ; numéros de ligne décalés', () => {
    const avant = lignes(30);
    const apres = ['nouvelle 0', ...avant.split('\n').filter((l) => l !== 'ligne 25')].join('\n');
    const r = differences(avant, apres);
    expect(r.blocs).toHaveLength(2);
    expect(r.blocs[0].lignes[0]).toMatchObject({ type: 'ajout', texte: 'nouvelle 0', apres: 1 });
    const sup = r.blocs[1].lignes.find((l) => l.type === 'suppression')!;
    expect(sup).toMatchObject({ texte: 'ligne 25', avant: 25 });
    const apresSup = r.blocs[1].lignes[r.blocs[1].lignes.indexOf(sup) + 1];
    expect(apresSup).toMatchObject({ type: 'egal', avant: 26, apres: 26 });
  });

  it('fichier vide ↔ contenu', () => {
    expect(differences('', 'a\nb')).toMatchObject({ ajouts: 2, suppressions: 0 });
    expect(differences('a\nb', '')).toMatchObject({ ajouts: 0, suppressions: 2 });
  });

  it('ignore la différence CRLF / LF', () => {
    expect(differences('a\r\nb', 'a\nb').identique).toBe(true);
  });

  it('reste rapide sur un gros fichier entièrement différent', () => {
    const debut = performance.now();
    const r = differences(lignes(3000), lignes(3000, (i) => `autre ${i}`));
    expect(r.ajouts).toBe(3000);
    expect(performance.now() - debut).toBeLessThan(2000);
  });

  it('surlignage : partie différente seulement', () => {
    expect(surlignage('Paris, 9 décembre 2026', 'Paris, 10 décembre 2026')).toEqual([
      [7, 8],
      [7, 9],
    ]);
  });
});

describe('brouillon', () => {
  const memoire = () => {
    const m = new Map<string, string>();
    return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) } as unknown as Storage;
  };

  it('écrit, relit et efface', () => {
    const s = memoire();
    ecrireBrouillon('cv/a.tex', { source: 'x', base: 'h1', date: '2026-12-09T10:00:00Z' }, s);
    expect(lireBrouillon('cv/a.tex', s)).toEqual({ source: 'x', base: 'h1', date: '2026-12-09T10:00:00Z' });
    expect(lireBrouillon('cv/b.tex', s)).toBeNull();
    effacerBrouillon('cv/a.tex', s);
    expect(lireBrouillon('cv/a.tex', s)).toBeNull();
  });

  it('reprend un brouillon gardé sous l’ancien nom (« Veille »), puis le range sous le nouveau', () => {
    const s = memoire();
    s.setItem('veille:brouillon:cv/a.tex', JSON.stringify({ source: 'ancien', base: 'h1', date: 'd' }));
    expect(lireBrouillon('cv/a.tex', s)).toEqual({ source: 'ancien', base: 'h1', date: 'd' });
    ecrireBrouillon('cv/a.tex', { source: 'nouveau', base: 'h1', date: 'd2' }, s);
    expect(s.getItem('veille:brouillon:cv/a.tex')).toBeNull();
    expect(lireBrouillon('cv/a.tex', s)?.source).toBe('nouveau');
  });

  it('ignore un brouillon abîmé', () => {
    const s = memoire();
    s.setItem('openpiston:brouillon:cv/a.tex', '{pas du json');
    expect(lireBrouillon('cv/a.tex', s)).toBeNull();
    s.setItem('openpiston:brouillon:cv/a.tex', '{"source":1}');
    expect(lireBrouillon('cv/a.tex', s)).toBeNull();
  });

  it('décide : rien, reprise directe, ou conflit si le fichier a changé', () => {
    const b = { source: 'modifié', base: 'h1', date: 'd' };
    expect(decider(null, 'orig', 'h1')).toEqual({ type: 'aucun' });
    expect(decider({ ...b, source: 'orig' }, 'orig', 'h1')).toEqual({ type: 'aucun' });
    expect(decider(b, 'orig', 'h1')).toEqual({ type: 'reprendre', brouillon: b });
    expect(decider(b, 'orig changé', 'h2')).toEqual({ type: 'conflit', brouillon: b });
  });
});

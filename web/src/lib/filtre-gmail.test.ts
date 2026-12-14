import { describe, expect, it } from 'vitest';
import type { Contact, FicheEntreprise, MailResolu, Offre } from '@shared/types';
import { criteresDe, domainesSuivis, xmlFiltresGmail } from './filtre-gmail';

const offre = (id: string, entreprise: string, statut = 'candidature_faite') => ({ id, entreprise, statut }) as unknown as Offre;
const fiche = (nom: string, site: string | null) => ({ nom, site }) as unknown as FicheEntreprise;
const contact = (entreprise: string, email: string) => ({ entreprise, email }) as unknown as Contact;
const mail = (offreId: string, expediteurEmail: string, confiance: 'auto' | 'suggestion' | 'manuel') =>
  ({ expediteurEmail, rattachement: { offreId, confiance, raison: '' } }) as unknown as MailResolu;

describe('domainesSuivis', () => {
  const offres = [offre('o1', 'Cortex Mobilité SAS'), offre('o2', 'Voltane'), offre('o3', 'Brisebois', 'ecartee')];

  it('ne retient que des domaines prouvés : site, contact, message rattaché', () => {
    const r = domainesSuivis(
      offres,
      [fiche('Cortex Mobilité', 'https://www.cortex-mobilite.fr/carrieres'), fiche('Brisebois', 'https://brisebois.com')],
      [contact('Voltane', 'jeanne@rh.voltane.io'), contact('Voltane', 'perso@gmail.com')],
      [mail('o2', 'no-reply@voltane.io', 'manuel'), mail('o1', 'x@autre.fr', 'suggestion')],
    );
    expect(r.map((d) => d.domaine)).toEqual(['cortex-mobilite.fr', 'voltane.io']);
    expect(r[1]!.origines).toEqual(['contact', 'message']);
  });

  it('écarte les webmails, les plateformes de recrutement et les offres écartées', () => {
    const r = domainesSuivis(offres, [fiche('Brisebois', 'https://brisebois.com')], [contact('Voltane', 'x@myworkday.com')], []);
    expect(r).toEqual([]);
  });
});

describe('xmlFiltresGmail', () => {
  it('produit un filtre pour l’alias et un par groupe de domaines, avec le libellé échappé', () => {
    const xml = xmlFiltresGmail({ alias: 'moi+candidatures@gmail.com', domaines: ['a.fr', 'b.com'], libelle: "Emploi & co'", maintenant: new Date('2026-12-14T10:00:00Z') });
    expect(xml).toContain("<apps:property name='to' value='moi+candidatures@gmail.com'/>");
    expect(xml).toContain("<apps:property name='from' value='a.fr OR b.com'/>");
    expect(xml).toContain("value='Emploi &amp; co&apos;'");
    expect(xml.match(/<entry>/g)).toHaveLength(2);
  });

  it('découpe les longues listes de domaines', () => {
    const domaines = Array.from({ length: 100 }, (_, i) => `entreprise-${i}.com`);
    const c = criteresDe(domaines);
    expect(c.length).toBeGreaterThan(1);
    expect(c.every((x) => x.length <= 900)).toBe(true);
    expect(c.join(' OR ').split(' OR ')).toEqual(domaines);
  });
});

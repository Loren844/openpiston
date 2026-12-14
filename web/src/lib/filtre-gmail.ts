// Filtre Gmail généré (v7) : un fichier de filtres à importer dans Gmail, qui pose le libellé lu par OpenPiston
// sur les e-mails envoyés à l'alias +candidatures et sur ceux des entreprises suivies. Rien n'est deviné : un
// domaine n'est proposé que s'il vient du site d'une fiche entreprise, de l'e-mail d'un contact ou d'un message
// déjà rattaché à une offre. OpenPiston ne touche pas à Gmail : c'est vous qui importez le fichier.
import { cleEntreprise } from '@shared/entreprises';
import { extraireDomaineSignificatif, extraireHoteUrl } from '@shared/domaines';
import type { Contact, FicheEntreprise, MailResolu, Offre } from '@shared/types';

export type OrigineDomaine = 'site' | 'contact' | 'message';

export type DomaineSuivi = {
  /** Domaine enregistrable, ex. `thalesgroup.com`. */
  domaine: string;
  /** Entreprises concernées (noms tels qu'écrits dans les offres ou les fiches). */
  entreprises: string[];
  origines: OrigineDomaine[];
};

/**
 * Plateformes de recrutement dont les e-mails concernent presque toujours une candidature (accusés de réception,
 * invitations). Proposées en option : elles servent beaucoup d'entreprises à la fois.
 */
export const PLATEFORMES_RECRUTEMENT = [
  'myworkday.com',
  'greenhouse.io',
  'greenhouse-mail.io',
  'lever.co',
  'smartrecruiters.com',
  'ashbyhq.com',
  'teamtailor.com',
  'recruitee.com',
  'workablemail.com',
  'taleo.net',
  'icims.com',
  'jobvite.com',
  'successfactors.com',
];

/** Domaines des entreprises suivies (offres non écartées), avec leur provenance. */
export function domainesSuivis(offres: Offre[], fiches: FicheEntreprise[], contacts: Contact[], mails: MailResolu[]): DomaineSuivi[] {
  const suivies = new Map<string, string>(); // clé entreprise → nom
  const offresParId = new Map<string, Offre>();
  for (const o of offres) {
    offresParId.set(o.id, o);
    if (o.statut === 'ecartee' || !o.entreprise) continue;
    const cle = cleEntreprise(o.entreprise);
    if (cle && !suivies.has(cle)) suivies.set(cle, o.entreprise);
  }
  const res = new Map<string, DomaineSuivi>();
  const ajouter = (emailOuHote: string | null, entreprise: string, origine: OrigineDomaine) => {
    if (!emailOuHote) return;
    const d = extraireDomaineSignificatif(emailOuHote);
    if (!d) return;
    let e = res.get(d.complet);
    if (!e) res.set(d.complet, (e = { domaine: d.complet, entreprises: [], origines: [] }));
    if (!e.entreprises.includes(entreprise)) e.entreprises.push(entreprise);
    if (!e.origines.includes(origine)) e.origines.push(origine);
  };
  for (const f of fiches) {
    const cle = cleEntreprise(f.nom);
    if (suivies.has(cle)) ajouter(extraireHoteUrl(f.site), suivies.get(cle)!, 'site');
  }
  for (const c of contacts) {
    const cle = c.entreprise ? cleEntreprise(c.entreprise) : '';
    if (cle && suivies.has(cle)) ajouter(c.email, suivies.get(cle)!, 'contact');
  }
  for (const m of mails) {
    const r = m.rattachement;
    if (!r || r.confiance === 'suggestion') continue;
    const o = offresParId.get(r.offreId);
    if (o?.entreprise && o.statut !== 'ecartee') ajouter(m.expediteurEmail, o.entreprise, 'message');
  }
  return [...res.values()].sort((a, b) => a.entreprises[0]!.localeCompare(b.entreprises[0]!, 'fr') || a.domaine.localeCompare(b.domaine));
}

const echapperXml = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/'/g, '&apos;').replace(/"/g, '&quot;');

/** Regroupe des domaines en critères « a OR b OR … » d'au plus `max` caractères (Gmail limite la taille d'un filtre). */
export function criteresDe(domaines: string[], max = 900): string[] {
  const res: string[] = [];
  let courant: string[] = [];
  for (const d of domaines) {
    if (courant.length && [...courant, d].join(' OR ').length > max) {
      res.push(courant.join(' OR '));
      courant = [];
    }
    courant.push(d);
  }
  if (courant.length) res.push(courant.join(' OR '));
  return res;
}

/**
 * Fichier de filtres au format d'import de Gmail (*Paramètres → Filtres et adresses bloquées → Importer des
 * filtres*). Un filtre pour l'alias, puis un par groupe de domaines ; chacun pose seulement le libellé.
 */
export function xmlFiltresGmail({ alias, domaines, libelle, maintenant = new Date() }: { alias: string | null; domaines: string[]; libelle: string; maintenant?: Date }): string {
  const date = maintenant.toISOString().replace(/\.\d{3}Z$/, 'Z');
  const base = maintenant.getTime();
  const filtres: [string, string][] = [];
  if (alias) filtres.push(['to', alias]);
  for (const c of criteresDe(domaines)) filtres.push(['from', c]);
  const entrees = filtres.map(
    ([champ, valeur], i) => `  <entry>
    <category term='filter'></category>
    <title>Mail Filter</title>
    <id>tag:mail.google.com,2008:filter:${base + i}</id>
    <updated>${date}</updated>
    <content></content>
    <apps:property name='${champ}' value='${echapperXml(valeur)}'/>
    <apps:property name='label' value='${echapperXml(libelle)}'/>
  </entry>`,
  );
  return `<?xml version='1.0' encoding='UTF-8'?>
<feed xmlns='http://www.w3.org/2005/Atom' xmlns:apps='http://schemas.google.com/apps/2006'>
  <title>Mail Filters</title>
  <id>tag:mail.google.com,2008:filters:${base}</id>
  <updated>${date}</updated>
${entrees.join('\n')}
</feed>
`;
}

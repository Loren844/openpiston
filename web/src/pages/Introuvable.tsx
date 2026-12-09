import { SearchX } from 'lucide-react';
import { Link } from 'react-router-dom';
import { EtatVide } from '@/components/etat-vide';

export function PageIntrouvable() {
  return (
    <EtatVide icone={SearchX} titre="Page introuvable" action={<Link className="text-sm text-accent hover:underline" to="/">Retour à la vue d’ensemble</Link>}>
      Cette adresse ne correspond à aucune page de OpenPiston.
    </EtatVide>
  );
}

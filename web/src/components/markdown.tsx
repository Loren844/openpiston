import ReactMarkdown from 'react-markdown';
import remarkBreaks from 'remark-breaks';
import remarkGfm from 'remark-gfm';
import { cn } from '@/lib/utils';

/**
 * Rendu Markdown sûr (pas de HTML brut). Les liens s'ouvrent dans un nouvel onglet.
 * `sautsDeLigne` : chaque retour à la ligne compte (texte d'annonce copié tel quel).
 */
export function Markdown({ texte, className, sautsDeLigne = false }: { texte: string; className?: string; sautsDeLigne?: boolean }) {
  return (
    <div className={cn('prose-openpiston', className)}>
      <ReactMarkdown
        remarkPlugins={sautsDeLigne ? [remarkGfm, remarkBreaks] : [remarkGfm]}
        components={{
          a: ({ href, children }) => (
            <a href={href} target="_blank" rel="noopener noreferrer">
              {children}
            </a>
          ),
          img: ({ alt }) => <span className="text-subtle">[image : {alt}]</span>,
        }}
      >
        {texte}
      </ReactMarkdown>
    </div>
  );
}

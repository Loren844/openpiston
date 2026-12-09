// Éditeur de code LaTeX ou Markdown (CodeMirror 6, servi en local). Couleurs tirées des variables CSS du thème :
// clair et sombre sans configuration. Ctrl/Cmd + S ou Ctrl/Cmd + Entrée : compiler (LaTeX) ou enregistrer (Markdown).
import { defaultKeymap, history, historyKeymap, indentWithTab } from '@codemirror/commands';
import { bracketMatching, HighlightStyle, indentOnInput, StreamLanguage, syntaxHighlighting, type StreamParser } from '@codemirror/language';
import { stex } from '@codemirror/legacy-modes/mode/stex';
import { lintGutter, setDiagnostics, type Diagnostic } from '@codemirror/lint';
import { highlightSelectionMatches, search, searchKeymap } from '@codemirror/search';
import { EditorState } from '@codemirror/state';
import {
  drawSelection,
  EditorView,
  highlightActiveLine,
  highlightActiveLineGutter,
  highlightSpecialChars,
  keymap,
  lineNumbers,
} from '@codemirror/view';
import { tags as t } from '@lezer/highlight';
import { forwardRef, useEffect, useImperativeHandle, useRef } from 'react';
import type { MessageLatex } from '@shared/types';

export interface PoigneeEditeur {
  allerA(ligne: number): void;
  remplacer(texte: string): void;
  focus(): void;
}

interface Props {
  valeurInitiale: string;
  onChange(valeur: string): void;
  onCompiler(): void;
  /** Erreurs et avertissements de la dernière compilation (lignes du fichier édité). */
  erreurs: MessageLatex[];
  avertissements: MessageLatex[];
  libelle: string;
  langage?: 'latex' | 'markdown';
}

/** Coloration Markdown minimale (titres, listes, gras, code, liens) : assez pour profil.md. */
const markdownSimple: StreamParser<{ code: boolean }> = {
  name: 'markdown',
  startState: () => ({ code: false }),
  token(stream, etat) {
    if (stream.sol() && stream.match(/^\s*```/)) {
      etat.code = !etat.code;
      stream.skipToEnd();
      return 'comment';
    }
    if (etat.code) {
      stream.skipToEnd();
      return 'string';
    }
    if (stream.sol()) {
      if (stream.match(/^#{1,6}\s.*/)) return 'heading';
      if (stream.match(/^\s*([-*+]|\d+\.)\s/)) return 'keyword';
      if (stream.match(/^>\s?/)) return 'comment';
    }
    if (stream.match(/^\*\*[^*]+\*\*/)) return 'strong';
    if (stream.match(/^`[^`]+`/)) return 'string';
    if (stream.match(/^\[[^\]]*\]\([^)]*\)/) || stream.match(/^https?:\/\/[^\s)]+/)) return 'link';
    if (!stream.eatWhile(/[^*`[h]/)) stream.next();
    return null;
  },
};

const theme = EditorView.theme({
  '&': { height: '100%', fontSize: '13px', backgroundColor: 'var(--surface)', color: 'var(--foreground)' },
  '&.cm-focused': { outline: 'none' },
  '.cm-scroller': { fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace', lineHeight: '1.6' },
  '.cm-content': { caretColor: 'var(--foreground)', paddingBlock: '8px' },
  '.cm-cursor, .cm-dropCursor': { borderLeftColor: 'var(--foreground)' },
  '&.cm-focused .cm-selectionBackground, .cm-selectionBackground, .cm-content ::selection': { backgroundColor: 'var(--accent-soft) !important' },
  '.cm-activeLine': { backgroundColor: 'color-mix(in srgb, var(--surface-2) 60%, transparent)' },
  '.cm-gutters': { backgroundColor: 'var(--surface)', color: 'var(--subtle)', borderRight: '1px solid var(--border)' },
  '.cm-activeLineGutter': { backgroundColor: 'var(--surface-2)', color: 'var(--foreground)' },
  '.cm-matchingBracket': { backgroundColor: 'var(--accent-soft)', outline: '1px solid var(--ring)' },
  '.cm-searchMatch': { backgroundColor: 'var(--warning-bg)', outline: '1px solid var(--warning-fg)' },
  '.cm-selectionMatch': { backgroundColor: 'var(--surface-2)' },
  '.cm-panels': { backgroundColor: 'var(--surface-2)', color: 'var(--foreground)', borderColor: 'var(--border)' },
  '.cm-panel.cm-search input, .cm-panel.cm-search button': { fontSize: '12px' },
  '.cm-textfield': { backgroundColor: 'var(--surface)', border: '1px solid var(--border)', borderRadius: '4px', color: 'var(--foreground)' },
  '.cm-button': { backgroundImage: 'none', backgroundColor: 'var(--surface)', border: '1px solid var(--border)', borderRadius: '4px', color: 'var(--foreground)' },
  '.cm-tooltip': { backgroundColor: 'var(--surface)', border: '1px solid var(--border)', color: 'var(--foreground)' },
  '.cm-diagnostic-error': { borderLeftColor: 'var(--danger-fg)' },
  '.cm-diagnostic-warning': { borderLeftColor: 'var(--warning-fg)' },
  '.cm-lintRange-error': { backgroundImage: 'none', textDecoration: 'underline wavy var(--danger-fg)' },
  '.cm-lintRange-warning': { backgroundImage: 'none', textDecoration: 'underline dotted var(--warning-fg)' },
  '.cm-ligne-erreur': { backgroundColor: 'color-mix(in srgb, var(--danger-bg) 70%, transparent)' },
});

const couleurs = HighlightStyle.define([
  { tag: [t.keyword, t.tagName], color: 'var(--accent)' }, // \commande
  { tag: [t.bracket], color: 'var(--subtle)' },
  { tag: [t.comment], color: 'var(--subtle)', fontStyle: 'italic' },
  { tag: [t.atom, t.string, t.special(t.string)], color: 'var(--ok-fg)' }, // maths, arguments
  { tag: [t.number], color: 'var(--warning-fg)' },
  { tag: [t.variableName, t.meta], color: 'var(--chart-2)' }, // environnements
  { tag: [t.invalid], color: 'var(--danger-fg)' },
  { tag: [t.heading], color: 'var(--foreground)', fontWeight: '600' },
  { tag: [t.strong], fontWeight: '600' },
  { tag: [t.link], color: 'var(--accent)', textDecoration: 'underline' },
]);

/** Textes de la recherche de CodeMirror, en français. */
const phrases = EditorState.phrases.of({
  Find: 'Rechercher',
  Replace: 'Remplacer',
  next: 'suivant',
  previous: 'précédent',
  all: 'tout',
  'match case': 'respecter la casse',
  'by word': 'mot entier',
  regexp: 'expression régulière',
  replace: 'remplacer',
  'replace all': 'tout remplacer',
  close: 'fermer',
  'current match': 'résultat courant',
  'on line': 'à la ligne',
  'replaced $ matches': '$ remplacements',
  'Go to line': 'Aller à la ligne',
  go: 'aller',
  Diagnostics: 'Problèmes',
  'No diagnostics': 'Aucun problème',
});

function diagnostics(view: EditorView, erreurs: MessageLatex[], avertissements: MessageLatex[]): Diagnostic[] {
  const doc = view.state.doc;
  const res: Diagnostic[] = [];
  const ajouter = (m: MessageLatex, severity: 'error' | 'warning') => {
    if (m.fichier !== null || m.ligne === null || m.ligne < 1 || m.ligne > doc.lines) return;
    const ligne = doc.line(m.ligne);
    res.push({ from: ligne.from, to: Math.max(ligne.from, ligne.to), severity, message: m.message, source: 'pdflatex' });
  };
  erreurs.forEach((m) => ajouter(m, 'error'));
  avertissements.forEach((m) => ajouter(m, 'warning'));
  return res;
}

export const EditeurTex = forwardRef<PoigneeEditeur, Props>(function EditeurTex({ valeurInitiale, onChange, onCompiler, erreurs, avertissements, libelle, langage = 'latex' }, ref) {
  const hote = useRef<HTMLDivElement>(null);
  const vue = useRef<EditorView | null>(null);
  const rappels = useRef({ onChange, onCompiler });
  rappels.current = { onChange, onCompiler };

  useEffect(() => {
    const compiler = () => {
      rappels.current.onCompiler();
      return true;
    };
    const v = new EditorView({
      parent: hote.current!,
      state: EditorState.create({
        doc: valeurInitiale,
        extensions: [
          lineNumbers(),
          highlightActiveLineGutter(),
          highlightSpecialChars(),
          history(),
          drawSelection(),
          indentOnInput(),
          bracketMatching(),
          highlightActiveLine(),
          highlightSelectionMatches(),
          search({ top: true }),
          lintGutter(),
          EditorView.lineWrapping,
          StreamLanguage.define<unknown>(langage === 'markdown' ? (markdownSimple as StreamParser<unknown>) : stex),
          syntaxHighlighting(couleurs),
          theme,
          phrases,
          EditorView.contentAttributes.of({ 'aria-label': libelle, spellcheck: langage === 'markdown' ? 'true' : 'false', autocorrect: 'off', autocapitalize: 'off', lang: 'fr' }),
          keymap.of([{ key: 'Mod-s', run: compiler, preventDefault: true }, { key: 'Mod-Enter', run: compiler }, ...defaultKeymap, ...historyKeymap, ...searchKeymap, indentWithTab]),
          EditorView.updateListener.of((u) => {
            if (u.docChanged) rappels.current.onChange(u.state.doc.toString());
          }),
        ],
      }),
    });
    vue.current = v;
    return () => {
      v.destroy();
      vue.current = null;
    };
    // L'éditeur est créé une fois ; le contenu évolue ensuite dans CodeMirror (voir `remplacer`).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const v = vue.current;
    if (v) v.dispatch(setDiagnostics(v.state, diagnostics(v, erreurs, avertissements)));
  }, [erreurs, avertissements]);

  useImperativeHandle(
    ref,
    () => ({
      allerA(ligne: number) {
        const v = vue.current;
        if (!v) return;
        const l = v.state.doc.line(Math.min(Math.max(1, ligne), v.state.doc.lines));
        v.dispatch({ selection: { anchor: l.from, head: l.to }, effects: EditorView.scrollIntoView(l.from, { y: 'center' }) });
        v.focus();
      },
      remplacer(texte: string) {
        const v = vue.current;
        if (v) v.dispatch({ changes: { from: 0, to: v.state.doc.length, insert: texte } });
      },
      focus() {
        vue.current?.focus();
      },
    }),
    [],
  );

  return <div ref={hote} className="h-full min-h-0 overflow-hidden" />;
});

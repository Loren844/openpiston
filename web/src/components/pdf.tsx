// Aperçu PDF avec pdf.js servi en local (aucun CDN). Rend chaque page dans un <canvas>,
// à la largeur du conteneur. Fonctionne aussi sur iPhone, contrairement à une <iframe>.
import { Download, FileX2, Minus, Plus } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import { Bouton } from './ui/button';
import { Squelette } from './ui/skeleton';

let pdfjsPromesse: Promise<typeof import('pdfjs-dist')> | null = null;
function chargerPdfjs() {
  pdfjsPromesse ??= Promise.all([import('pdfjs-dist'), import('pdfjs-dist/build/pdf.worker.min.mjs?url')]).then(([pdfjs, worker]) => {
    pdfjs.GlobalWorkerOptions.workerSrc = worker.default;
    return pdfjs;
  });
  return pdfjsPromesse;
}

function Page({ doc, numero, largeur }: { doc: PDFDocumentProxy; numero: number; largeur: number }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    let annule = false;
    let tache: { cancel(): void; promise: Promise<void> } | null = null;
    void doc.getPage(numero).then((page) => {
      if (annule || !canvas.current || largeur <= 0) return;
      const base = page.getViewport({ scale: 1 });
      const echelle = largeur / base.width;
      const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
      const vue = page.getViewport({ scale: echelle * dpr });
      const c = canvas.current;
      c.width = Math.floor(vue.width);
      c.height = Math.floor(vue.height);
      c.style.width = `${Math.floor(vue.width / dpr)}px`;
      c.style.height = `${Math.floor(vue.height / dpr)}px`;
      tache = page.render({ canvas: c, viewport: vue });
      tache.promise.catch(() => {});
    });
    return () => {
      annule = true;
      tache?.cancel();
    };
  }, [doc, numero, largeur]);
  return <canvas ref={canvas} role="img" aria-label={`Page ${numero}`} className="mx-auto block rounded-sm bg-white shadow-sm ring-1 ring-black/5" />;
}

export function VisionneusePdf({ url, titre, hauteur = 'auto' }: { url: string; titre: string; hauteur?: string }) {
  const conteneur = useRef<HTMLDivElement>(null);
  const [doc, setDoc] = useState<PDFDocumentProxy | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  const [largeurDispo, setLargeurDispo] = useState(0);
  const [zoom, setZoom] = useState(1);

  useEffect(() => {
    let detruit = false;
    let tache: { destroy(): Promise<void> } | null = null;
    setDoc(null);
    setErreur(null);
    chargerPdfjs()
      .then((pdfjs) => {
        if (detruit) return null;
        const t = pdfjs.getDocument({
          url,
          withCredentials: true,
          cMapUrl: '/pdfjs/cmaps/',
          cMapPacked: true,
          standardFontDataUrl: '/pdfjs/standard_fonts/',
          wasmUrl: '/pdfjs/wasm/',
          iccUrl: '/pdfjs/iccs/',
        });
        tache = t;
        return t.promise;
      })
      .then((d) => {
        if (d && !detruit) setDoc(d);
      })
      .catch((e: Error) => !detruit && setErreur(e?.message || 'PDF illisible'));
    return () => {
      detruit = true;
      void tache?.destroy();
    };
  }, [url]);

  useEffect(() => {
    const el = conteneur.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setLargeurDispo(Math.floor(e.contentRect.width)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const largeur = Math.max(200, Math.floor((largeurDispo - 2) * zoom));

  return (
    <figure className="flex min-h-0 min-w-0 flex-1 flex-col" aria-label={titre}>
      <figcaption className="flex items-center justify-between gap-2 border-b border-border px-3 py-2">
        <span className="min-w-0 truncate text-[13px] font-medium" title={titre}>
          {titre}
          {doc && <span className="ml-2 font-normal text-subtle">{doc.numPages} p.</span>}
        </span>
        <span className="flex shrink-0 items-center gap-0.5">
          <Bouton variante="fantome" taille="iconePetit" aria-label="Dézoomer" onClick={() => setZoom((z) => Math.max(0.5, z - 0.25))} disabled={zoom <= 0.5}>
            <Minus />
          </Bouton>
          <span className="w-10 text-center text-[12px] text-muted tabular-nums">{Math.round(zoom * 100)} %</span>
          <Bouton variante="fantome" taille="iconePetit" aria-label="Zoomer" onClick={() => setZoom((z) => Math.min(2.5, z + 0.25))} disabled={zoom >= 2.5}>
            <Plus />
          </Bouton>
          <a href={url} target="_blank" rel="noopener" className="ml-1 inline-flex size-8 items-center justify-center rounded-md text-muted hover:bg-surface-2 hover:text-foreground" aria-label={`Ouvrir ${titre} dans un nouvel onglet`}>
            <Download aria-hidden className="size-4" />
          </a>
        </span>
      </figcaption>
      <div ref={conteneur} className="min-h-0 flex-1 overflow-auto bg-surface-2 p-3" style={{ height: hauteur }}>
        {erreur ? (
          <div className="flex h-full flex-col items-center justify-center gap-2 py-10 text-center text-sm text-muted">
            <FileX2 aria-hidden className="size-6" />
            Impossible d’afficher ce PDF ({erreur}).
          </div>
        ) : !doc ? (
          <Squelette className="mx-auto aspect-[1/1.414] w-full max-w-full" />
        ) : (
          <div className="flex flex-col gap-3" style={{ width: zoom > 1 ? largeur : undefined }}>
            {Array.from({ length: doc.numPages }, (_, i) => (
              <Page key={i} doc={doc} numero={i + 1} largeur={largeur} />
            ))}
          </div>
        )}
      </div>
    </figure>
  );
}

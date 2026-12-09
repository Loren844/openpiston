// Applique le thème avant le premier rendu (évite le flash). Fichier séparé : la CSP interdit les scripts en ligne.
(function () {
  try {
    var t = localStorage.getItem('openpiston-theme') || localStorage.getItem('veille-theme') || 'systeme';
    var sombre = t === 'sombre' || (t === 'systeme' && window.matchMedia('(prefers-color-scheme: dark)').matches);
    document.documentElement.classList.toggle('dark', sombre);
  } catch (e) {}
})();

/** Télécharge un contenu généré dans le navigateur, sous le nom donné (aucun envoi au serveur). */
export function telecharger(contenu: string, nom: string, type: string) {
  const blob = new Blob([contenu], { type });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = nom;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

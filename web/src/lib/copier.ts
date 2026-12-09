/**
 * Copie dans le presse-papiers. `navigator.clipboard` n'existe qu'en HTTPS ou sur localhost :
 * sur http://adresse-du-serveur (par le VPN), on passe par une zone de texte temporaire.
 */
export async function copier(texte: string): Promise<boolean> {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(texte);
      return true;
    }
  } catch {
    /* on tente la méthode de secours */
  }
  const zone = document.createElement('textarea');
  zone.value = texte;
  zone.setAttribute('readonly', '');
  zone.style.position = 'fixed';
  zone.style.opacity = '0';
  document.body.appendChild(zone);
  zone.select();
  let ok = false;
  try {
    ok = document.execCommand('copy');
  } catch {
    ok = false;
  }
  zone.remove();
  return ok;
}

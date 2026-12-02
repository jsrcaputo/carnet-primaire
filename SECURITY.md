# Politique de sécurité — Carnet de notes

## Version prise en charge

| Version | Statut |
| :--- | :--- |
| `v2026.12` (branche `main`) | Prise en charge active |

## Architecture de sécurité

- **Application web statique 100 % locale** : aucun serveur applicatif, aucune base de données, aucun compte utilisateur et aucune transmission réseau après le chargement initial (`connect-src 'none'`, `script-src 'self'`, `object-src 'none'`, `form-action 'none'`, `referrer="no-referrer"`).
- **Chiffrement local** : sauvegardes `.json` protégeables par PBKDF2-SHA256 (`600 000` itérations, sel aléatoire 128 bits) + AES-GCM 256 bits (IV aléatoire 96 bits, clé non extractible via Web Crypto API) ; exports `.xlsx` protégeables localement par mot de passe.
- **Bibliothèques tierces** : `carnet-test/vendor/xlsx.bundle.js` et `carnet-test/vendor/xlsx-populate.min.js` sont hébergées localement et utilisées **strictement en écriture** sur des données générées par l’application (`XLSX.read` et l’importation de fichiers Excel externes ne sont pas utilisés).
- **Documentation complète** : voir [`securite.html`](securite.html) et [`politique-confidentialite.html`](politique-confidentialite.html).

## Signaler une vulnérabilité

Pour signaler de façon responsable une faille de sécurité ou une question de conformité :

- **Courriel :** `support@carnetdenotes.ca`
- **Délai d’accusé de réception visé :** sous 48 heures ouvrables
- **Langues :** français, anglais

Merci de ne pas publier publiquement une vulnérabilité exploitable avant qu’un correctif ait pu être déployé.

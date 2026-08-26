# DevTooler Hooks

## Česky

Pár hooks vytažených z [DevTooleru](https://romankalita.com), osobního
projektu na sdílení AI standardů generování kódu napříč vývojářským týmem.
Komentáře a identifikátory specifické pro produkt jsou odstraněné;
ilustrativní, ne balíček k rovnému nasazení - `useSync`/`useKits`
předpokládají malý modul `services/db` (IndexedDB wrapper) a
`services/gist` (GitHub Gist klient).

### Obsah

- **`useKeyboard`** - malý globální hook na klávesové zkratky (uložit,
  nový, hledat, command palette, escape), rozpoznává Cmd/Ctrl.

- **`useSync`** - synchronizuje lokální data do GitHub Gistu jako
  bezserverovou úložnou vrstvu. Slučuje lokální a vzdálené záznamy podle
  `updatedAt`, sleduje stav připojení/onboardingu a vystavuje
  `push`/`pull`/`disconnect`.

- **`useKits`** - CRUD nad lokální entitou "kit" (uloženou v IndexedDB) s
  generovaným čitelným changelogem: každá úprava porovná starý a nový
  záznam a vyprodukuje jednořádkové shrnutí toho, co se skutečně změnilo,
  místo pouhého uložení syrového patche.

- **`useTeamKits`** + **`createTeamRepo`** / **`publishKitToRepo`** /
  **`importKitFromUrl`** - zachází s GitHub repozitářem jako se sdíleným
  týmovým backendem: čte složku JSON "kit" souborů přes Contents API,
  publikuje/aktualizuje jednotlivé soubory se správným SHA-based řešením
  konfliktů a importuje kit z GitHub blob URL, Gist URL nebo syrové JSON
  URL. Malá typovaná taxonomie chyb (`TEAM_ERR`) rozlišuje "repo
  nenalezeno" od "cesta nenalezena" od "rate limited", aby UI mohlo na
  každou reagovat jinak.

### Licence

MIT - používej volně.

---

## English

A handful of hooks extracted from [DevTooler](https://romankalita.com), a
personal project for sharing AI code-generation standards across a dev team.
Comments and product-specific identifiers stripped; illustrative, not a
drop-in package - `useSync`/`useKits` assume a small `services/db` (IndexedDB
wrapper) and `services/gist` (GitHub Gist client) module each.

### Contents

- **`useKeyboard`** - a small global keyboard-shortcut hook (save, new,
  search, command palette, escape), Cmd/Ctrl-aware.

- **`useSync`** - syncs local data to a GitHub Gist as a zero-backend
  storage layer. Merges local and remote records by `updatedAt`, tracks
  connection/onboarding state, and exposes `push`/`pull`/`disconnect`.

- **`useKits`** - CRUD over a local "kit" entity (IndexedDB-backed) with a
  generated human-readable changelog: every update diffs the old and new
  record and produces a one-line summary of what actually changed, instead
  of just storing a raw patch.

- **`useTeamKits`** + **`createTeamRepo`** / **`publishKitToRepo`** /
  **`importKitFromUrl`** - treats a GitHub repo as a shared team backend:
  reads a folder of JSON "kit" files via the Contents API, publishes/updates
  individual files with proper SHA-based conflict handling, and imports a
  kit from a GitHub blob URL, a Gist URL, or a raw JSON URL. A small typed
  error taxonomy (`TEAM_ERR`) distinguishes "repo not found" from "path not
  found" from "rate limited" so the UI can react differently to each.

### License

MIT - use freely.

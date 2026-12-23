# EZ-Tree (overgenomen)

Procedurele bomen uit [EZ-Tree](https://github.com/dgreenheck/ez-tree) van Daniel Greenheck,
versie 1.1.0, MIT-licentie (zie `LICENSE`). Gebruikt voor de bomen en struiken in de tuin van de
rolluiken-configurator.

Waarom overgenomen en niet als npm-pakket: het pakket bundelt alle twintig texturen als base64 in
het script (~4 MB). Hier staan alleen de broncode en de voorinstellingen die we gebruiken; de
texturen komen als kleine WebP's uit `public/textures/eztree` (512 px: schors kleur + normaal, blad; samen ~430 KB) en worden pas
geladen als de tuin wordt opgebouwd.

Aanpassingen ten opzichte van het origineel:
- `textures.js` is vervangen (laden op aanvraag, WebP, eigen kopie per boom, geen ao/ruwheidskaarten);
- `presets/index.js` bevat alleen de gebruikte voorinstellingen;
- verder ongewijzigd (`tree.js`, `branch.js`, `rng.js`, `options.js`, `enums.js`, `trellis.js`).

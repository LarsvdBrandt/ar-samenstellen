# AR Samenstellen

Een samensteller stelt op de computer een product samen in 3D. De klant kijkt live mee op zijn telefoon en zet het product met één tik in AR in zijn eigen tuin of tegen zijn eigen gevel.

- **Samensteller** (`/samensteller`): logt in, start een sessie, kiest een product (veranda, Cube, lamellendak, rolluik, dakkapel) en stelt het samen. Opties links, groot 3D-beeld rechts. Deelt de sessie via een QR-code of een link en ziet of de klant meekijkt.
- **Klant** (`/k/<token>`): opent de link zonder account en ziet alleen de 3D-weergave. Geen opties, geen formulier, geen prijzen. Draaien en zoomen mag, veranderen kan niet. Met de knop **In AR tonen** opent de camera met alleen het product, op ware grootte.

![Het scherm van de samensteller](docs/schermen/sessie.jpg)

<img src="docs/schermen/klant.jpg" alt="Het scherm van de klant" width="300">

## Starten

Nodig: Node 22 of nieuwer en Docker (voor de lokale Supabase).

```bash
npm install
npm run db:start                                  # lokale Supabase in Docker; past de migraties toe
npm run db:env                                    # schrijft .env.local voor die lokale Supabase
npm run gebruiker -- jij@voorbeeld.nl --lokaal    # maakt een samensteller en toont één keer het wachtwoord
npm run dev                                       # http://localhost:3000
```

Zonder Supabase kun je de vijf producten bekijken op `/proef`: het samenstellersscherm zonder sessie. Die pagina bestaat alleen bij `npm run dev` (of met `PROEF=1`).

AR vraagt om https. Een telefoon die via het lokale netwerk meekijkt ziet wel het 3D-beeld, maar AR test je op de gepubliceerde site.

## Omgevingsvariabelen

Zie `.env.example`. `.env.local` staat in `.gitignore`.

| Variabele | Waar | Waarvoor |
| --- | --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | app (browser en server) | het adres van het Supabase-project |
| `NEXT_PUBLIC_SUPABASE_KEY` | app (browser en server) | de publishable key (of de oude anon key). Mag openbaar zijn: wat iemand ermee kan, bepalen de policies in de database. |
| `NEXT_PUBLIC_SITE_URL` | app, optioneel | het publieke adres van de site, voor de klantlink en de QR-code. Leeg: het adres van het venster van de samensteller. |
| `SUPABASE_SECRET_KEY` | alleen `npm run gebruiker` | de secret key, om een samensteller aan te maken. De app gebruikt hem niet. Zet hem niet in Vercel en nooit in een `NEXT_PUBLIC_`-variabele. |

`npm run controle:bundel` controleert na een build dat er geen geheime sleutel in de browserbundel zit.

## Controleren

| Opdracht | Wat het doet |
| --- | --- |
| `npm run lint` · `npm run typecheck` | ESLint en TypeScript (strict) |
| `npm test` | unittests: regels per product, sessiestaat, verzenden met een rem, hash |
| `npm run test:ar` | de AR-export in een echte browser, voor alle vijf producten. Schrijft de bestanden en beelden naar `uitvoer/ar`. |
| `npm run controle:usdz` | haalt de USDZ-bestanden door `usdchecker --arkit` van Apple (alleen macOS) |
| `npm run beelden:ar` | zet de beelden van de exportmodellen per product op één blad (`uitvoer/ar/index.html`) |
| `npm run test:db` | wie mag wat, tegen de lokale Supabase |
| `npm run test:e2e` | twee browsers (samensteller en klant) tegen de gebouwde app en de lokale Supabase |
| `npm run build` · `npm run controle:bundel` | productiebuild, en de controle dat de bundel schoon is |
| `npm run proef:live -- <adres>` | de keten op de gepubliceerde site, tegen het echte Supabase-project |

`test:db` en `test:e2e` gebruiken altijd de lokale Supabase, wat er ook in `.env.local` staat.

## Publiceren

**Supabase** (één keer per project):

1. Maak een project in een EU-regio en koppel het: `npx supabase link --project-ref <ref>`.
2. Zet de database op: `npx supabase db push` (de migratie in `supabase/migrations`).
3. Zet registratie uit: Authentication → Sign In / Providers → "Allow new users to sign up" uit. Zonder dit kan iedereen met de publishable key een account maken. (De database beschermt ook dan elke sessie tegen andere accounts, maar een vreemde hoort geen sessies te kunnen starten.)
4. Maak de samenstellers aan: `npm run gebruiker -- naam@bedrijf.nl` (met `SUPABASE_SECRET_KEY` in `.env.local`).
5. Aanbevolen: Realtime → Settings → "Allow public access" uit. De app gebruikt alleen besloten kanalen.

De sleutels haal je op met `npx supabase projects api-keys --reveal` (zonder `--reveal` is de secret key gemaskeerd). Stap 2 en 3 kunnen ook met `npx supabase db push --remote` en `npx supabase config push`: `supabase/config.jsonc` zet registratie uit.

**Vercel**: zet `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_KEY` en eventueel `NEXT_PUBLIC_SITE_URL`, en publiceer met `npx vercel deploy --prod`. `vercel.json` legt het framework (Next.js) vast. Er zijn geen serverfuncties met geheimen: de secret key hoort niet in Vercel.

**Nu live**: https://ar-samenstellen.vercel.app (Vercel-team `larsvdbrandts-projects`), met het Supabase-project `ar-samenstellen` in Frankfurt. Het Vercel-project is niet aan GitHub gekoppeld: een push publiceert niet vanzelf.

Na elke publicatie: `npm run proef:live -- https://ar-samenstellen.vercel.app`. Dat loopt de hele keten door met twee browsers tegen de echte omgeving, met een tijdelijk testaccount dat daarna weer wordt verwijderd.

## Hoe het werkt

### Live koppeling

Er gaat geen video en geen screenshot over de lijn, alleen de **samenstelling**. De telefoon rendert hetzelfde model met dezelfde viewer.

De sessiestaat (`src/sessie/staat.ts`) bevat het actieve product, de samenstelling per product, de `focus` (naar welk onderdeel de camera springt), de viewerstand (rolluik open/dicht en binnen/buiten, screens op/neer, dag/avond) en een oplopend versienummer.

- Het beeld bij de samensteller reageert direct. Het versturen gaat met een rem (`src/sessie/zender.ts`): hooguit ongeveer 10 keer per seconde, één verzoek tegelijk, en altijd de eindstand. Na een mislukt verzoek volgt een nieuwe poging.
- De samensteller schrijft naar de database (`sessie_bijwerken`). Een trigger zendt de nieuwe staat uit op het besloten Realtime-kanaal van de sessie. Wat de klant live ziet en wat hij later ophaalt komt dus uit dezelfde rij.
- De klant (`src/sessie/klant.ts`) haalt bij het openen de actuele staat op en negeert oudere versies. Valt de verbinding weg (telefoon op slot), dan haalt hij de staat opnieuw op zodra het kanaal terug is, de pagina weer zichtbaar wordt of het toestel online komt. Elke 10 seconden stuurt hij een levensteken; het antwoord vertelt hem ook zonder Realtime of hij achterloopt.

### Toegang

Alles staat in `supabase/migrations` en is getest in `tests/db/toegang.test.ts`.

| | Samensteller | Klant |
| --- | --- | --- |
| Wie | ingelogd met e-mail en wachtwoord | iedereen met de link (token van 192 bits) |
| Database | alleen zijn eigen sessies, alleen via functies | `klant_sessie` (lezen) en `klant_aanwezig` (zet een tijdstip) |
| Realtime | niets: de database zendt | luisteren op het kanaal van zijn sessie. Zenden kan niemand: er is geen INSERT-policy op `realtime.messages`. |
| Storage | schrijven in de map van een eigen, open sessie | lezen via de openbare URL van een bestand; geen lijst, niet schrijven |

Na **sluiten** geeft `klant_sessie` niets meer terug, hoort de klant het direct, weigert het kanaal nieuwe luisteraars en verwijdert de app de AR-bestanden. Mislukt het verwijderen (tabblad dicht), dan probeert het sessieoverzicht het opnieuw.

Er staan geen persoonsgegevens van de klant in de database. Een sessie heeft daarom geen naam: in het overzicht staat wat er wordt samengesteld en wanneer.

### AR

AR loopt via bestanden en niet via WebXR: op iPhones is een WebXR-camerasessie niet betrouwbaar.

- **iPhone en iPad:** AR Quick Look met een USDZ (`model/vnd.usdz+zip`).
- **Android:** Scene Viewer met een GLB (`model/gltf-binary`), via een openbare https-URL.

In beide kan de klant het product verplaatsen, draaien en met twee vingers schalen.

1. De browser van de **samensteller** maakt GLB en USDZ zodra de samenstelling een seconde stilstaat (`src/ar/klaarzetten.ts`) en zet ze in Storage.
2. De bestandsnaam is een hash van product, alles wat het model bepaalt en de exportversie (`src/ar/hash.ts`). Bestaat hij al, dan gebeurt er niets. Verhoog `EXPORT_VERSIE` als de export zelf verandert.
3. De klantknop is alleen actief als de hash van het getoonde model klaarstaat. Tot dan staat er "AR wordt klaargezet…". Mislukt de export, dan ziet de samensteller "AR klaarzetten mislukt" met "Opnieuw proberen".

**Alleen het product.** `bouwVoorAR` van elk product roept alleen de bouwfunctie uit de bron aan (`buildVeranda`, `buildCube`, `buildLamellendak`, `bouwRolluik`, `buildDakkapel`) en exporteert nooit de scène van de viewer. Huis, terras, tuin, lucht, meubels, lampen en maatlijnen zitten er dus niet in, en bij het rolluik ook geen kozijn, glas of gevel.

`src/ar/schoon.ts` zet wat de bouwfunctie oplevert om naar wat de AR-apps lezen:

| In de viewer | In AR |
| --- | --- |
| Dakkapel 1,2 keer zo groot getekend | gebouwd op schaal 1 |
| Lamellen en naden van het rolluik als `InstancedMesh` | uitgeschreven tot gewone, samengevoegde geometrie |
| Naden met gaatjes via een `alphaMap` | dichte, donkere naden |
| Glas met `onBeforeCompile` en 10% dekking; dakkapelglas met een nagemaakte kamer | eigen glas: gewoon `MeshStandardMaterial`, ongeveer 25% dekking, met getint en opaal |
| Screendoek als `DataTexture` | canvastextuur |
| Dubbelzijdige materialen | de achterkant als omgedraaide geometrie |
| `verf()` dempt wit en crème voor de zon van de viewer | de echte RAL-kleur uit `options.ts` |
| Model op zijn plek in de tuin of op raamhoogte | nulpunt midden onder; rolluik met de achterkant op z = 0 en verankerd aan een muur |
| Rolluik rechtop (y omhoog) | in de USDZ een kwartslag gedraaid: AR Quick Look legt op een muur +y langs de normaal en −z omhoog. De GLB voor Scene Viewer blijft rechtop. |
| Herhaling en draaiing van een textuur op de textuur zelf | in de UV's gebakken (Quick Look rekent die transformatie verkeerd uit) |
| Profielen met 4 mm afgeronde randen | rechte randen. Met afronding was een volle veranda 13,8 MB als USDZ; nu is het grootste bestand 1,7 MB. |

1 eenheid is 1 meter, y wijst omhoog, texturen zijn hooguit 1024 px.

`@google/model-viewer` gebruiken we niet: zijn peer dependency (`three ^0.183`) past niet bij three 0.186. `src/ar/start.ts` maakt zelf de `rel="ar"`-link en de Scene Viewer-intent.

## Een product toevoegen

1. Maak een map `src/producten/<id>/` met een `definitie.ts` die een `Product` uit `src/producten/types.ts` oplevert: standaard, zod-schema, `applyChange`, stappen, viewerstand en wat een keuze met camera en licht doet.
2. Zet daarnaast `Viewer.tsx` (de 3D-weergave), `stappen.tsx` (de keuzes per stap) en `ar.ts` (`bouwVoorAR`). De bouwstenen voor de keuzes staan in `src/producten/gedeeld/bouwstenen.tsx`.
3. Voeg in `src/producten/index.ts` één regel toe aan `PRODUCTEN`.
4. Zet in `tests/ar/export.test.ts` de referentiebouw, de toegestane onderdeelnamen en een volle samenstelling voor het nieuwe product erbij.

De portalen, de sessiestaat en de AR-code kennen alleen het register. Kozijnen en deuren gebruiken `@reuzenpanda/3d-client-configurator`, dat React 18 vereist; die zijn daarom nu niet opgenomen, maar passen later in hetzelfde contract.

## Herkomst van de code

De 3D komt uit twee bestaande configuratoren. Beide repo's zijn alleen gelezen.

**Basis: Bouw Team Nederland**, `origin/main` op commit `807e6869` (18 december 2026). De uitgecheckte `main` van die repo was ouder en bevatte alleen de veranda.

| Product | Uit BTN | Bouwfunctie |
| --- | --- | --- |
| Veranda | `src/veranda` | `buildVeranda` |
| Cube | `src/cube` | `buildCube` |
| Lamellendak | `src/lamellendak` | `buildLamellendak` |
| Rolluik | `src/rolluik` (met ez-tree, MIT) | `bouwRolluik` |
| Dakkapel | `src/dakkapel` | `buildDakkapel` |

Ook uit BTN: `src/components/Icons.tsx`, de bedieningselementen `Card`, `Tiles`, `CheckTiles` en `SizeField` en de stappen (uit de `*Configurator.tsx`-bestanden), `veranda.css` en `rolluik.css`, en de texturen, luchten en modellen in `public/`.

**Aanvulling: OG Veranda** (van schijf gelezen, deels nog niet gecommit daar):

| Wat | Waarom |
| --- | --- |
| Aluminium openslaande deuren (`aluminium-openslaand`) voor zijkanten, voorkant en achterkant: de optie, de 3D-wand en de iconen | BTN heeft deze wand niet |
| `RolluikViewer.tsx` | dezelfde viewer zonder Radix, geschikt voor React 19 |
| Lichter glas en een kleiner weefsel in `MaterialKit` als er geen nabewerking is (telefoon) | zonder dit oogt glas op een telefoon groen en mat |

Vergelijking van `options.ts` en `model.ts`:

| | BTN (gebruikt) | OG Veranda (niet overgenomen) |
| --- | --- | --- |
| Veranda, breedte | 300 tot 1200 cm | 200 tot 1200 cm |
| Veranda, diepte | 200 tot 600 cm | glas tot 400 cm diep |
| Veranda, staanders | hooguit 4 m uit elkaar | hooguit 6 m |
| Veranda, montage en extra producten | niet aanwezig | keuzes voor de offerte, zonder 3D |
| Rolluik, `options.ts` en `model.ts` | gelijk | gelijk |
| Lamellendak, `options.ts` | wanden en hoogte uit de Cube | dezelfde waarden, zelf uitgeschreven |

**Niet overgenomen**, uit beide: `prijs.ts`, `serverprijs.ts`, `pricing.ts`, `lead.ts`, `velden.ts`, `aanvraag.ts`, `reuzenpanda.ts`, het mandje, de tracking, de offertestap en het adres zoeken. Dit project toont geen prijzen en stuurt nooit een aanvraag naar de formulieren van BTN of OG. `npm run controle:bundel` bewaakt dat: de formulier-ID's en de teksten uit die bestanden staan als hash in `scripts/verboden.json`.

**Gewijzigd in de overgenomen code** (steeds met een opmerking erbij):

- De viewers nemen hun stand van buitenaf aan (`stand`, `onStand`, `alleenKijken`). In de bron hielden ze dag/avond, screens en de stand van het rolluik zelf bij.
- Een viewer die met een focus begint (de klant die later instapt) kijkt daar meteen naar.
- De bouwfuncties van rolluik en dakkapel accepteren een lichte set materialen; `buildDakkapel` heeft een schaalparameter; `metRechteRanden` bouwt zonder afronding.
- De dakhelling via het adres (PDOK) is weggelaten: dat vraagt een adres van de klant. De samensteller kiest het dak zelf.
- De opmaak verwijst naar het thema in `src/thema.tsx` (naam, logo, kleuren); er staan geen logo's van BTN of OG in.

Licenties van derden staan bij de code: `src/producten/rolluik/eztree/LICENSE` en `public/textures/eztree/LICENSE-ez-tree.txt` (ez-tree, MIT).

### Vergelijken met het origineel

`scripts/vergelijk.mjs` legt de 3D van dit project (three 0.186) naast de ongewijzigde viewers van BTN op three 0.181, in vijftien gevallen. De beelden staan in `docs/vergelijking`. Op de knop "Avond" na zijn ze gelijk: 1 tot 2,5% van de pixels wijkt af.

De originele viewers draaien daarvoor in een klein Vite-project buiten de bronrepo's, met de BTN-bron als `git archive`. Bouw dat project met `vite build`: in de dev-stand van Vite ontbraken de zonneschaduwen in de originele viewers. Vergeleken met de live site van BTN bleek dat aan die dev-stand te liggen en niet aan de viewers.

## Keuzes die ik zelf heb gemaakt

- **De database zendt, niet de samensteller.** Eén weg voor live en voor later ophalen, en geen enkele client met zendrecht op het kanaal.
- **Meekijken zonder Realtime-aanwezigheid.** De klant meldt zich met `klant_aanwezig`, dat alleen een tijdstip zet. Aanwezigheid via Realtime zou een schrijfrecht op het kanaal vragen.
- **Openbare bucket met een onraadbaar pad.** Scene Viewer en Quick Look halen het bestand zelf op, zonder inloggegevens. De map is 128 willekeurige bits; een lijst opvragen kan niet.
- **Het token staat leesbaar in de database** (alleen voor de eigenaar), zodat de samensteller de link later opnieuw kan tonen.
- **SHA-256 zelf uitgeschreven.** `crypto.subtle` bestaat alleen op https, en zo kan de klantpagina de hash tijdens het tekenen uitrekenen.
- **Dichte naden in het rolluik in AR**, in plaats van de gaatjes in een textuur te bakken: eenvoudiger en in elke AR-app gelijk.
- **Stappen als tabbladen.** In de bron moet je de stappen op volgorde doorlopen; de samensteller springt vrij heen en weer.
- **Een knop "Avond" in de viewer** bij veranda, Cube en lamellendak, zodat de samensteller het licht kan laten zien zonder LED te kiezen.
- **Rolluik in AR:** de achterkant ligt op het vlak van de muur. In de GLB (Android) ligt de onderkant van de geleiders op y = 0; in de USDZ (iPhone) ligt het midden van de hoogte op het punt waar de klant op de muur richt. De klant schuift het daarna zelf op zijn plek.
- **Werkbranch `opbouw`.** De repo was leeg; de commits staan op `opbouw` en zijn niet gepusht.

## Wat niet getest kon worden

Echte AR is niet getest: daar is een telefoon met camera voor nodig. Wel getest: de bestanden zelf (maat, nulpunt, inhoud, `usdchecker --arkit`), dat ze op een openbare URL staan met het juiste contenttype, en de link en de intent waarmee AR start. Quick Look op de Mac wilde in de testomgeving geen miniaturen maken.

De eerste proef op een telefoon liet zien dat het rolluik plat uit de muur stak. De USDZ is daarna een kwartslag gedraaid (`voorMuurInQuickLook` in `src/ar/exporteer.ts`), zoals model-viewer dat ook doet. De richting volgt uit de assen van een verticaal anker in ARKit en uit wat anderen melden, maar is pas zeker na een nieuwe proef: hangt het rolluik ondersteboven, dan moet de draaiing de andere kant op. Of Scene Viewer (Android) het rolluik op de muur plaatst, staat ook nog niet vast.

### Testlijst op een echte telefoon

Publiceer de site (https), start een sessie en open de link op de telefoon.

**iPhone, Safari**

1. Veranda, standaard: tik "In AR tonen". Opent de camera, en staat na het zoeken van de vloer alleen de veranda in beeld?
2. Leg een rolmaat op de grond: is de veranda 4 m breed en 3 m diep?
3. Verplaats hem met één vinger, draai met twee vingers, en maak hem met twee vingers groter en kleiner.
4. Kies crème en glazen schuifwanden. Wacht tot de knop weer "In AR tonen" zegt. Klopt de kleur (crème, niet grijs) en zie je dat er glas zit?
5. Zet screens aan en rol ze bij de samensteller op: staat de AR daarna ook op "opgerold"?
6. Rolluik: zoekt Quick Look een muur, en hangt het rolluik er rechtop tegenaan met de kast naar de kamer toe? Zo niet: noteer hoe het staat (plat, ondersteboven, met de rug naar je toe).
7. Rolluik, 180 × 160 cm: klopt de maat tegen een rolmaat op de muur? Zet het bij de samensteller helemaal dicht: is het in AR ook dicht?
8. Dakkapel van 3,5 m: is hij in AR 3,5 m breed (en niet 4,2 m)?

**Android, Chrome**

1. tot en met 5. Als hierboven. Opent Scene Viewer? Gebeurt er niets of kom je terug op de pagina met een melding, dan mist het toestel Google Play-services voor AR.
6. Rolluik: biedt Scene Viewer een muur aan, en hangt het rolluik er met de achterkant tegenaan?
7. en 8. Als hierboven.

**Beide**

- Zet de telefoon een minuut op slot terwijl de samensteller iets verandert. Staat het beeld daarna binnen een paar seconden goed?
- Sluit de sessie bij de samensteller: zie je op de telefoon meteen "Deze sessie is gesloten"?

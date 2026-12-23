# De originele viewers, om naast te leggen

Een klein Vite-project dat de **ongewijzigde** 3D-viewers van Bouw Team Nederland draait op hun eigen
three-versie (0.181), zodat `scripts/vergelijk.mjs` ze naast dit project kan leggen. Het leest de
bron alleen; er wordt niets in de repo van BTN gewijzigd.

```bash
# 1. de bron uit origin/main halen, zonder de werkmap van BTN aan te raken
mkdir -p /tmp/btn-bron && git -C "<pad naar BouwTeamNederland>" archive origin/main \
  src/veranda src/cube src/lamellendak src/rolluik src/dakkapel src/components/Icons.tsx \
  public/textures public/hdri public/models public/draco | tar x -C /tmp/btn-bron

# 2. de modules van dit proefproject ook vanuit de bron vindbaar maken
cd hulp/origineel && npm install && ln -sfn "$PWD/node_modules" /tmp/btn-bron/node_modules

# 3. bouwen en starten (poort 3200). Gebruik de build, niet `vite dev`: in de dev-stand ontbreken
#    de zonneschaduwen in de originele viewers.
BTN_BRON=/tmp/btn-bron npm run build && BTN_BRON=/tmp/btn-bron npm start

# 4. in de hoofdmap, met `npm run dev` ernaast:
node scripts/vergelijk.mjs http://localhost:3000 http://localhost:3200 uitvoer/vergelijk
```

/**
 * Wie mag wat, bewezen tegen de lokale Supabase (`npm run db:start`).
 *
 * De kern: de klant kan met zijn token alleen lezen. Hij kan geen staat schrijven (database), geen
 * bericht zenden (Realtime-kanaal) en geen bestand plaatsen, vervangen of verwijderen (Storage). Na
 * het sluiten van de sessie kan hij ook niets meer ophalen.
 */

import { createClient, type RealtimeChannel, type SupabaseClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { lokaleSupabase } from "../../scripts/lokaal.mjs";

const { url, sleutel, geheim } = lokaleSupabase() as { url: string; sleutel: string; geheim: string };
const anoniem = () => createClient(url, sleutel, { auth: { persistSession: false, autoRefreshToken: false } });
const beheer = createClient(url, geheim, { auth: { persistSession: false, autoRefreshToken: false } });

const STAAT = { product: "veranda", configs: {}, standen: {}, focus: null };
const GLB = new Blob([new Uint8Array([0x67, 0x6c, 0x54, 0x46, 2, 0, 0, 0, 12, 0, 0, 0])], { type: "model/gltf-binary" });
const wacht = (ms: number) => new Promise((ok) => setTimeout(ok, ms));

async function totDat<T>(lees: () => T | undefined | null | false, ms: number): Promise<T | null> {
  const eind = Date.now() + ms;
  for (;;) {
    const v = lees();
    if (v) return v;
    if (Date.now() > eind) return null;
    await wacht(10);
  }
}

/** Luistert op het besloten kanaal van een sessie; geeft de status en alles wat binnenkomt. */
async function luister(client: SupabaseClient, token: string, opties: { besloten?: boolean } = {}) {
  const berichten: { event: string; payload: Record<string, unknown>; op: number }[] = [];
  let status = "";
  const kanaal: RealtimeChannel = client.channel(`klant:${token}`, { config: { private: opties.besloten ?? true, broadcast: { self: true } } });
  kanaal.on("broadcast", { event: "*" }, (m) => berichten.push({ event: m.event, payload: m.payload as Record<string, unknown>, op: Date.now() }));
  kanaal.on("presence", { event: "sync" }, () => berichten.push({ event: "presence", payload: kanaal.presenceState() as Record<string, unknown>, op: Date.now() }));
  kanaal.subscribe((s) => {
    status = s;
  });
  await totDat(() => status === "SUBSCRIBED" || status === "CHANNEL_ERROR" || status === "TIMED_OUT" || status === "CLOSED", 8000);
  return { kanaal, berichten, status: () => status };
}

let a: SupabaseClient; // samensteller A
let b: SupabaseClient; // samensteller B
const klant = anoniem(); // de klant: geen account, alleen de sleutel die ook in de browser staat
const gebruikers: string[] = [];
let sessie: { id: string; token: string; opslag: string; versie: number };

async function samensteller(naam: string) {
  const email = `${naam}-${Date.now()}@test.invalid`;
  const wachtwoord = `Test-${crypto.randomUUID()}`;
  const { data, error } = await beheer.auth.admin.createUser({ email, password: wachtwoord, email_confirm: true });
  if (error) throw error;
  gebruikers.push(data.user.id);
  const client = anoniem();
  const login = await client.auth.signInWithPassword({ email, password: wachtwoord });
  if (login.error) throw login.error;
  return client;
}

beforeAll(async () => {
  a = await samensteller("a");
  b = await samensteller("b");
  const { data, error } = await a.from("sessies").insert({ staat: STAAT }).select("id, token, opslag, versie").single();
  if (error) throw error;
  sessie = data;
});

afterAll(async () => {
  await Promise.all([a, b, klant].map((c) => c?.removeAllChannels()));
  for (const id of gebruikers) await beheer.auth.admin.deleteUser(id);
});

describe("samensteller", () => {
  it("er is geen openbare registratie", async () => {
    const { data, error } = await anoniem().auth.signUp({ email: `nieuw-${Date.now()}@test.invalid`, password: "Een-lang-wachtwoord-1" });
    expect(error).not.toBeNull();
    expect(data.user).toBeNull();
  });

  it("een nieuwe sessie krijgt een token van 192 bits en een eigen opslagmap", () => {
    expect(sessie.token).toMatch(/^[0-9a-f]{48}$/);
    expect(sessie.opslag).toMatch(/^[0-9a-f]{32}$/);
    expect(sessie.versie).toBe(1);
  });

  it("token, opslagmap en eigenaar kiest de database, niet de client", async () => {
    for (const extra of [{ token: "a".repeat(48) }, { opslag: "b".repeat(32) }, { eigenaar: gebruikers[1] }, { versie: 99 }]) {
      const { error } = await a.from("sessies").insert({ staat: STAAT, ...extra });
      expect(error, JSON.stringify(extra)).not.toBeNull();
    }
  });

  it("ziet en bewerkt alleen zijn eigen sessies", async () => {
    expect((await a.from("sessies").select("id")).data).toHaveLength(1);
    expect((await b.from("sessies").select("id").eq("id", sessie.id)).data).toEqual([]);
    expect((await b.rpc("sessie_bijwerken", { p_id: sessie.id, p_staat: STAAT, p_versie: 50 })).error).not.toBeNull();
    expect((await b.rpc("sessie_sluiten", { p_id: sessie.id })).error).not.toBeNull();
    expect((await b.rpc("sessie_ar_gereed", { p_id: sessie.id, p_hash: "c".repeat(64) })).error).not.toBeNull();
    expect((await b.storage.from("ar").upload(`${sessie.opslag}/van-b.glb`, GLB, { contentType: "model/gltf-binary" })).error).not.toBeNull();
    // niets veranderd
    expect((await a.from("sessies").select("versie, gesloten_op, ar_hashes").single()).data).toEqual({ versie: 1, gesloten_op: null, ar_hashes: [] });
  });

  it("wijzigt een sessie alleen via de functies: geen losse UPDATE of DELETE", async () => {
    expect((await a.from("sessies").update({ versie: 5 }).eq("id", sessie.id)).error).not.toBeNull();
    expect((await a.from("sessies").delete().eq("id", sessie.id)).error).not.toBeNull();
  });

  it("een oudere versie overschrijft een nieuwere niet", async () => {
    const nieuw = { ...STAAT, product: "cube" };
    expect((await a.rpc("sessie_bijwerken", { p_id: sessie.id, p_staat: nieuw, p_versie: 3 })).data).toBe(3);
    // te laat: versie 2 komt na versie 3 binnen
    expect((await a.rpc("sessie_bijwerken", { p_id: sessie.id, p_staat: STAAT, p_versie: 2 })).data).toBe(3);
    expect((await a.from("sessies").select("staat, versie").single()).data).toEqual({ staat: nieuw, versie: 3 });
  });
});

describe("klant: alleen lezen", () => {
  it("haalt met het token de actuele staat op, en zonder geldig token niets", async () => {
    const goed = await klant.rpc("klant_sessie", { p_token: sessie.token });
    expect(goed.error).toBeNull();
    expect(goed.data).toEqual([{ staat: { ...STAAT, product: "cube" }, versie: 3, opslag: sessie.opslag, ar_hashes: [] }]);
    for (const fout of ["", "x", "0".repeat(48), sessie.token.slice(0, 47), `${sessie.token}0`, "%"]) {
      expect((await klant.rpc("klant_sessie", { p_token: fout })).data, fout).toEqual([]);
    }
  });

  it("kan de tabel niet lezen en er niets in schrijven", async () => {
    const lees = await klant.from("sessies").select("*");
    expect(lees.error).not.toBeNull();
    expect(lees.data).toBeNull();
    expect((await klant.from("sessies").insert({ staat: STAAT })).error).not.toBeNull();
    expect((await klant.from("sessies").update({ staat: STAAT }).eq("token", sessie.token)).error).not.toBeNull();
    expect((await klant.from("sessies").delete().eq("token", sessie.token)).error).not.toBeNull();
  });

  it("kan geen staat schrijven via de functies van de samensteller", async () => {
    const pogingen = [
      klant.rpc("sessie_bijwerken", { p_id: sessie.id, p_staat: { ...STAAT, product: "rolluik" }, p_versie: 1000 }),
      klant.rpc("sessie_ar_gereed", { p_id: sessie.id, p_hash: "d".repeat(64) }),
      klant.rpc("sessie_sluiten", { p_id: sessie.id }),
      klant.rpc("sessie_ar_opgeruimd", { p_id: sessie.id }),
      klant.rpc("sessie_verwijderen", { p_id: sessie.id }),
      klant.rpc("sessie_klant_gezien", { p_id: sessie.id }),
      klant.rpc("eigen_opslag", { p_pad: `${sessie.opslag}/x.glb`, p_open: true }),
      klant.rpc("sessie_uitzenden"),
    ];
    for (const r of await Promise.all(pogingen)) expect(r.error).not.toBeNull();
    expect((await a.from("sessies").select("staat, versie, gesloten_op, ar_hashes").single()).data).toEqual({ staat: { ...STAAT, product: "cube" }, versie: 3, gesloten_op: null, ar_hashes: [] });
  });

  it("zijn levensteken zet alleen een tijdstip", async () => {
    expect((await a.rpc("sessie_klant_gezien", { p_id: sessie.id })).data).toBeNull();
    const voor = (await a.from("sessies").select("staat, versie, ar_hashes, token, opslag, gesloten_op").single()).data;
    expect((await klant.rpc("klant_aanwezig", { p_token: sessie.token })).data).toBe(3);
    expect((await klant.rpc("klant_aanwezig", { p_token: "0".repeat(48) })).data).toBeNull();
    const gezien = (await a.rpc("sessie_klant_gezien", { p_id: sessie.id })).data as number;
    expect(gezien).toBeGreaterThanOrEqual(0);
    expect(gezien).toBeLessThan(5);
    expect((await a.from("sessies").select("staat, versie, ar_hashes, token, opslag, gesloten_op").single()).data).toEqual(voor);
  });

  it("kan geen bestand plaatsen, vervangen, verwijderen of opsommen in Storage", async () => {
    const pad = `${sessie.opslag}/${"e".repeat(64)}.glb`;
    // de samensteller zet er een bestand neer, met het juiste contenttype
    expect((await a.storage.from("ar").upload(pad, GLB, { contentType: "model/gltf-binary" })).error).toBeNull();
    const openbaar = a.storage.from("ar").getPublicUrl(pad).data.publicUrl;
    const antwoord = await fetch(openbaar);
    expect(antwoord.status).toBe(200);
    expect(antwoord.headers.get("content-type")).toBe("model/gltf-binary");
    const inhoud = new Uint8Array(await antwoord.arrayBuffer());

    // de klant kent de map (uit klant_sessie) en probeert alles
    const ander = new Blob([new Uint8Array(12).fill(7)], { type: "model/gltf-binary" });
    expect((await klant.storage.from("ar").upload(`${sessie.opslag}/van-de-klant.glb`, ander, { contentType: "model/gltf-binary" })).error).not.toBeNull();
    expect((await klant.storage.from("ar").upload(pad, ander, { contentType: "model/gltf-binary", upsert: true })).error).not.toBeNull();
    expect((await klant.storage.from("ar").update(pad, ander, { contentType: "model/gltf-binary" })).error).not.toBeNull();
    expect((await klant.storage.from("ar").move(pad, `${sessie.opslag}/weg.glb`)).error).not.toBeNull();
    await klant.storage.from("ar").remove([pad]);
    expect((await klant.storage.from("ar").list(sessie.opslag)).data ?? []).toEqual([]);
    expect((await klant.storage.from("ar").list("")).data ?? []).toEqual([]);
    expect((await klant.storage.from("ar").createSignedUploadUrl(`${sessie.opslag}/x.glb`)).error).not.toBeNull();

    // het bestand staat er nog, ongewijzigd, en er is niets bij gekomen
    expect(new Uint8Array(await (await fetch(openbaar, { cache: "no-store" })).arrayBuffer())).toEqual(inhoud);
    expect((await a.storage.from("ar").list(sessie.opslag)).data?.map((f) => f.name)).toEqual([`${"e".repeat(64)}.glb`]);
    // andere bestandssoorten weigert de bucket, ook van de samensteller
    expect((await a.storage.from("ar").upload(`${sessie.opslag}/x.html`, new Blob(["<script>"], { type: "text/html" }), { contentType: "text/html" })).error).not.toBeNull();
  });
});

describe("live meekijken", () => {
  it("de klant ziet een wijziging binnen een seconde, en kan zelf niets op het kanaal zetten", async () => {
    const eerste = await luister(klant, sessie.token);
    expect(eerste.status()).toBe("SUBSCRIBED");
    // een tweede meekijker (zelfde link op een ander toestel)
    const tweede = anoniem();
    const ander = await luister(tweede, sessie.token);
    expect(ander.status()).toBe("SUBSCRIBED");

    // ---- de samensteller wijzigt iets: binnen 1 seconde bij de klant
    const nieuw = { ...STAAT, product: "dakkapel" };
    const start = Date.now();
    expect((await a.rpc("sessie_bijwerken", { p_id: sessie.id, p_staat: nieuw, p_versie: 4 })).data).toBe(4);
    const aangekomen = await totDat(() => eerste.berichten.find((m) => m.event === "staat" && m.payload.versie === 4), 3000);
    expect(aangekomen).not.toBeNull();
    // (de database zet er zelf een bericht-id bij)
    expect(aangekomen!.payload).toMatchObject({ versie: 4, staat: nieuw });
    console.info(`wijziging bij de klant na ${aangekomen!.op - start} ms`);
    expect(aangekomen!.op - start).toBeLessThan(1000);
    await totDat(() => ander.berichten.some((m) => m.payload.versie === 4), 3000);

    // ---- de klant probeert zelf te zenden: over de websocket, over http, met aanwezigheid, en
    // via een openbaar kanaal met dezelfde naam
    const vals = { versie: 999, staat: { ...STAAT, product: "rolluik" } };
    await eerste.kanaal.send({ type: "broadcast", event: "staat", payload: vals });
    await eerste.kanaal.track({ naam: "klant" }).catch(() => {});
    const http = await fetch(`${url}/realtime/v1/api/broadcast`, {
      method: "POST",
      headers: { apikey: sleutel, Authorization: `Bearer ${sleutel}`, "Content-Type": "application/json" },
      body: JSON.stringify({ messages: [{ topic: `klant:${sessie.token}`, event: "staat", payload: vals, private: true }] }),
    });
    const derde = anoniem();
    const openbaar = await luister(derde, sessie.token, { besloten: false });
    if (openbaar.status() === "SUBSCRIBED") await openbaar.kanaal.send({ type: "broadcast", event: "staat", payload: vals });
    await wacht(1200);
    for (const ontvanger of [eerste, ander]) {
      expect(ontvanger.berichten.filter((m) => m.payload.versie === 999)).toEqual([]);
      expect(ontvanger.berichten.filter((m) => m.event === "presence" && Object.keys(m.payload).length > 0)).toEqual([]);
    }
    // de http-ingang weigert het bericht of gooit het weg; in de database is niets veranderd
    expect([202, 400, 401, 403]).toContain(http.status);
    expect((await a.from("sessies").select("staat, versie").single()).data).toEqual({ staat: nieuw, versie: 4 });

    // tegenproef: dezelfde http-ingang met de beheersleutel komt wél aan. De ontvangers luisteren dus
    // echt; het bericht van de klant is geweigerd, niet gemist.
    const proef = await fetch(`${url}/realtime/v1/api/broadcast`, {
      method: "POST",
      headers: { apikey: geheim, Authorization: `Bearer ${geheim}`, "Content-Type": "application/json" },
      body: JSON.stringify({ messages: [{ topic: `klant:${sessie.token}`, event: "proef", payload: { proef: true }, private: true }] }),
    });
    expect(proef.status).toBe(202);
    expect(await totDat(() => eerste.berichten.some((m) => m.event === "proef") && ander.berichten.some((m) => m.event === "proef"), 3000)).toBe(true);
    console.info(`openbaar kanaal met dezelfde naam: ${openbaar.status()}; http-poging van de klant: ${http.status}`);

    await Promise.all([tweede.removeAllChannels(), derde.removeAllChannels()]);
  });

  it("op een kanaal zonder open sessie valt niets te beluisteren", async () => {
    const vreemd = anoniem();
    const poging = await luister(vreemd, "0".repeat(48));
    expect(poging.status()).not.toBe("SUBSCRIBED");
    await vreemd.removeAllChannels();
  });
});

describe("na het sluiten", () => {
  it("meldt het de klant, werkt de link niet meer en zijn de bestanden weg", async () => {
    const pad = `${sessie.opslag}/${"e".repeat(64)}.glb`;
    const openbaar = a.storage.from("ar").getPublicUrl(pad).data.publicUrl;
    expect((await a.rpc("sessie_ar_gereed", { p_id: sessie.id, p_hash: "e".repeat(64) })).error).toBeNull();
    expect((await klant.rpc("klant_sessie", { p_token: sessie.token })).data?.[0].ar_hashes).toEqual(["e".repeat(64)]);

    const meekijker = klant.getChannels()[0];
    const berichten: string[] = [];
    meekijker.on("broadcast", { event: "gesloten" }, () => berichten.push("gesloten"));

    // sluiten: eerst de link dood, dan de bestanden weg (zoals src/sessie/sluiten.ts)
    expect((await a.rpc("sessie_sluiten", { p_id: sessie.id })).error).toBeNull();
    const lijst = (await a.storage.from("ar").list(sessie.opslag)).data ?? [];
    expect((await a.storage.from("ar").remove(lijst.map((f) => `${sessie.opslag}/${f.name}`))).error).toBeNull();
    expect((await a.rpc("sessie_ar_opgeruimd", { p_id: sessie.id })).error).toBeNull();

    expect(await totDat(() => berichten.includes("gesloten"), 3000)).toBe(true);

    // de klant kan niets meer ophalen
    expect((await klant.rpc("klant_sessie", { p_token: sessie.token })).data).toEqual([]);
    expect((await klant.rpc("klant_aanwezig", { p_token: sessie.token })).data).toBeNull();
    expect((await fetch(openbaar, { cache: "no-store" })).status).toBeGreaterThanOrEqual(400);
    // en niet meer (opnieuw) meeluisteren
    const opnieuw = anoniem();
    expect((await luister(opnieuw, sessie.token)).status()).not.toBe("SUBSCRIBED");
    await opnieuw.removeAllChannels();

    // ook de samensteller schrijft niet meer in een gesloten sessie
    expect((await a.rpc("sessie_bijwerken", { p_id: sessie.id, p_staat: STAAT, p_versie: 10 })).error).not.toBeNull();
    expect((await a.storage.from("ar").upload(pad, GLB, { contentType: "model/gltf-binary" })).error).not.toBeNull();
    // opgeruimd en gesloten: nu mag hij weg
    expect((await a.rpc("sessie_verwijderen", { p_id: sessie.id })).error).toBeNull();
    expect((await a.from("sessies").select("id")).data).toEqual([]);
  });
});

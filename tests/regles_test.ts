// Tests unitaires des règles de feux (sans appel réseau) : deno test tests/
import { assertEquals } from "jsr:@std/assert@1";
import { evaluerFinances, evaluerProcedures, slugifier } from "../supabase/functions/verifier-entreprise/regles.ts";

const annee = new Date().getFullYear();
const a = (famille: string, nature: string | null, date = "2026-01-01") => ({
  id_annonce: crypto.randomUUID(),
  date_parution: date,
  famille,
  type_annonce: null,
  nature_jugement: nature,
  tribunal: null,
  url_annonce: null,
});

Deno.test("procédures : aucune annonce défavorable", () => {
  assertEquals(evaluerProcedures([a("Dépôts des comptes", null)]).feu, "vert");
});
Deno.test("procédures : liquidation judiciaire", () => {
  assertEquals(
    evaluerProcedures([a("Procédures collectives", "Jugement de conversion en liquidation judiciaire")]).feu,
    "rouge",
  );
});
Deno.test("procédures : plan de sauvegarde arrêté", () => {
  assertEquals(
    evaluerProcedures([a("Procédures collectives", "Jugement arrêtant le plan de sauvegarde")]).feu,
    "orange",
  );
});
Deno.test("procédures : redressement ouvert", () => {
  assertEquals(
    evaluerProcedures([a("Procédures collectives", "Jugement d'ouverture d'une procédure de redressement judiciaire")])
      .feu,
    "rouge",
  );
});
Deno.test("procédures : radiation seule, à examiner", () => {
  assertEquals(evaluerProcedures([a("Radiations", null)]).feu, "orange");
});
Deno.test("finances : comptes non publiés", () => {
  assertEquals(evaluerFinances(null).feu, "orange");
});
Deno.test("finances : comptes récents", () => {
  assertEquals(evaluerFinances({ [annee - 1]: { ca: 2e6, resultat_net: 1e5 } }).feu, "vert");
});
Deno.test("finances : comptes anciens", () => {
  const r = evaluerFinances({ [annee - 5]: { ca: 2e6, resultat_net: 1e5 } });
  assertEquals([r.feu, r.perimes], ["orange", true]);
});
Deno.test("finances : deux exercices de pertes", () => {
  assertEquals(
    evaluerFinances({ [annee - 1]: { ca: 1, resultat_net: -1 }, [annee - 2]: { ca: 1, resultat_net: -1 } }).feu,
    "orange",
  );
});
Deno.test("slug", () => {
  assertEquals(slugifier("Société Générale & Co"), "societe-generale-et-co");
});
Deno.test("procédures : procédure de plus de 5 ans", () => {
  assertEquals(
    evaluerProcedures([a("Procédures collectives", "Jugement d'ouverture de liquidation judiciaire", "2015-03-01")])
      .feu,
    "vert",
  );
});

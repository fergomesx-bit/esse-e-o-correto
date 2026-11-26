import { describe, expect, it } from "vitest";
import { applyMapping, guessMapping, parseCsv } from "./csv";

describe("CSV import", () => {
  it("maps Portuguese headers with accents and different casing", () => {
    const m = guessMapping(["Razão Social", "Município", "UF", "Telefone", "E-mail", "Site"]);
    expect(m).toMatchObject({ name: "Razão Social", city: "Município", state: "UF", phone: "Telefone", email: "E-mail", website: "Site" });
  });

  it("parses rows and keeps only mapped columns", () => {
    const { headers, rows } = parseCsv("nome,cidade,lixo\nClínica Bella,Campinas,x\n\n");
    expect(headers).toEqual(["nome", "cidade", "lixo"]);
    const out = applyMapping(rows, guessMapping(headers));
    expect(out).toEqual([{ name: "Clínica Bella", city: "Campinas" }]);
  });
});

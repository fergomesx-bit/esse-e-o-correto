import { describe, expect, it } from "vitest";
import { explainScore, scoreLevel } from "./score";

const base = {
  site_status: "nao_verificado" as const,
  whatsapp: null,
  phone: null,
  instagram: null,
  email: null,
  has_google_business: false,
  reviews_count: null,
  segment: null,
};

describe("opportunity score", () => {
  it("rates a confirmed no-site clinic with WhatsApp and Instagram as high", () => {
    const r = explainScore({
      ...base,
      site_status: "sem_site_confirmado",
      whatsapp: "11999999999",
      instagram: "@clinica",
      segment: "Clínicas de estética",
    });
    expect(r.score).toBe(75);
    expect(r.level).toBe("alta");
  });

  it("rates a company that already has a site and only a phone as low", () => {
    const r = explainScore({ ...base, site_status: "possui_site", phone: "1133334444" });
    expect(r.score).toBe(8);
    expect(r.level).toBe("baixa");
  });

  it("does not add phone points when WhatsApp is present", () => {
    const r = explainScore({ ...base, whatsapp: "1", phone: "2" });
    expect(r.score).toBe(20);
  });

  it("uses 60 and 35 as level thresholds", () => {
    expect(scoreLevel(60)).toBe("alta");
    expect(scoreLevel(59)).toBe("media");
    expect(scoreLevel(35)).toBe("media");
    expect(scoreLevel(34)).toBe("baixa");
  });
});

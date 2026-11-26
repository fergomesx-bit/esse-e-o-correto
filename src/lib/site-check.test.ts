import { describe, expect, it } from "vitest";
import { analyzeHtml, classifyWithoutSite, isNotOwnSite, normalizeUrl } from "./site-check";

const now = new Date("2026-11-19T12:00:00Z");
const modern = `<html><head><meta name="viewport" content="width=device-width"></head><body>© 2026 Clínica</body></html>`;

describe("site check", () => {
  it("never treats Instagram, Facebook or Google Maps links as an own site", () => {
    expect(isNotOwnSite(normalizeUrl("instagram.com/clinica")!)).toBe(true);
    expect(isNotOwnSite(normalizeUrl("https://www.facebook.com/x")!)).toBe(true);
    expect(isNotOwnSite(normalizeUrl("https://maps.google.com/?q=x")!)).toBe(true);
    expect(isNotOwnSite(normalizeUrl("clinicabella.com.br")!)).toBe(false);
  });

  it("a lead without a site is only 'identified', never auto-confirmed", () => {
    expect(classifyWithoutSite({ instagram: "@x" }).status).toBe("sem_site_identificado");
  });

  it("a secure, mobile-ready site with a current footer counts as having a site", () => {
    expect(analyzeHtml(modern, "https://clinica.com.br/", now).status).toBe("possui_site");
  });

  it("flags a site without https as outdated", () => {
    expect(analyzeHtml(modern, "http://clinica.com.br/", now).status).toBe("desatualizado");
  });

  it("flags a site without mobile viewport as outdated", () => {
    expect(analyzeHtml("<html>© 2026</html>", "https://a.com.br/", now).status).toBe("desatualizado");
  });

  it("flags a footer year older than two years as outdated", () => {
    const old = modern.replace("© 2026", "© 2015 - 2019");
    expect(analyzeHtml(old, "https://a.com.br/", now).status).toBe("desatualizado");
    const recent = modern.replace("© 2026", "© 2024");
    expect(analyzeHtml(recent, "https://a.com.br/", now).status).toBe("possui_site");
  });
});

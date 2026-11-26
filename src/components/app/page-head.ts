/** head() meta for signed-in pages (not indexed). */
export function appHead(title: string, description: string) {
  return {
    meta: [
      { title: `${title} — LeadHunter` },
      { name: "description", content: description },
      { property: "og:title", content: `${title} — LeadHunter` },
      { property: "og:description", content: description },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  };
}

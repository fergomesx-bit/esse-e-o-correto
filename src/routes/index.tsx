import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { ArrowRight, Crosshair, FileSpreadsheet, Kanban, Radar, MessageSquareText } from "lucide-react";
import { onAuthStateChanged } from "firebase/auth";
import { auth } from "@/lib/firebase";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "LeadHunter — Encontre empresas sem site para prospectar" },
      { name: "description", content: "Organize empresas, descubra quem não tem site, priorize oportunidades e aborde com mensagens personalizadas." },
      { property: "og:title", content: "LeadHunter — Encontre empresas sem site para prospectar" },
      { property: "og:description", content: "Organize empresas, descubra quem não tem site, priorize oportunidades e aborde com mensagens personalizadas." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Index,
});

const FEATURES = [
  { icon: FileSpreadsheet, title: "Importe sua lista", text: "Planilha ou cadastro manual, sem duplicar CNPJ, telefone ou site." },
  { icon: Radar, title: "Verifique sites", text: "Classifica quem não tem site, quem está fora do ar e quem está desatualizado." },
  { icon: Kanban, title: "Funil comercial", text: "Do novo lead ao cliente convertido, com histórico e próximos passos." },
  { icon: MessageSquareText, title: "Mensagens com IA", text: "WhatsApp, Instagram e e-mail escritos com os dados reais da empresa." },
];

function Index() {
  const [signedIn, setSignedIn] = useState(false);
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (user) => setSignedIn(!!user));
    return () => unsub();
  }, []);

  return (
    <div className="relative min-h-screen overflow-hidden">
      <div className="grid-paper pointer-events-none absolute inset-x-0 top-0 h-[560px]" aria-hidden />
      <header className="relative mx-auto flex max-w-6xl items-center justify-between px-6 py-5">
        <span className="flex items-center gap-2.5">
          <span className="flex size-8 items-center justify-center rounded-lg bg-primary text-primary-foreground">
            <Crosshair className="size-4.5" strokeWidth={2.25} />
          </span>
          <span className="font-semibold tracking-tight">LeadHunter</span>
        </span>
        <Button variant="outline" asChild>
          <Link to={signedIn ? "/dashboard" : "/auth"}>{signedIn ? "Abrir painel" : "Entrar"}</Link>
        </Button>
      </header>

      <main className="relative mx-auto max-w-6xl px-6 pt-16 pb-24 md:pt-28">
        <div className="mb-8 flex justify-center">
          <img
            src="/assets/felipe-gomes-signature.png"
            alt="Felipe Gomes"
            className="h-16 w-auto object-contain sm:h-20 dark:invert"
          />
        </div>
        <p className="eyebrow border-[#3b3a34]">Prospecção para quem vende sites</p>
        <h1 className="mt-4 max-w-3xl text-4xl font-semibold tracking-tight md:text-6xl md:leading-[1.05]">
          Ache as empresas que ainda <span className="text-primary">não têm site</span> — e fale com elas primeiro.
        </h1>
        <p className="mt-6 max-w-xl text-lg text-muted-foreground">
          Organize seus leads, confira a presença digital de cada um e acompanhe toda a negociação num só lugar.
        </p>
        <div className="mt-8 flex flex-wrap gap-3">
          <Button size="lg" asChild>
            <Link to={signedIn ? "/dashboard" : "/auth"}>
              {signedIn ? "Ir para o painel" : "Começar agora"} <ArrowRight />
            </Link>
          </Button>
        </div>

        <div className="mt-20 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {FEATURES.map((f) => (
            <div key={f.title} className="surface p-5">
              <f.icon className="size-5 text-primary" />
              <p className="mt-4 font-medium">{f.title}</p>
              <p className="mt-1 text-sm text-muted-foreground">{f.text}</p>
            </div>
          ))}
        </div>
      </main>
      <footer className="relative border-t py-6 text-center text-xs text-muted-foreground">
        <p className="font-medium tracking-wide text-foreground">Feito e assinado por Felipe Gomes</p>
        <Link to="/privacidade" className="mt-1 inline-block hover:underline">
          Política de privacidade
        </Link>
      </footer>
    </div>
  );
}

import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Crosshair } from "lucide-react";
import { toast } from "sonner";
import { z } from "zod";
import { onAuthStateChanged, signInWithPopup } from "firebase/auth";
import { auth, ensureUserDocument, googleAuthProvider } from "@/lib/firebase";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/auth")({
  validateSearch: z.object({ redirect: z.string().optional() }),
  head: () => ({
    meta: [
      { title: "Entrar — LeadHunter" },
      { name: "description", content: "Acesse sua conta do LeadHunter para gerenciar seus leads." },
      { property: "og:title", content: "Entrar — LeadHunter" },
      { property: "og:description", content: "Acesse sua conta do LeadHunter para gerenciar seus leads." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: AuthPage,
});

function safeRedirect(r?: string) {
  if (!r) return "/dashboard";
  try {
    const u = new URL(r, window.location.origin);
    if (u.origin !== window.location.origin || u.pathname.startsWith("/auth")) return "/dashboard";
    return u.pathname + u.search;
  } catch {
    return "/dashboard";
  }
}

function GoogleLogo() {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" className="size-[18px]">
      <path fill="#4285F4" d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z" />
      <path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z" />
      <path fill="#FBBC05" d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z" />
      <path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z" />
    </svg>
  );
}

function AuthPage() {
  const { redirect } = Route.useSearch();
  const navigate = useNavigate();
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (user) => {
      if (user) {
        try {
          await ensureUserDocument(user);
        } catch {
          // User profile sync will retry on next action
        }
        navigate({ to: safeRedirect(redirect), replace: true });
      }
    });
    return () => unsub();
  }, [navigate, redirect]);

  async function signInWithGoogle() {
    setLoading(true);
    try {
      const cred = await signInWithPopup(auth, googleAuthProvider);
      await ensureUserDocument(cred.user);
      navigate({ to: safeRedirect(redirect), replace: true });
    } catch (error) {
      const code = (error as { code?: string })?.code;
      if (code === "auth/popup-closed-by-user" || code === "auth/cancelled-popup-request") {
        toast.info("Login cancelado.");
      } else {
        toast.error("Não foi possível entrar com Google. Tente novamente.");
      }
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="relative flex min-h-screen items-center justify-center px-4 py-12">
      <div className="grid-paper pointer-events-none absolute inset-x-0 top-0 h-[420px]" aria-hidden />
      <div className="relative w-full max-w-sm">
        <Link to="/" className="mb-8 flex items-center justify-center gap-2.5">
          <span className="flex size-9 items-center justify-center rounded-lg bg-primary text-primary-foreground">
            <Crosshair className="size-5" strokeWidth={2.25} />
          </span>
          <span className="text-lg font-semibold tracking-tight">LeadHunter</span>
        </Link>
        <div className="surface p-6">
          <h1 className="text-lg font-semibold">Entrar</h1>
          <p className="mt-1.5 text-sm text-muted-foreground">
            Acesse sua conta para gerenciar empresas, funil comercial e mensagens.
          </p>
          <div className="mt-5 grid gap-2">
            <Button type="button" variant="outline" className="h-10" disabled={loading} onClick={signInWithGoogle}>
              <GoogleLogo /> {loading ? "Entrando…" : "Continuar com Google"}
            </Button>
          </div>
          <p className="mt-5 text-center text-xs text-muted-foreground">
            Seus dados ficam protegidos e vinculados à sua conta.
          </p>
        </div>
      </div>
    </div>
  );
}

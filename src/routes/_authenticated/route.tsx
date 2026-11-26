import { createFileRoute, redirect } from "@tanstack/react-router";
import { ensureUserDocument, waitForAuthReady } from "@/lib/firebase";
import { AppShell } from "@/components/app/app-shell";

export const Route = createFileRoute("/_authenticated")({
  ssr: false,
  beforeLoad: async ({ location }) => {
    const user = await waitForAuthReady();
    if (!user) {
      throw redirect({ to: "/auth", search: { redirect: location.href } });
    }
    void ensureUserDocument(user).catch(() => {});
    return { user };
  },
  component: AppShell,
});

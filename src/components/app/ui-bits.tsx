import { cva, type VariantProps } from "class-variance-authority";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import { SITE_LABEL, SITE_TONE, STAGE_LABEL, type LeadStage, type SiteStatus } from "@/lib/leads";
import { LEVEL_LABEL, scoreLevel } from "@/lib/score";

export const pillVariants = cva(
  "inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset",
  {
    variants: {
      tone: {
        success: "bg-success-soft text-success-foreground ring-success/25",
        signal: "bg-signal-soft text-signal-foreground ring-signal/35",
        info: "bg-info-soft text-info ring-info/25",
        danger: "bg-destructive-soft text-destructive ring-destructive/25",
        muted: "bg-muted text-muted-foreground ring-border",
        primary: "bg-primary-soft text-accent-foreground ring-primary/25",
      },
    },
    defaultVariants: { tone: "muted" },
  },
);

export function Pill({ tone, className, children }: VariantProps<typeof pillVariants> & { className?: string; children: ReactNode }) {
  return <span className={cn(pillVariants({ tone }), className)}>{children}</span>;
}

export function SiteBadge({ status }: { status: SiteStatus }) {
  return <Pill tone={SITE_TONE[status]}>{SITE_LABEL[status]}</Pill>;
}

export function StageBadge({ stage }: { stage: LeadStage }) {
  const tone = stage === "convertido" ? "success" : stage === "perdido" ? "danger" : stage === "novo" ? "muted" : "primary";
  return <Pill tone={tone}>{STAGE_LABEL[stage]}</Pill>;
}

export function ScoreBadge({ score, showLabel = false }: { score: number; showLabel?: boolean }) {
  const level = scoreLevel(score);
  const tone = level === "alta" ? "success" : level === "media" ? "signal" : "muted";
  return (
    <Pill tone={tone}>
      <span className="tabular">{score}</span>
      {showLabel && <span>· {LEVEL_LABEL[level].replace("Oportunidade ", "")}</span>}
    </Pill>
  );
}

export function PageHeader({ title, description, actions }: { title: string; description?: string; actions?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
        {description && <p className="mt-1 max-w-2xl text-sm text-muted-foreground">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export function EmptyState({ icon, title, description, action }: { icon?: ReactNode; title: string; description?: string; action?: ReactNode }) {
  return (
    <div className="surface flex flex-col items-center justify-center gap-3 px-6 py-14 text-center">
      {icon && <div className="flex size-11 items-center justify-center rounded-full bg-primary-soft text-primary">{icon}</div>}
      <div>
        <p className="font-medium">{title}</p>
        {description && <p className="mx-auto mt-1 max-w-md text-sm text-muted-foreground">{description}</p>}
      </div>
      {action}
    </div>
  );
}

export function Notice({ children, tone = "info" }: { children: ReactNode; tone?: "info" | "signal" }) {
  return (
    <div
      className={cn(
        "rounded-lg border px-4 py-3 text-sm",
        tone === "info" ? "border-info/20 bg-info-soft text-foreground" : "border-signal/30 bg-signal-soft text-foreground",
      )}
    >
      {children}
    </div>
  );
}

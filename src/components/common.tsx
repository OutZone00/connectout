import { AlertCircle, Check, Clock3 } from "lucide-react";
import { Card, CardContent } from "./ui/card";

type Toast = { id: number; message: string };

export function PageHeading(props: {
  eyebrow?: string;
  title: string;
  description?: string;
  actions?: React.ReactNode;
}) {
  return (
    <div className="mb-7 flex flex-wrap items-end justify-between gap-4">
      <div>
        {props.eyebrow && <p className="mb-2 text-[11px] font-semibold uppercase tracking-[.18em] text-teal">{props.eyebrow}</p>}
        <h1 className="text-2xl font-semibold tracking-tight sm:text-[30px]">{props.title}</h1>
        {props.description && <p className="mt-2 max-w-2xl text-sm leading-6 text-muted-foreground">{props.description}</p>}
      </div>
      {props.actions && <div className="flex items-center gap-2">{props.actions}</div>}
    </div>
  );
}

export function ToastStack({
  toasts,
  dismiss,
}: {
  toasts: Toast[];
  dismiss: (id: number) => void;
}) {
  return (
    <div className="fixed bottom-20 right-4 z-[100] flex w-[min(360px,calc(100vw-2rem))] flex-col gap-2 md:bottom-5" aria-live="polite">
      {toasts.map((toast) => (
        <button
          key={toast.id}
          onClick={() => dismiss(toast.id)}
          className="flex items-center gap-2 rounded-xl border border-border bg-card/95 px-4 py-3 text-left text-sm shadow-xl backdrop-blur-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <Check className="size-4 shrink-0 text-teal" />
          {toast.message}
        </button>
      ))}
    </div>
  );
}

export function ComingSoonCard({ feature }: { feature: string }) {
  return (
    <Card>
      <CardContent className="flex items-start gap-3 p-5">
        <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-amber-300/10 text-amber-200">
          <Clock3 className="size-4" />
        </span>
        <div>
          <p className="text-sm font-medium">{feature} is coming soon.</p>
          <p className="mt-1 text-xs leading-5 text-muted-foreground">
            This capability is not connected yet. No sample data or simulated success is shown.
          </p>
        </div>
      </CardContent>
    </Card>
  );
}

export function ErrorCard({ message, retry }: { message: string; retry?: () => void }) {
  return (
    <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-rose-400/20 bg-rose-400/[.07] px-4 py-3 text-sm text-rose-100">
      <span className="flex items-center gap-2"><AlertCircle className="size-4" />{message}</span>
      {retry && <button className="underline underline-offset-4" onClick={retry}>Retry</button>}
    </div>
  );
}

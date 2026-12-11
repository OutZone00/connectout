import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowDownToLine,
  ArrowRight,
  ArrowUpRight,
  Bell,
  Check,
  ChevronDown,
  Clipboard,
  FileUp,
  Fingerprint,
  LockKeyhole,
  Monitor,
  MousePointer2,
  Play,
  QrCode,
  Smartphone,
  Sparkles,
  Wifi,
} from "lucide-react";
import { useApp } from "../app-context";
import { Button } from "../components/ui/button";
import { Badge } from "../components/ui/badge";

const featureCards = [
  { icon: QrCode, title: "Pair with a code", body: "Create a short-lived QR code or six-digit code from the desktop dashboard." },
  { icon: Fingerprint, title: "Verify both screens", body: "Compare the same public-key fingerprint on your phone and desktop before approving." },
  { icon: Smartphone, title: "See paired devices", body: "Check real connection status and revoke a paired phone from this browser session." },
  { icon: Bell, title: "Notifications", body: "Coming soon. Phone browsers cannot read notifications from other apps." },
  { icon: Clipboard, title: "Clipboard and files", body: "Coming soon. This build does not read clipboard contents or transfer files." },
  { icon: MousePointer2, title: "Remote control", body: "Coming soon. No keyboard, touchpad or media events are sent." },
];

function Brand({ inverse = false }: { inverse?: boolean }) {
  return (
    <Link to="/" className="flex items-center gap-2.5 font-semibold tracking-tight">
      <span className="grid size-8 place-items-center rounded-xl bg-teal text-[#071012] shadow-[0_0_24px_rgba(72,224,204,.24)]"><Wifi className="size-[17px]" /></span>
      <span className={inverse ? "text-white" : ""}>connect<span className="text-teal">out</span></span>
    </Link>
  );
}

function DevicePreview() {
  const { devices, socketState } = useApp();
  const device = devices[0];
  const phoneConnected = device?.state === "connected";
  const connectionText = phoneConnected
    ? "Phone connected"
    : device
      ? "Phone disconnected"
      : socketState === "connected"
        ? "Ready to pair"
        : "No phone paired";

  return (
    <div className="relative mx-auto h-[450px] w-full max-w-[540px]">
      <div className="absolute inset-8 rounded-full bg-teal/[.07] blur-[70px]" />
      <div className="absolute left-[8%] top-[15%] h-56 w-[77%] rounded-[26px] border border-white/10 bg-[#151d28] p-3 shadow-2xl shadow-black/50 sm:h-64">
        <div className="flex h-full overflow-hidden rounded-[18px] border border-white/5 bg-[#0b1118]">
          <div className="hidden w-12 flex-col items-center gap-4 border-r border-white/5 py-5 sm:flex">
            <span className="size-5 rounded-lg bg-teal/80" />
            <span className="size-4 rounded-md bg-white/10" />
            <span className="size-4 rounded-md bg-white/10" />
            <span className="size-4 rounded-md bg-white/10" />
          </div>
          <div className="flex-1 p-4 sm:p-5">
            <div className="mb-4 flex items-center justify-between">
              <div><p className="text-[9px] uppercase tracking-[.15em] text-slate-500">ConnectOut</p><p className="mt-1 text-sm font-semibold text-slate-100 sm:text-base">Paired devices</p></div>
              <span className={`rounded-full border px-2.5 py-1 text-[9px] ${phoneConnected ? "border-teal/20 bg-teal/10 text-teal" : "border-white/10 bg-white/[.04] text-slate-400"}`}>● {connectionText}</span>
            </div>
            <div className="rounded-xl border border-white/[.08] bg-white/[.025] p-3">
              <div className="flex items-center gap-3">
                <span className="grid size-9 place-items-center rounded-xl bg-teal/10 text-teal"><Smartphone className="size-4" /></span>
                <div className="min-w-0 flex-1"><p className="truncate text-xs font-medium text-slate-100">{device?.name ?? "No phone paired"}</p><p className="mt-0.5 text-[9px] text-slate-500">{device ? `${device.platform} · ${phoneConnected ? "Connected" : "Disconnected"}` : "Pair a phone to see its status"}</p></div>
                <span className={`text-[9px] ${phoneConnected ? "text-teal" : "text-slate-500"}`}>{device ? phoneConnected ? "Online" : "Offline" : "Waiting"}</span>
              </div>
            </div>
            <div className="mt-3 grid grid-cols-3 gap-2">
              {[Bell, Clipboard, FileUp].map((Icon, index) => <div key={index} className="rounded-xl border border-white/[.07] bg-white/[.02] p-3 opacity-50"><Icon className="mb-3 size-4 text-slate-400" /><span className="block h-1 w-12 rounded bg-white/10" /></div>)}
            </div>
            <p className="mt-2 text-[9px] text-slate-500">Other features are not available yet.</p>
          </div>
        </div>
      </div>
      <div className="absolute right-[5%] top-[29%] z-10 h-[280px] w-[142px] rounded-[27px] border border-white/15 bg-[#202833] p-1.5 shadow-2xl shadow-black/60 sm:right-[6%] sm:h-[310px] sm:w-[158px]">
        <div className="relative h-full overflow-hidden rounded-[21px] bg-[#0c131a] px-3 pt-7">
          <div className="absolute left-1/2 top-2 h-2 w-14 -translate-x-1/2 rounded-full bg-black" />
          <div className="mx-auto mb-4 grid size-9 place-items-center rounded-2xl bg-teal/15 text-teal"><Wifi className="size-4" /></div>
          <p className="text-center text-[10px] font-semibold text-white">Phone companion</p>
          <p className="mt-1 text-center text-[8px] text-slate-500">{phoneConnected ? "Paired with this desktop" : "Scan a code to pair"}</p>
          <div className="mt-5 grid aspect-square place-items-center rounded-xl border border-white/[.07] bg-white/[.035]">
            {phoneConnected ? <Check className="size-7 text-teal" /> : <QrCode className="size-7 text-slate-400" />}
          </div>
          <p className="mt-3 text-center text-[8px] text-slate-500">{phoneConnected ? device?.name : "Your phone details appear here after pairing"}</p>
          <div className="absolute bottom-3 left-1/2 h-1 w-12 -translate-x-1/2 rounded-full bg-white/25" />
        </div>
      </div>
      <div className="absolute bottom-[5%] left-[12%] flex items-center gap-2 rounded-xl border border-white/10 bg-[#131b24]/90 px-3 py-2 shadow-xl backdrop-blur-xl">
        <span className="grid size-7 place-items-center rounded-lg bg-teal/10 text-teal"><Fingerprint className="size-4" /></span>
        <span><span className="block text-[10px] font-medium text-slate-200">Fingerprint check</span><span className="block text-[9px] text-slate-500">Confirm before pairing</span></span>
      </div>
      <div className="absolute right-[7%] top-[11%] grid size-11 place-items-center rounded-2xl border border-white/10 bg-[#151d28]/90 text-violet shadow-xl"><Sparkles className="size-5" /></div>
      <div className="absolute left-[17%] top-[10%] text-[10px] text-slate-600">01 — 02</div>
      <div className="absolute bottom-[10%] right-[22%] size-2 rounded-full bg-teal shadow-[0_0_16px_4px_rgba(72,224,204,.3)]" />
    </div>
  );
}

export default function LandingPage() {
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const os = useMemo(() => {
    const ua = navigator.userAgent.toLowerCase();
    return /windows|win32/.test(ua) ? "Windows" : /macintosh|mac os|darwin/.test(ua) ? "macOS" : "Linux";
  }, []);
  const faqs = [
    ["What works today?", "Real browser-based pairing: a one-time code, public-key fingerprint comparison, device approval and revocation. Other integration screens are marked as coming soon."],
    ["Can the phone browser show my app notifications or SMS?", "No. Browsers cannot read notifications from other apps, SMS, calls or contacts. Notification mirroring would require a native Android app; iOS has no public notification-mirroring API."],
    ["Is device data end-to-end encrypted?", "Not yet. This build only pairs devices and stores pairing metadata. Clipboard, files and message content are not being transferred."],
    ["Is there a desktop app?", "Not yet. The desktop dashboard currently runs in a browser. Linux, Windows and macOS installers are coming later."],
  ];

  return (
    <div className="overflow-hidden">
      <header className="relative z-20 mx-auto flex max-w-[1240px] items-center justify-between px-5 py-5 sm:px-8">
        <Brand />
        <nav className="hidden items-center gap-8 text-sm text-muted-foreground md:flex">
          <a className="transition hover:text-foreground" href="#features">Features</a>
          <a className="transition hover:text-foreground" href="#how">How it works</a>
          <a className="transition hover:text-foreground" href="#privacy">Privacy</a>
        </nav>
        <div className="flex items-center gap-2">
          <Button variant="ghost" size="sm" className="hidden sm:inline-flex" asChild><Link to="/app/overview">Open app</Link></Button>
          <Button size="sm" asChild><Link to="/onboarding">Get started <ArrowRight className="size-3.5" /></Link></Button>
        </div>
      </header>

      <main>
        <section className="relative mx-auto grid min-h-[620px] max-w-[1240px] items-center gap-2 px-5 pb-12 pt-9 sm:px-8 lg:grid-cols-[.96fr_1.04fr] lg:pb-20 lg:pt-12">
          <div className="relative z-10 max-w-[610px]">
            <Badge className="mb-6 border-teal/20 bg-teal/[.08] text-teal"><span className="size-1.5 rounded-full bg-teal" /> Real device pairing</Badge>
            <h1 className="text-[clamp(3.2rem,7.3vw,6.1rem)] font-semibold leading-[.99] tracking-[-.065em]">
              Your phone,<br />on your <span className="bg-gradient-to-r from-teal via-[#67dad0] to-violet bg-clip-text text-transparent">desktop.</span>
            </h1>
            <p className="mt-7 max-w-[480px] text-base leading-7 text-muted-foreground sm:text-lg sm:leading-8">
              Pair your phone browser with this desktop dashboard using a one-time code and matching fingerprint. Other phone integrations are not available yet.
            </p>
            <div className="mt-8 flex flex-wrap items-center gap-3">
              <Button size="lg" asChild><Link to="/onboarding">Pair your phone <ArrowRight className="size-4" /></Link></Button>
              <Button variant="outline" size="lg" asChild><a href="#how"><Play className="size-3.5 fill-current" /> See how it works</a></Button>
            </div>
            <div className="mt-8 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-muted-foreground">
              <span className="inline-flex items-center gap-1.5"><Fingerprint className="size-4 text-teal" /> Confirm the fingerprint on both screens</span>
              <span className="text-border">·</span><span>Browser-based pairing</span>
            </div>
          </div>
          <div className="relative -mx-4 -mt-2 lg:mx-0 lg:mt-0"><DevicePreview /></div>
        </section>

        <section className="border-y border-border/50 bg-white/[.015]">
          <div className="mx-auto flex max-w-[1240px] flex-wrap items-center justify-between gap-5 px-5 py-5 sm:px-8">
            <p className="text-xs text-muted-foreground">A calm home for your phone and desktop.</p>
            <div className="flex flex-wrap gap-2">
              {[
                { label: "Linux", icon: Monitor },
                { label: "Windows", icon: Monitor },
                { label: "macOS", icon: Monitor },
              ].map(({ label, icon: Icon }) => (
                <Button key={label} size="sm" variant={label === os ? "secondary" : "ghost"} disabled title="Desktop installers are coming soon" className={label === os ? "border border-teal/20 text-teal" : ""}>
                  <Icon className="size-3.5" /> {label} app coming soon{label === os && <span className="size-1.5 rounded-full bg-teal" />}
                </Button>
              ))}
            </div>
          </div>
        </section>

        <section id="features" className="mx-auto max-w-[1240px] px-5 py-24 sm:px-8 sm:py-32">
          <div className="max-w-xl">
            <p className="text-[11px] font-semibold uppercase tracking-[.2em] text-teal">Made to feel natural</p>
            <h2 className="mt-4 text-3xl font-semibold tracking-tight sm:text-4xl">Your phone, without<br className="hidden sm:block" /> the context switch.</h2>
            <p className="mt-4 text-sm leading-6 text-muted-foreground">A thoughtful bridge between your pocket and your workspace. Nothing extra to learn, nothing noisy to manage.</p>
          </div>
          <div className="mt-10 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {featureCards.map(({ icon: Icon, title, body }, index) => (
              <article key={title} className="group rounded-2xl border border-border/70 bg-card/45 p-5 transition duration-200 hover:-translate-y-0.5 hover:border-teal/25 hover:bg-card/80 sm:p-6">
                <span className={`mb-7 grid size-10 place-items-center rounded-xl ${index === 4 ? "bg-violet/10 text-violet" : "bg-teal/10 text-teal"}`}><Icon className="size-5" /></span>
                <h3 className="font-medium">{title}</h3>
                <p className="mt-2 text-sm leading-6 text-muted-foreground">{body}</p>
                {index > 2 && <span className="mt-4 inline-flex rounded-full border border-amber-300/15 bg-amber-300/[.06] px-2 py-1 text-[10px] text-amber-100/80">Coming soon</span>}
              </article>
            ))}
          </div>
        </section>

        <section id="how" className="border-y border-border/50 bg-[#0d131b]/55">
          <div className="mx-auto max-w-[1240px] px-5 py-24 sm:px-8 sm:py-28">
            <div className="flex flex-wrap items-end justify-between gap-6">
              <div><p className="text-[11px] font-semibold uppercase tracking-[.2em] text-teal">A minute to get started</p><h2 className="mt-4 text-3xl font-semibold tracking-tight sm:text-4xl">Three steps. Then it’s yours.</h2></div>
              <Button variant="outline" asChild><Link to="/onboarding">Pair a device <ArrowUpRight className="size-4" /></Link></Button>
            </div>
            <div className="mt-12 grid gap-4 md:grid-cols-3">
              {[
                { n: "01", title: "Create a code", text: "Open the desktop dashboard and create a short-lived QR code or six-digit code.", icon: ArrowDownToLine },
                { n: "02", title: "Scan or enter", text: "Open the phone companion page and scan the QR code or type the six digits.", icon: QrCode },
                { n: "03", title: "Verify", text: "Compare the fingerprint on both screens, then approve the phone on the desktop.", icon: Wifi },
              ].map(({ n, title, text, icon: Icon }) => (
                <div key={n} className="relative overflow-hidden rounded-2xl border border-border/70 bg-card/55 p-6 sm:p-7">
                  <div className="flex items-center justify-between"><span className="font-mono text-xs text-teal">{n} / 03</span><Icon className="size-5 text-muted-foreground" /></div>
                  <h3 className="mt-8 text-xl font-semibold">{title}</h3><p className="mt-2 max-w-xs text-sm leading-6 text-muted-foreground">{text}</p>
                  <div className="absolute -bottom-12 -right-7 text-8xl font-semibold tracking-tighter text-white/[.025]">{n}</div>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section id="privacy" className="mx-auto max-w-[1240px] px-5 py-24 sm:px-8 sm:py-32">
          <div className="relative overflow-hidden rounded-[28px] border border-teal/15 bg-gradient-to-br from-teal/[.08] via-card/75 to-violet/[.08] p-7 sm:p-12 lg:p-14">
            <div className="absolute -right-16 -top-20 size-72 rounded-full bg-teal/[.07] blur-3xl" />
            <div className="relative grid items-center gap-10 lg:grid-cols-[1fr_.7fr]">
              <div>
                <div className="mb-5 grid size-12 place-items-center rounded-2xl border border-teal/20 bg-teal/10 text-teal"><LockKeyhole className="size-5" /></div>
                <p className="text-[11px] font-semibold uppercase tracking-[.2em] text-teal">Current privacy scope</p>
                <h2 className="mt-4 max-w-xl text-3xl font-semibold leading-tight tracking-tight sm:text-4xl">Pairing metadata only.<br />No content sync yet.</h2>
                <p className="mt-4 max-w-lg text-sm leading-6 text-muted-foreground">This build stores device IDs, names, public keys and pairing fingerprints on its server. End-to-end encryption for device data is not implemented. Clipboard, files and message content are not collected because those features are not active.</p>
              </div>
              <div className="space-y-3">
                {["One-time pairing code", "Fingerprint is compared before approval", "Anonymous browser session; server stores pairing metadata"].map((item) => <div key={item} className="flex items-center gap-3 rounded-xl border border-white/[.06] bg-black/[.1] px-4 py-3 text-sm"><span className="grid size-6 place-items-center rounded-full bg-teal/15 text-teal"><Check className="size-3.5" /></span>{item}</div>)}
              </div>
            </div>
          </div>
        </section>

        <section className="mx-auto max-w-[900px] px-5 pb-24 sm:px-8 sm:pb-32">
          <div className="text-center"><p className="text-[11px] font-semibold uppercase tracking-[.2em] text-teal">Good questions</p><h2 className="mt-4 text-3xl font-semibold tracking-tight">A few things you might be wondering.</h2></div>
          <div className="mt-9 divide-y divide-border/70 border-y border-border/70">
            {faqs.map(([question, answer], index) => (
              <div key={question}>
                <button className="flex w-full items-center justify-between gap-4 py-5 text-left text-sm font-medium" onClick={() => setOpenFaq(openFaq === index ? null : index)} aria-expanded={openFaq === index}>
                  {question}<ChevronDown className={`size-4 shrink-0 text-muted-foreground transition-transform ${openFaq === index ? "rotate-180" : ""}`} />
                </button>
                {openFaq === index && <p className="max-w-3xl pb-5 pr-8 text-sm leading-6 text-muted-foreground">{answer}</p>}
              </div>
            ))}
          </div>
        </section>
      </main>

      <footer className="border-t border-border/60">
        <div className="mx-auto flex max-w-[1240px] flex-wrap items-center justify-between gap-5 px-5 py-7 sm:px-8">
          <Brand />
          <p className="text-xs text-muted-foreground">A little more flow. A little less friction.</p>
          <div className="flex items-center gap-4 text-xs text-muted-foreground"><Link to="/app/settings" className="hover:text-foreground">Privacy</Link><Link to="/companion" className="hover:text-foreground">Phone app</Link><span>© 2026 ConnectOut</span></div>
        </div>
      </footer>
    </div>
  );
}

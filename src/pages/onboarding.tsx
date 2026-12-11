import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Check, Copy, Fingerprint, LoaderCircle, QrCode } from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import { useApp } from "../app-context";
import { apiRequest, createDeviceId, createPublicKey, fingerprintFor } from "../lib/api";
import { Button } from "../components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "../components/ui/card";

type PairingStatus = "waiting" | "claimed" | "paired" | "expired";

interface PairingSession {
  id: string;
  code: string;
  pairingUrl: string;
  expiresAt: string;
  status: PairingStatus;
  fingerprint?: string | null;
  hostPublicKey: string;
  phone?: {
    id: string;
    name: string;
    platform: string;
    publicKey: string;
  } | null;
}

export default function OnboardingPage() {
  const { sessionReady, connectDevice, lastEvent, refreshDevices } = useApp();
  const [pairing, setPairing] = useState<PairingSession | null>(null);
  const [deviceName, setDeviceName] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);

  const createPairing = useCallback(async () => {
    if (!sessionReady || busy) return;
    setBusy(true);
    setError("");
    try {
      const deviceId = createDeviceId("connectout.desktop-device-id");
      const publicKey = await createPublicKey("connectout.desktop-identity");
      const created = await apiRequest<Omit<PairingSession, "status">>("/pairings", {
        method: "POST",
        body: JSON.stringify({
          deviceId,
          name: "Desktop",
          platform: "desktop",
          publicKey,
        }),
      });
      setPairing({ ...created, status: "waiting" });
      connectDevice(deviceId);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not create a pairing session.");
    } finally {
      setBusy(false);
    }
  }, [busy, connectDevice, sessionReady]);

  useEffect(() => {
    if (!pairing || pairing.status === "paired" || pairing.status === "expired") return;
    let active = true;
    const poll = async () => {
      try {
        const status = await apiRequest<PairingSession>(`/pairings/${pairing.id}/status`);
        if (!active) return;
        if (status.status === "claimed" && status.phone?.publicKey && status.fingerprint) {
          const localFingerprint = await fingerprintFor(pairing.hostPublicKey, status.phone.publicKey);
          if (localFingerprint !== status.fingerprint) {
            setError("The fingerprint did not match. Do not approve this device; generate a new code.");
            return;
          }
          status.fingerprint = localFingerprint;
        }
        setPairing((current) => current?.id === status.id ? { ...current, ...status } : current);
        if (status.status === "paired") await refreshDevices();
      } catch (reason) {
        if (active) setError(reason instanceof Error ? reason.message : "Could not check the pairing status.");
      }
    };
    void poll();
    const timer = window.setInterval(() => void poll(), 1200);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [pairing?.hostPublicKey, pairing?.id, pairing?.status, refreshDevices]);

  const pairingId = pairing?.id;
  useEffect(() => {
    if (!pairingId || !lastEvent || lastEvent.type !== "pairing.claimed" || lastEvent.pairingId !== pairingId) return;
    const rawPhone = lastEvent.phone;
    const phoneFields = rawPhone && typeof rawPhone === "object"
      ? rawPhone as Record<string, unknown>
      : null;
    const hostPublicKey = lastEvent.hostPublicKey;
    const phonePublicKey = lastEvent.phonePublicKey;
    const phone = phoneFields &&
      typeof phoneFields.id === "string" &&
      typeof phoneFields.name === "string" &&
      typeof phoneFields.platform === "string" &&
      typeof phonePublicKey === "string"
      ? {
          id: phoneFields.id,
          name: phoneFields.name,
          platform: phoneFields.platform,
          publicKey: phonePublicKey,
        }
      : null;
    const eventFingerprint = lastEvent.fingerprint;
    if (!phone || typeof hostPublicKey !== "string" || typeof phonePublicKey !== "string" ||
        typeof eventFingerprint !== "string") {
      setError("The phone sent an incomplete pairing proof. Generate a new code and try again.");
      return;
    }
    void fingerprintFor(hostPublicKey, phonePublicKey).then((localFingerprint) => {
      if (localFingerprint !== eventFingerprint) {
        setError("The fingerprint did not match. Do not approve this device; generate a new code.");
        return;
      }
      setPairing((current) => current?.id === pairingId
        ? { ...current, status: "claimed", fingerprint: localFingerprint, phone }
        : current);
    }).catch((reason: unknown) => {
      setError(reason instanceof Error ? reason.message : "Could not verify the phone fingerprint.");
    });
  }, [lastEvent, pairingId]);

  const approve = async () => {
    if (!pairing?.fingerprint || !pairing.phone) return;
    const phoneName = deviceName.trim() || pairing.phone.name;
    setBusy(true);
    setError("");
    try {
      await apiRequest(`/pairings/${pairing.id}/approve`, {
        method: "POST",
        body: JSON.stringify({
          fingerprint: pairing.fingerprint,
          name: phoneName,
        }),
      });
      setPairing((current) => current
        ? { ...current, status: "paired", phone: current.phone ? { ...current.phone, name: phoneName } : null }
        : current);
      await refreshDevices();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not approve this phone.");
    } finally {
      setBusy(false);
    }
  };

  const copyCode = async () => {
    if (!pairing) return;
    try {
      await navigator.clipboard.writeText(pairing.code);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      setError("Clipboard access is unavailable. You can still type the code shown here.");
    }
  };

  const step = pairing?.status === "paired" ? 3 : pairing?.status === "claimed" ? 2 : 1;

  return (
    <main className="mx-auto w-full max-w-3xl px-4 py-10 sm:px-6">
      <div className="mb-8 flex items-center justify-between">
        <Link className="text-sm text-muted-foreground hover:text-foreground" to="/app/overview">← Back to devices</Link>
        <span className="text-xs text-muted-foreground">Pairing stays on this device</span>
      </div>
      <Card className="border-white/10 bg-card/90 shadow-2xl shadow-cyan-950/10">
        <CardHeader className="space-y-5">
          <div className="flex items-center gap-3">
            <div className="rounded-xl bg-primary/10 p-3 text-primary"><QrCode className="h-5 w-5" /></div>
            <div>
              <CardTitle className="text-2xl">Pair your phone</CardTitle>
              <CardDescription className="mt-1">Connect this browser to the ConnectOut phone companion.</CardDescription>
            </div>
          </div>
          <ol className="grid grid-cols-3 gap-2 text-center text-xs">
            {["Create code", "Compare fingerprint", "Connected"].map((label, index) => {
              const active = step >= index + 1;
              return (
                <li key={label} className={`rounded-lg border px-2 py-2 ${active ? "border-primary/40 bg-primary/5 text-foreground" : "border-border text-muted-foreground"}`}>
                  <span className="mr-1.5 font-mono">{index + 1}</span>{label}
                </li>
              );
            })}
          </ol>
        </CardHeader>
        <CardContent className="space-y-6">
          {!pairing && (
            <div className="space-y-4 rounded-xl border border-border bg-background/40 p-5">
              <p className="text-sm leading-6 text-muted-foreground">
                Scan the one-time QR code from your phone or enter its six-digit code. Pairing uses a short-lived code and a public-key fingerprint; approve only when both screens show the same fingerprint.
              </p>
              <Button onClick={() => void createPairing()} disabled={!sessionReady || busy} className="w-full sm:w-auto">
                {busy || !sessionReady ? <LoaderCircle className="mr-2 h-4 w-4 animate-spin" /> : <QrCode className="mr-2 h-4 w-4" />}
                {sessionReady ? "Create pairing code" : "Connecting to pairing service…"}
              </Button>
            </div>
          )}

          {pairing?.status === "waiting" && (
            <div className="grid gap-6 sm:grid-cols-[minmax(0,1fr)_220px] sm:items-center">
              <div className="space-y-5">
                <div>
                  <p className="mb-2 text-sm font-medium">Enter this code on your phone</p>
                  <div className="flex items-center gap-2">
                    <code data-testid="pair-code" className="rounded-lg border border-border bg-background px-4 py-2 font-mono text-3xl tracking-[0.3em]">{pairing.code}</code>
                    <Button variant="outline" size="icon" aria-label="Copy pairing code" onClick={() => void copyCode()}>
                      {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                    </Button>
                  </div>
                </div>
                <div className="flex items-center gap-2 text-sm text-muted-foreground" role="status">
                  <span className="h-2 w-2 animate-pulse rounded-full bg-primary" />
                  Waiting for phone…
                </div>
                <p data-testid="pairing-url" className="break-all text-xs text-muted-foreground">{pairing.pairingUrl}</p>
              </div>
              <div className="mx-auto rounded-2xl bg-white p-3">
                <QRCodeSVG value={pairing.pairingUrl} size={188} level="M" />
              </div>
            </div>
          )}

          {pairing?.status === "claimed" && (
            <div className="space-y-5">
              <div className="flex items-start gap-3 rounded-xl border border-primary/30 bg-primary/5 p-4">
                <Fingerprint className="mt-0.5 h-5 w-5 shrink-0 text-primary" />
                <div className="min-w-0">
                  <p className="font-medium">Compare the fingerprint on both screens</p>
                  <p className="mt-1 text-sm text-muted-foreground">Phone: {pairing.phone?.name} ({pairing.phone?.platform})</p>
                  <code data-testid="pair-fingerprint" className="mt-3 block break-all font-mono text-sm text-primary">{pairing.fingerprint}</code>
                </div>
              </div>
              <div className="space-y-2">
                <label htmlFor="phone-device-name" className="text-sm font-medium">Name this phone</label>
                <input
                  id="phone-device-name"
                  value={deviceName || pairing.phone?.name || ""}
                  onChange={(event) => setDeviceName(event.target.value)}
                  className="flex h-10 w-full rounded-xl border border-border bg-background px-3 text-sm outline-none transition focus-visible:ring-2 focus-visible:ring-ring"
                />
                <p className="text-xs text-muted-foreground">The fingerprint must match exactly on your phone before you approve.</p>
              </div>
              <Button onClick={() => void approve()} disabled={busy || !pairing.fingerprint} className="w-full sm:w-auto">
                {busy && <LoaderCircle className="mr-2 h-4 w-4 animate-spin" />}
                Approve paired phone
              </Button>
            </div>
          )}

          {pairing?.status === "paired" && (
            <div className="space-y-4 rounded-xl border border-emerald-500/30 bg-emerald-500/5 p-5">
              <div className="flex items-center gap-3">
                <Check className="h-6 w-6 text-emerald-500" />
                <div>
                  <p className="font-semibold">Phone paired</p>
                  <p className="text-sm text-muted-foreground">{pairing.phone?.name} is now linked to this browser.</p>
                </div>
              </div>
              <code className="block break-all font-mono text-xs text-muted-foreground">{pairing.fingerprint}</code>
              <Button asChild><Link to="/app/overview">View paired devices</Link></Button>
            </div>
          )}

          {pairing?.status === "expired" && (
            <div className="rounded-xl border border-amber-500/30 bg-amber-500/5 p-4 text-sm">
              This code expired. Create a new code to continue.
              <Button className="ml-3" variant="outline" onClick={() => void createPairing()}>Create new code</Button>
            </div>
          )}

          {error && <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm text-destructive">{error}</p>}
        </CardContent>
      </Card>
    </main>
  );
}

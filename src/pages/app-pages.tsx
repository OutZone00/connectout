import { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import {
  Check,
  CircleHelp,
  Fingerprint,
  LoaderCircle,
  LockKeyhole,
  QrCode,
  RefreshCw,
  Smartphone,
  Wifi,
  X,
} from "lucide-react";
import { useApp, type PairedDevice } from "../app-context";
import { apiRequest, createDeviceId, createPublicKey, fingerprintFor } from "../lib/api";
import { Button } from "../components/ui/button";
import { ComingSoonCard, PageHeading } from "../components/common";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "../components/ui/card";

type PairingStatus = "claimed" | "paired" | "expired";

interface PairingState {
  pairingId: string;
  deviceId: string;
  status: PairingStatus;
  fingerprint: string;
  hostPublicKey: string;
  phoneName: string;
}

interface PairingStatusResponse {
  id: string;
  status: PairingStatus | "waiting";
  fingerprint?: string | null;
}

function DeviceRow({ device, onRevoke }: { device: PairedDevice; onRevoke: (device: PairedDevice) => void }) {
  return (
    <div className="flex flex-wrap items-center gap-4 rounded-xl border border-border/70 bg-background/45 p-4">
      <span className="grid size-10 place-items-center rounded-xl bg-primary/10 text-primary"><Smartphone className="size-5" /></span>
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium">{device.name}</p>
        <p className="mt-1 text-xs text-muted-foreground">{device.platform} · Paired {new Date(device.pairedAt).toLocaleString()}</p>
        {device.fingerprint && <code className="mt-2 block break-all font-mono text-[11px] text-muted-foreground">{device.fingerprint}</code>}
      </div>
      <span className={`inline-flex items-center gap-2 text-xs ${device.state === "connected" ? "text-emerald-400" : "text-muted-foreground"}`}>
        <span className={`size-2 rounded-full ${device.state === "connected" ? "bg-emerald-400" : "bg-muted-foreground/50"}`} />
        {device.state === "connected" ? "Connected" : "Disconnected"}
      </span>
      <Button variant="outline" size="sm" onClick={() => onRevoke(device)}>Revoke</Button>
    </div>
  );
}

export function OverviewPage() {
  const { devices, loading, refreshDevices } = useApp();
  const revoke = useRevokeControls();
  return (
    <>
      <PageHeading
        eyebrow="Your workspace"
        title="Paired devices"
        description="Devices currently paired with this browser session."
        actions={<Button asChild><Link to="/onboarding"><QrCode className="size-4" /> Pair a phone</Link></Button>}
      />
      {loading ? (
        <div className="space-y-3" aria-label="Loading devices">
          {[0, 1].map((item) => <div key={item} className="h-[76px] animate-pulse rounded-xl border border-border bg-card/60" />)}
        </div>
      ) : devices.length ? (
        <div className="space-y-3">
          {devices.map((device) => <DeviceRow key={device.id} device={device} onRevoke={revoke.setTarget} />)}
          {revoke.target && (
            <div role="alertdialog" aria-label="Confirm device revocation" className="rounded-xl border border-rose-400/25 bg-rose-400/[.06] p-4">
              <p className="text-sm">Revoke <strong>{revoke.target.name}</strong>? Its current connection will be closed.</p>
              <div className="mt-3 flex gap-2">
                <Button variant="destructive" size="sm" onClick={() => void revoke.confirm()} disabled={revoke.busy}>
                  {revoke.busy && <LoaderCircle className="size-3.5 animate-spin" />} Revoke device
                </Button>
                <Button size="sm" variant="outline" onClick={() => revoke.setTarget(null)}>Cancel</Button>
              </div>
            </div>
          )}
          {revoke.error && <p role="alert" className="text-sm text-destructive">{revoke.error}</p>}
        </div>
      ) : (
        <Card>
          <CardContent className="flex flex-col items-center px-6 py-12 text-center">
            <span className="mb-4 grid size-12 place-items-center rounded-2xl bg-primary/10 text-primary"><Smartphone className="size-6" /></span>
            <h2 className="text-lg font-semibold">No phone paired yet</h2>
            <p className="mt-2 max-w-md text-sm leading-6 text-muted-foreground">Create a short-lived pairing code, scan it from your phone browser, then compare the fingerprint on both screens.</p>
            <Button className="mt-5" asChild><Link to="/onboarding"><QrCode className="size-4" /> Start pairing</Link></Button>
          </CardContent>
        </Card>
      )}
      {!loading && devices.length > 0 && (
        <Button className="mt-4" size="sm" variant="outline" onClick={() => void refreshDevices()}><RefreshCw className="size-3.5" /> Refresh device status</Button>
      )}
    </>
  );
}

function useRevokeControls() {
  const { revokeDevice } = useApp();
  const [target, setTarget] = useState<PairedDevice | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const confirm = async () => {
    if (!target || busy) return;
    setBusy(true);
    setError("");
    try {
      await revokeDevice(target.id);
      setTarget(null);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not revoke this device.");
    } finally {
      setBusy(false);
    }
  };
  return { target, setTarget, error, busy, confirm };
}

export function SettingsPage() {
  const { devices, loading } = useApp();
  const revoke = useRevokeControls();
  return (
    <>
      <PageHeading eyebrow="Manage" title="Settings & security" description="Review devices paired to this browser and revoke access you no longer want." />
      <div className="grid gap-5 lg:grid-cols-[1.25fr_.75fr]">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2"><Fingerprint className="size-4 text-primary" /> Paired devices</CardTitle>
            <CardDescription>Fingerprints are saved with paired-device records.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {loading ? <p className="text-sm text-muted-foreground">Loading devices…</p> :
              devices.length ? devices.map((device) => (
                <DeviceRow key={device.id} device={device} onRevoke={revoke.setTarget} />
              )) : <p className="rounded-xl border border-dashed border-border p-5 text-sm text-muted-foreground">No paired devices. <Link className="text-primary underline-offset-4 hover:underline" to="/onboarding">Pair a phone</Link>.</p>}
            {revoke.target && (
              <div role="alertdialog" aria-label="Confirm device revocation" className="rounded-xl border border-rose-400/25 bg-rose-400/[.06] p-4">
                <p className="text-sm">Revoke <strong>{revoke.target.name}</strong>? Its current connection will be closed.</p>
                <div className="mt-3 flex gap-2">
                  <Button variant="destructive" size="sm" onClick={() => void revoke.confirm()} disabled={revoke.busy}>
                    {revoke.busy && <LoaderCircle className="size-3.5 animate-spin" />} Revoke device
                  </Button>
                  <Button size="sm" variant="outline" onClick={() => revoke.setTarget(null)}>Cancel</Button>
                </div>
              </div>
            )}
            {revoke.error && <p role="alert" className="text-sm text-destructive">{revoke.error}</p>}
          </CardContent>
        </Card>
        <div className="space-y-5">
          <Card>
            <CardHeader><CardTitle className="flex items-center gap-2"><LockKeyhole className="size-4 text-primary" /> What is protected today?</CardTitle></CardHeader>
            <CardContent className="space-y-3 text-sm leading-6 text-muted-foreground">
              <p>The pairing code expires and is single-use. The verified public-key fingerprint is stored with the paired device.</p>
              <p>Pairing data is stored by this server. End-to-end encryption for device data transfer is not implemented yet.</p>
              <p>This prototype uses an anonymous browser session cookie; clearing browser storage can make the original device list inaccessible.</p>
            </CardContent>
          </Card>
          <ComingSoonCard feature="Theme, language and connection preferences" />
        </div>
      </div>
    </>
  );
}

export function NotificationsPage() {
  return <><PageHeading eyebrow="Phone apps" title="Notifications" description="Browser-based ConnectOut cannot read notifications from other phone apps." /><ComingSoonCard feature="Notification mirroring requires the native Android companion app. iOS does not provide a public API for mirroring other apps' notifications." /></>;
}

export function ClipboardPage() {
  return <><PageHeading eyebrow="Share between devices" title="Clipboard" description="Clipboard history and sync are not connected in this build." /><ComingSoonCard feature="Clipboard sync is coming soon. This page does not read or store clipboard contents." /></>;
}

export function FilesPage() {
  return <><PageHeading eyebrow="Transfers" title="Files" description="File transfer is not connected in this build." /><ComingSoonCard feature="File transfer is coming soon. No files are uploaded or stored by this app yet." /></>;
}

export function RemotePage() {
  return <><PageHeading eyebrow="Control" title="Remote" description="Remote input requires a desktop helper and is not connected yet." /><ComingSoonCard feature="Touchpad, keyboard and media controls are coming soon. No OS input events are sent." /></>;
}

export function FindPhonePage() {
  return <><PageHeading eyebrow="Locate" title="Find my phone" description="This page cannot contact or locate your phone yet." /><ComingSoonCard feature="Find my phone is coming soon. Location is not requested or collected." /></>;
}

export function PluginsPage() {
  return <><PageHeading eyebrow="Capabilities" title="Plugins" description="Only browser-based device pairing is available in this build." /><ComingSoonCard feature="Notifications, messaging, calls, email, calendar and native integrations are not available in a phone browser." /></>;
}

export function CompanionPage() {
  const { sessionReady, connectDevice, refreshDevices } = useApp();
  const [platform] = useState<"Android" | "iOS">(() =>
    /iPhone|iPad|iPod/i.test(navigator.userAgent) ? "iOS" : "Android",
  );
  const [deviceName, setDeviceName] = useState("Phone companion");
  const [code, setCode] = useState("");
  const [scanning, setScanning] = useState(false);
  const [claiming, setClaiming] = useState(false);
  const [error, setError] = useState("");
  const [pairing, setPairing] = useState<PairingState | null>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const autoClaimAttempted = useRef(false);

  const claim = useCallback(async (pairingCode?: string, token?: string) => {
    if (!sessionReady || claiming) return;
    setClaiming(true);
    setError("");
    try {
      const deviceId = createDeviceId("connectout.phone-device-id");
      const publicKey = await createPublicKey("connectout.phone-identity");
      const response = await apiRequest<{
        pairingId: string;
        status: "claimed";
        fingerprint: string;
        hostPublicKey: string;
      }>("/pairings/claim", {
        method: "POST",
        body: JSON.stringify({
          ...(pairingCode ? { code: pairingCode } : {}),
          ...(token ? { token } : {}),
          deviceId,
          name: deviceName.trim() || "Phone",
          platform,
          publicKey,
        }),
      });
      const localFingerprint = await fingerprintFor(response.hostPublicKey, publicKey);
      if (localFingerprint !== response.fingerprint) {
        throw new Error("The server fingerprint did not match. Do not approve this pairing.");
      }
      setPairing({
        pairingId: response.pairingId,
        deviceId,
        status: "claimed",
        fingerprint: localFingerprint,
        hostPublicKey: response.hostPublicKey,
        phoneName: deviceName.trim() || "Phone",
      });
      setCode("");
      window.history.replaceState({}, "", `${import.meta.env.BASE_URL}companion`);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not claim this pairing code.");
    } finally {
      setClaiming(false);
    }
  }, [claiming, deviceName, platform, sessionReady]);

  useEffect(() => {
    const token = new URLSearchParams(window.location.hash.slice(1)).get("pair");
    if (!token || !sessionReady || autoClaimAttempted.current) return;
    autoClaimAttempted.current = true;
    void claim(undefined, token);
  }, [claim, sessionReady]);

  useEffect(() => {
    if (!pairing || pairing.status !== "claimed") return;
    let active = true;
    const poll = async () => {
      try {
        const status = await apiRequest<PairingStatusResponse>(`/pairings/${pairing.pairingId}/status`);
        if (!active) return;
        if (status.status === "expired") {
          setPairing((current) => current ? { ...current, status: "expired" } : current);
        } else if (status.status === "paired") {
          setPairing((current) => current ? { ...current, status: "paired" } : current);
          connectDevice(pairing.deviceId);
          await refreshDevices();
        }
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
  }, [connectDevice, pairing, refreshDevices]);

  useEffect(() => {
    if (!scanning) return;
    let active = true;
    let stream: MediaStream | null = null;
    let frame = 0;
    let decodeQr: typeof import("jsqr").default | null = null;
    const canvas = document.createElement("canvas");
    const context = canvas.getContext("2d", { willReadFrequently: true });

    const startCamera = async () => {
      if (!navigator.mediaDevices?.getUserMedia || !context || !videoRef.current) {
        throw new Error("Camera scanning is unavailable in this browser. Enter the six-digit code instead.");
      }
      decodeQr = (await import("jsqr")).default;
      stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: "environment" } }, audio: false });
      if (!active) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }
      videoRef.current.srcObject = stream;
      await videoRef.current.play();
      const scanFrame = () => {
        if (!active || !videoRef.current || !context) return;
        const video = videoRef.current;
        if (video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA && video.videoWidth > 0) {
          canvas.width = video.videoWidth;
          canvas.height = video.videoHeight;
          context.drawImage(video, 0, 0, canvas.width, canvas.height);
          const image = context.getImageData(0, 0, canvas.width, canvas.height);
          const result = decodeQr?.(image.data, image.width, image.height, { inversionAttempts: "attemptBoth" });
          if (result) {
            try {
              const scannedUrl = new URL(result.data);
              const token = new URLSearchParams(scannedUrl.hash.slice(1)).get("pair")
                ?? scannedUrl.searchParams.get("pair");
              if (!token) throw new Error("This QR code is not a ConnectOut pairing code.");
              setScanning(false);
              void claim(undefined, token);
              return;
            } catch (reason) {
              setError(reason instanceof Error ? reason.message : "Could not read the pairing QR code.");
            }
          }
        }
        frame = window.requestAnimationFrame(scanFrame);
      };
      scanFrame();
    };

    void startCamera().catch((reason: unknown) => {
      if (!active) return;
      setError(reason instanceof Error ? reason.message : "Could not start the camera.");
      setScanning(false);
    });
    return () => {
      active = false;
      window.cancelAnimationFrame(frame);
      stream?.getTracks().forEach((track) => track.stop());
      if (videoRef.current) videoRef.current.srcObject = null;
    };
  }, [claim, scanning]);

  const submitCode = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!/^\d{6}$/.test(code)) {
      setError("Enter all six digits from the desktop.");
      return;
    }
    void claim(code);
  };

  return (
    <main className="mx-auto min-h-screen w-full max-w-xl px-4 py-8 sm:px-6">
      <header className="mb-7 flex items-center justify-between">
        <Link to="/" className="flex items-center gap-2 font-semibold tracking-tight"><span className="grid size-8 place-items-center rounded-xl bg-primary/15 text-primary"><Wifi className="size-4" /></span>connect<span className="-ml-2 text-primary">out</span></Link>
        <span className="rounded-full border border-border px-3 py-1 text-xs text-muted-foreground">{platform} browser</span>
      </header>
      <Card className="border-white/10 bg-card/90 shadow-2xl">
        <CardHeader>
          <CardTitle className="text-2xl">Phone companion</CardTitle>
          <CardDescription>Pair this phone browser with your desktop. This browser cannot access other apps' notifications, SMS, calls or contacts.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          {!pairing && (
            <>
              <div className="space-y-2">
                <label htmlFor="phone-name" className="text-sm font-medium">Device name</label>
                <input id="phone-name" value={deviceName} onChange={(event) => setDeviceName(event.target.value)} className="flex h-10 w-full rounded-xl border border-border bg-background px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring" />
              </div>
              <form className="space-y-3" onSubmit={submitCode}>
                <label htmlFor="pairing-code" className="text-sm font-medium">Six-digit pairing code</label>
                <div className="flex gap-2">
                  <input
                    id="pairing-code"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    maxLength={6}
                    value={code}
                    onChange={(event) => setCode(event.target.value.replace(/\D/g, "").slice(0, 6))}
                    placeholder="000000"
                    className="min-w-0 flex-1 rounded-xl border border-border bg-background px-4 py-3 text-center font-mono text-2xl tracking-[.35em] outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  />
                  <Button type="submit" disabled={!sessionReady || claiming || code.length !== 6}>
                    {claiming ? <LoaderCircle className="size-4 animate-spin" /> : "Pair"}
                  </Button>
                </div>
              </form>
              <div className="relative py-1 text-center text-xs text-muted-foreground before:absolute before:left-0 before:right-0 before:top-1/2 before:border-t before:border-border">
                <span className="relative bg-card px-3">or scan the desktop QR</span>
              </div>
              {!scanning ? (
                <Button variant="outline" className="w-full" onClick={() => { setError(""); setScanning(true); }} disabled={!sessionReady || claiming}>
                  <QrCode className="size-4" /> Scan pairing QR
                </Button>
              ) : (
                <div className="space-y-3">
                  <video ref={videoRef} className="aspect-video w-full rounded-xl bg-black object-cover" muted playsInline aria-label="Camera view for scanning pairing QR code" />
                  <Button variant="outline" className="w-full" onClick={() => setScanning(false)}><X className="size-4" /> Stop camera</Button>
                </div>
              )}
              {!sessionReady && <p className="text-center text-xs text-muted-foreground">Connecting to pairing service…</p>}
            </>
          )}

          {pairing && (
            <div className="space-y-5">
              <div className="rounded-xl border border-primary/30 bg-primary/5 p-4">
                <div className="flex items-center gap-2 font-medium">
                  {pairing.status === "paired" ? <Check className="size-4 text-emerald-400" /> : <LoaderCircle className="size-4 animate-spin text-primary" />}
                  {pairing.status === "paired" ? "Phone paired" : pairing.status === "expired" ? "Pairing code expired" : "Waiting for desktop approval"}
                </div>
                <p className="mt-2 text-sm text-muted-foreground">
                  {pairing.status === "paired"
                    ? "The verified device link is active. Clipboard, files and other sync features are not implemented yet."
                    : pairing.status === "expired"
                      ? "Ask the desktop to generate a new pairing code."
                      : "Compare this fingerprint with the one shown on the desktop before it is approved."}
                </p>
              </div>
              <div>
                <p className="mb-2 text-xs font-medium uppercase tracking-wide text-muted-foreground">Verified fingerprint</p>
                <code data-testid="companion-fingerprint" className="block break-all rounded-lg border border-border bg-background p-3 font-mono text-xs text-primary">{pairing.fingerprint}</code>
              </div>
              {pairing.status === "expired" && <Button variant="outline" onClick={() => setPairing(null)}>Enter a new code</Button>}
            </div>
          )}

          {error && <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm text-destructive">{error}</p>}
          <div className="rounded-xl border border-border/70 bg-background/35 p-4">
            <p className="mb-3 text-xs font-medium uppercase tracking-wide text-muted-foreground">Not available in a browser</p>
            <ul className="space-y-2 text-sm text-muted-foreground">
              {["Notifications from other apps", "SMS, phone calls and contacts", "Clipboard history or file sync"].map((item) => <li key={item} className="flex items-center gap-2"><CircleHelp className="size-3.5 shrink-0" />{item}</li>)}
            </ul>
          </div>
        </CardContent>
      </Card>
      <div className="mt-4 flex justify-center">
        <Link className="text-xs text-muted-foreground underline-offset-4 hover:text-foreground hover:underline" to="/app/overview">Manage paired devices on this browser</Link>
      </div>
    </main>
  );
}

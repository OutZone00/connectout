import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { apiRequest, connectDeviceSocket, type ServerEvent, type SocketState } from "./lib/api";

export interface PairedDevice {
  id: string;
  name: string;
  platform: "Android" | "iOS";
  kind: "phone";
  publicKey: string;
  fingerprint: string | null;
  pairedAt: string;
  lastSeenAt: string | null;
  state: "connected" | "disconnected";
}

type Toast = { id: number; message: string };

interface AppContextValue {
  devices: PairedDevice[];
  sessionReady: boolean;
  loading: boolean;
  error: string | null;
  socketState: SocketState;
  lastEvent: ServerEvent | null;
  theme: "dark" | "light";
  toasts: Toast[];
  refreshDevices: () => Promise<void>;
  connectDevice: (deviceId: string) => void;
  revokeDevice: (deviceId: string) => Promise<void>;
  toggleTheme: () => void;
  toast: (message: string) => void;
  dismissToast: (id: number) => void;
}

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({ children }: { children: ReactNode }) {
  const [devices, setDevices] = useState<PairedDevice[]>([]);
  const [sessionReady, setSessionReady] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [socketDeviceId, setSocketDeviceId] = useState<string | null>(null);
  const [socketState, setSocketState] = useState<SocketState>("disconnected");
  const [lastEvent, setLastEvent] = useState<ServerEvent | null>(null);
  const [theme, setTheme] = useState<"dark" | "light">("dark");
  const [toasts, setToasts] = useState<Toast[]>([]);

  const refreshDevices = useCallback(async () => {
    try {
      const result = await apiRequest<{ devices: PairedDevice[] }>("/devices");
      setDevices(result.devices);
      setError(null);
    } catch (requestError) {
      const message = requestError instanceof Error ? requestError.message : "Could not load paired devices.";
      setError(message);
      throw requestError;
    } finally {
      setLoading(false);
    }
  }, []);

  const connectDevice = useCallback((deviceId: string) => {
    setSocketDeviceId(deviceId);
  }, []);

  useEffect(() => {
    let active = true;
    const initialize = async () => {
      try {
        await apiRequest<{ userId: string }>("/session");
        if (!active) return;
        setSessionReady(true);
        await refreshDevices();
        const storageKey = window.location.pathname === `${import.meta.env.BASE_URL}companion`
          ? "connectout.phone-device-id"
          : "connectout.desktop-device-id";
        const deviceId = localStorage.getItem(storageKey);
        if (active && deviceId) setSocketDeviceId(deviceId);
      } catch (requestError) {
        const message = requestError instanceof Error ? requestError.message : "Could not start a ConnectOut session.";
        if (active) {
          setError(message);
          setLoading(false);
        }
      }
    };

    void initialize();
    const onDevicesUpdated = () => { void refreshDevices(); };
    window.addEventListener("connectout:devices-updated", onDevicesUpdated);
    return () => {
      active = false;
      window.removeEventListener("connectout:devices-updated", onDevicesUpdated);
    };
  }, [refreshDevices]);

  useEffect(() => {
    if (!socketDeviceId) return;
    return connectDeviceSocket(
      socketDeviceId,
      (event) => {
        setLastEvent(event);
        if (event.type === "devices.updated") void refreshDevices();
      },
      setSocketState,
    );
  }, [socketDeviceId, refreshDevices]);

  useEffect(() => {
    document.documentElement.classList.toggle("light", theme === "light");
  }, [theme]);

  const toast = useCallback((message: string) => {
    const id = Date.now() + Math.random();
    setToasts((items) => [...items, { id, message }]);
    window.setTimeout(() => setToasts((items) => items.filter((item) => item.id !== id)), 3200);
  }, []);

  const revokeDevice = useCallback(async (deviceId: string) => {
    await apiRequest<void>(`/devices/${encodeURIComponent(deviceId)}`, { method: "DELETE" });
    await refreshDevices();
    toast("Device revoked.");
  }, [refreshDevices, toast]);

  const value = useMemo<AppContextValue>(() => ({
    devices,
    sessionReady,
    loading,
    error,
    socketState,
    lastEvent,
    theme,
    toasts,
    refreshDevices,
    connectDevice,
    revokeDevice,
    toggleTheme: () => setTheme((current) => current === "dark" ? "light" : "dark"),
    toast,
    dismissToast: (id) => setToasts((items) => items.filter((item) => item.id !== id)),
  }), [devices, sessionReady, loading, error, socketState, lastEvent, theme, toasts, refreshDevices, connectDevice, revokeDevice, toast]);

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp(): AppContextValue {
  const context = useContext(AppContext);
  if (!context) throw new Error("useApp must be used within AppProvider");
  return context;
}

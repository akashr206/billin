"use client";

import { useSyncExternalStore } from "react";
import { buildWaMeShareUrl, buildWaMeUrl } from "./bill-message.mjs";
import type { BillTargetType } from "./ledger-math.mjs";

export type DeliveryMode = "auto" | "extension" | "wa_me";

export interface PrepareBillResponse {
    success?: boolean;
    error?: string;
    targetType?: BillTargetType;
    verifiedPhone?: string;
    verifiedGroup?: string;
    contactName?: string;
}

export interface SentDispatchEvent {
    dispatchId: string;
    phone: string | null;
    sentAt: string;
}

interface ChromePort {
    onMessage: {
        addListener: (listener: (msg: unknown) => void) => void;
        removeListener: (listener: (msg: unknown) => void) => void;
    };
    onDisconnect: {
        addListener: (listener: () => void) => void;
    };
    disconnect: () => void;
}

interface ChromeRuntimeApi {
    lastError?: { message?: string };
    sendMessage: (
        extensionId: string,
        message: unknown,
        callback: (response?: unknown) => void,
    ) => void;
    connect?: (
        extensionId: string,
        connectInfo?: { name?: string },
    ) => ChromePort;
}

interface WindowWithChrome extends Window {
    chrome?: {
        runtime?: ChromeRuntimeApi;
    };
}

const EXT_STORAGE_KEY = "billin_extension_id";
const MODE_STORAGE_KEY = "billin_delivery_mode";
const COUNTRY_STORAGE_KEY = "billin_country_code";
const CONFIG_EVENT = "billin-whatsapp-config-change";

const DEFAULT_EXTENSION_ID = process.env.NEXT_PUBLIC_EXTENSION_ID ?? "";
const DEFAULT_COUNTRY_CODE = "91";

let cachedSnapshotStr = "";
let cachedSnapshotObj: {
    extensionId: string;
    deliveryMode: DeliveryMode;
    countryCode: string;
} = {
    extensionId: DEFAULT_EXTENSION_ID,
    deliveryMode: "auto",
    countryCode: DEFAULT_COUNTRY_CODE,
};

const SERVER_SNAPSHOT = cachedSnapshotObj;
const subscribeNoop = () => () => {};
const getClientHydrated = () => true;
const getServerHydrated = () => false;

function subscribeConfig(onStoreChange: () => void): () => void {
    window.addEventListener("storage", onStoreChange);
    window.addEventListener(CONFIG_EVENT, onStoreChange);
    return () => {
        window.removeEventListener("storage", onStoreChange);
        window.removeEventListener(CONFIG_EVENT, onStoreChange);
    };
}

function getConfigSnapshot() {
    const extensionId =
        window.localStorage.getItem(EXT_STORAGE_KEY) ?? DEFAULT_EXTENSION_ID;
    const rawMode = window.localStorage.getItem(MODE_STORAGE_KEY);
    const deliveryMode: DeliveryMode =
        rawMode === "extension" || rawMode === "wa_me" ? rawMode : "auto";
    const countryCode =
        window.localStorage.getItem(COUNTRY_STORAGE_KEY) ??
        DEFAULT_COUNTRY_CODE;

    const nextStr = `${extensionId}|${deliveryMode}|${countryCode}`;
    if (nextStr !== cachedSnapshotStr) {
        cachedSnapshotStr = nextStr;
        cachedSnapshotObj = { extensionId, deliveryMode, countryCode };
    }
    return cachedSnapshotObj;
}

function getServerConfigSnapshot() {
    return SERVER_SNAPSHOT;
}

export function setStoredExtensionId(value: string) {
    window.localStorage.setItem(EXT_STORAGE_KEY, value);
    window.dispatchEvent(new Event(CONFIG_EVENT));
}

export function setStoredDeliveryMode(value: DeliveryMode) {
    window.localStorage.setItem(MODE_STORAGE_KEY, value);
    window.dispatchEvent(new Event(CONFIG_EVENT));
}

export function setStoredCountryCode(value: string) {
    window.localStorage.setItem(COUNTRY_STORAGE_KEY, value.replace(/\D+/g, ""));
    window.dispatchEvent(new Event(CONFIG_EVENT));
}

export function useWhatsAppConfig() {
    const hydrated = useSyncExternalStore(
        subscribeNoop,
        getClientHydrated,
        getServerHydrated,
    );
    const config = useSyncExternalStore(
        subscribeConfig,
        getConfigSnapshot,
        getServerConfigSnapshot,
    );

    const effectiveChannel: "extension" | "wa_me" = !hydrated
        ? config.deliveryMode === "extension"
            ? "extension"
            : "wa_me"
        : resolveEffectiveChannel(config.deliveryMode);

    return {
        ...config,
        hydrated,
        effectiveChannel,
        setExtensionId: setStoredExtensionId,
        setDeliveryMode: setStoredDeliveryMode,
        setCountryCode: setStoredCountryCode,
    };
}

export function isMobileBrowser(): boolean {
    if (typeof window === "undefined") return false;
    const ua = window.navigator.userAgent || "";
    if (
        /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(
            ua,
        )
    ) {
        return true;
    }
    const coarsePointer = window.matchMedia?.("(pointer: coarse)").matches;
    return Boolean(coarsePointer && window.innerWidth < 900);
}

export function isExtensionMessagingAvailable(): boolean {
    if (typeof window === "undefined") return false;
    const runtime = (window as WindowWithChrome).chrome?.runtime;
    return Boolean(runtime && typeof runtime.sendMessage === "function");
}

export function resolveEffectiveChannel(
    deliveryMode: DeliveryMode,
): "extension" | "wa_me" {
    if (deliveryMode === "wa_me") return "wa_me";
    if (deliveryMode === "extension") return "extension";
    if (isMobileBrowser() || !isExtensionMessagingAvailable()) {
        return "wa_me";
    }
    return "extension";
}

export function openWaMeSync(
    phone: string,
    message: string,
    countryCode = DEFAULT_COUNTRY_CODE,
): string {
    const url = buildWaMeUrl(phone, message, countryCode);
    const opened = window.open(url, "_blank", "noopener,noreferrer");
    if (!opened) {
        const link = document.createElement("a");
        link.href = url;
        link.target = "_blank";
        link.rel = "noopener noreferrer";
        document.body.appendChild(link);
        link.click();
        link.remove();
    }
    return url;
}

export function openWaMeGroupShareSync(message: string): string {
    try {
        void window.navigator.clipboard?.writeText(message).catch(() => undefined);
    } catch {
        // Clipboard permission is optional; wa.me share URL still pre-fills text
    }

    const url = buildWaMeShareUrl(message);
    const opened = window.open(url, "_blank", "noopener,noreferrer");
    if (!opened) {
        const link = document.createElement("a");
        link.href = url;
        link.target = "_blank";
        link.rel = "noopener noreferrer";
        document.body.appendChild(link);
        link.click();
        link.remove();
    }
    return url;
}

export function sendBillToExtension(params: {
    extensionId: string;
    targetType?: BillTargetType;
    phone?: string | null;
    groupName?: string | null;
    message: string;
    dispatchId?: string;
}): Promise<PrepareBillResponse> {
    const {
        extensionId,
        targetType = "phone",
        phone,
        groupName,
        message,
        dispatchId,
    } = params;
    return new Promise((resolve, reject) => {
        const runtime = (window as WindowWithChrome).chrome?.runtime;
        if (!runtime || typeof runtime.sendMessage !== "function") {
            reject(
                new Error(
                    "Chrome extension messaging is unavailable. Open this page in Google Chrome, verify the Extension ID, and ensure this origin is allowed in manifest.json.",
                ),
            );
            return;
        }

        runtime.sendMessage(
            extensionId,
            {
                type: "PREPARE_BILL",
                targetType,
                phone: phone ?? "",
                groupName: groupName ?? "",
                message,
                dispatchId,
            },
            (rawResponse) => {
                const response = rawResponse as PrepareBillResponse | undefined;
                if (runtime.lastError) {
                    reject(
                        new Error(
                            runtime.lastError.message ||
                                "Failed to reach extension",
                        ),
                    );
                    return;
                }
                if (!response) {
                    reject(
                        new Error(
                            "No response received from the Chrome extension",
                        ),
                    );
                    return;
                }
                if (!response.success) {
                    reject(
                        new Error(
                            response.error ||
                                "Extension failed to prepare bill",
                        ),
                    );
                    return;
                }
                resolve(response);
            },
        );
    });
}

export function queryExtensionSentDispatches(
    extensionId: string,
    dispatchIds: string[],
): Promise<SentDispatchEvent[]> {
    return new Promise((resolve) => {
        if (!extensionId || dispatchIds.length === 0) {
            resolve([]);
            return;
        }
        const runtime = (window as WindowWithChrome).chrome?.runtime;
        if (!runtime || typeof runtime.sendMessage !== "function") {
            resolve([]);
            return;
        }

        try {
            runtime.sendMessage(
                extensionId,
                { type: "GET_SENT_DISPATCHES", dispatchIds },
                (rawResponse) => {
                    if (runtime.lastError) {
                        resolve([]);
                        return;
                    }
                    const resp = rawResponse as
                        | { success?: boolean; sent?: SentDispatchEvent[] }
                        | undefined;
                    resolve(
                        resp?.success && Array.isArray(resp.sent)
                            ? resp.sent
                            : [],
                    );
                },
            );
        } catch {
            resolve([]);
        }
    });
}

export function connectExtensionEvents(
    extensionId: string,
    onSentConfirmed: (event: SentDispatchEvent) => void,
): () => void {
    if (!extensionId || typeof window === "undefined") {
        return () => {};
    }
    const runtime = (window as WindowWithChrome).chrome?.runtime;
    if (!runtime || typeof runtime.connect !== "function") {
        return () => {};
    }

    let port: ChromePort | null = null;
    try {
        port = runtime.connect(extensionId, { name: "billin-dashboard" });
    } catch {
        return () => {};
    }

    const onMessage = (msg: unknown) => {
        if (!msg || typeof msg !== "object") return;
        const record = msg as Record<string, unknown>;
        if (
            record.type === "BILL_SENT_CONFIRMED" &&
            typeof record.dispatchId === "string"
        ) {
            onSentConfirmed({
                dispatchId: record.dispatchId,
                phone: typeof record.phone === "string" ? record.phone : null,
                sentAt:
                    typeof record.sentAt === "string"
                        ? record.sentAt
                        : new Date().toISOString(),
            });
        }
    };

    port.onMessage.addListener(onMessage);
    return () => {
        try {
            port?.onMessage.removeListener(onMessage);
            port?.disconnect();
        } catch {
            // Ignore already-disconnected port
        }
    };
}

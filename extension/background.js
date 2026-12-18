const WHATSAPP_URL_PATTERN = "https://web.whatsapp.com/*";
const WHATSAPP_HOME_URL = "https://web.whatsapp.com/";

/**
 * Wait until a newly created tab reaches status === "complete".
 */
function waitForTabComplete(tabId, timeoutMs = 30000) {
  return new Promise((resolve, reject) => {
    let settled = false;
    let timer = null;

    const cleanup = () => {
      chrome.tabs.onUpdated.removeListener(onUpdated);
      chrome.tabs.onRemoved.removeListener(onRemoved);
      if (timer) clearTimeout(timer);
    };

    const finish = (err) => {
      if (settled) return;
      settled = true;
      cleanup();
      if (err) reject(err);
      else resolve();
    };

    const onUpdated = (updatedTabId, changeInfo) => {
      if (updatedTabId === tabId && changeInfo.status === "complete") {
        finish();
      }
    };

    const onRemoved = (removedTabId) => {
      if (removedTabId === tabId) {
        finish(new Error("WhatsApp Web tab was closed before loading finished"));
      }
    };

    chrome.tabs.onUpdated.addListener(onUpdated);
    chrome.tabs.onRemoved.addListener(onRemoved);

    timer = setTimeout(() => {
      finish(new Error("Timed out waiting for WhatsApp Web tab to load"));
    }, timeoutMs);

    chrome.tabs
      .get(tabId)
      .then((tab) => {
        if (tab?.status === "complete") {
          finish();
        }
      })
      .catch((err) => finish(err));
  });
}

async function focusTab(tab) {
  if (typeof tab.windowId === "number") {
    await chrome.windows.update(tab.windowId, { focused: true });
  }
  await chrome.tabs.update(tab.id, { active: true });
}

async function getOrOpenWhatsAppTab() {
  const tabs = await chrome.tabs.query({ url: WHATSAPP_URL_PATTERN });
  if (tabs.length > 0) {
    const existing = tabs.find((t) => t.active) || tabs[0];
    await focusTab(existing);
    if (existing.status !== "complete") {
      await waitForTabComplete(existing.id);
    }
    return existing;
  }

  const created = await chrome.tabs.create({
    url: WHATSAPP_HOME_URL,
    active: true
  });
  await focusTab(created);
  await waitForTabComplete(created.id);
  return created;
}

/**
 * Send PREPARE_BILL to the WhatsApp tab's content script, injecting it on demand
 * if the tab was already open before extension load or just finished initial load.
 */
async function sendToWhatsAppTab(tabId, payload) {
  try {
    return await chrome.tabs.sendMessage(tabId, payload);
  } catch (err) {
    const message = err?.message || "";
    const missingReceiver =
      message.includes("Receiving end does not exist") ||
      message.includes("Could not establish connection");

    if (!missingReceiver) {
      throw err;
    }

    await chrome.scripting.executeScript({
      target: { tabId },
      files: ["phone-utils.js", "group-utils.js", "content.js"]
    });

    return await chrome.tabs.sendMessage(tabId, payload);
  }
}

const SENT_STORAGE_KEY = "billin_sent_dispatches";
const connectedPorts = new Set();

async function recordSentDispatch(entry) {
  const stored = await chrome.storage.session.get(SENT_STORAGE_KEY);
  const existing = Array.isArray(stored[SENT_STORAGE_KEY])
    ? stored[SENT_STORAGE_KEY]
    : [];
  const next = [
    entry,
    ...existing.filter((item) => item.dispatchId !== entry.dispatchId)
  ].slice(0, 100);
  await chrome.storage.session.set({ [SENT_STORAGE_KEY]: next });

  for (const port of connectedPorts) {
    try {
      port.postMessage({ type: "BILL_SENT_CONFIRMED", ...entry });
    } catch {
      connectedPorts.delete(port);
    }
  }
}

async function getSentDispatches(dispatchIds) {
  const stored = await chrome.storage.session.get(SENT_STORAGE_KEY);
  const existing = Array.isArray(stored[SENT_STORAGE_KEY])
    ? stored[SENT_STORAGE_KEY]
    : [];
  if (!Array.isArray(dispatchIds) || dispatchIds.length === 0) {
    return existing;
  }
  const wanted = new Set(dispatchIds);
  return existing.filter((item) => wanted.has(item.dispatchId));
}

async function handlePrepareBill(request) {
  const targetType = request.targetType === "group" ? "group" : "phone";
  const phone = typeof request.phone === "string" ? request.phone.trim() : "";
  const groupName =
    typeof request.groupName === "string" ? request.groupName.trim() : "";
  const message = typeof request.message === "string" ? request.message : "";
  const dispatchId =
    typeof request.dispatchId === "string" ? request.dispatchId.trim() : "";

  if (targetType === "group" && !groupName) {
    throw new Error("WhatsApp group name is required");
  }
  if (targetType === "phone" && !phone) {
    throw new Error("Phone number is required");
  }
  if (!message.trim()) {
    throw new Error("Bill message is required");
  }

  const tab = await getOrOpenWhatsAppTab();

  // Keep MV3 service worker awake while content.js waits for WhatsApp Web chats to finish loading
  const keepAlive = setInterval(() => {
    chrome.tabs.get(tab.id).catch(() => {});
  }, 15000);

  try {
    return await sendToWhatsAppTab(tab.id, {
      type: "PREPARE_BILL",
      targetType,
      phone,
      groupName,
      message,
      dispatchId: dispatchId || undefined
    });
  } finally {
    clearInterval(keepAlive);
  }
}

chrome.runtime.onConnectExternal.addListener((port) => {
  if (port.name !== "billin-dashboard") {
    return;
  }
  connectedPorts.add(port);
  port.onDisconnect.addListener(() => {
    connectedPorts.delete(port);
  });
});

chrome.runtime.onMessage.addListener((request, _sender, sendResponse) => {
  if (!request || request.type !== "BILL_SENT_OBSERVED") {
    return;
  }
  const dispatchId =
    typeof request.dispatchId === "string" ? request.dispatchId.trim() : "";
  if (!dispatchId) {
    sendResponse({ ok: false });
    return;
  }

  recordSentDispatch({
    dispatchId,
    phone: typeof request.phone === "string" ? request.phone : null,
    targetLabel:
      typeof request.targetLabel === "string" ? request.targetLabel : null,
    sentAt:
      typeof request.sentAt === "string"
        ? request.sentAt
        : new Date().toISOString()
  })
    .then(() => sendResponse({ ok: true }))
    .catch(() => sendResponse({ ok: false }));

  return true;
});

chrome.runtime.onMessageExternal.addListener((request, _sender, sendResponse) => {
  if (!request || !request.type) {
    return;
  }

  if (request.type === "GET_SENT_DISPATCHES") {
    getSentDispatches(request.dispatchIds)
      .then((sent) => sendResponse({ success: true, sent }))
      .catch((error) =>
        sendResponse({
          success: false,
          error: error?.message || "Failed to read sent dispatches"
        })
      );
    return true;
  }

  if (request.type !== "PREPARE_BILL") {
    return;
  }

  handlePrepareBill(request)
    .then((result) => {
      sendResponse(result && typeof result === "object" ? result : { success: true });
    })
    .catch((error) => {
      sendResponse({
        success: false,
        error: error?.message || "Failed to prepare bill in WhatsApp Web"
      });
    });

  return true;
});

(function () {
  "use strict";

  if (typeof window.__billinTeardown === "function") {
    try {
      window.__billinTeardown();
    } catch {
      // Ignore stale cleanup errors after extension reload
    }
  }

  let isTornDown = false;

  const { parseTargetPhone, doesPhoneMatch, extractPhoneCandidates } =
    window.BillinPhoneUtils;
  const { parseTargetGroup, doesGroupTitleMatch } =
    window.BillinGroupUtils;

  function sleep(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  function isVisible(el) {
    if (!el || !el.isConnected) return false;
    const rect = el.getBoundingClientRect();
    return rect.width > 0 && rect.height > 0;
  }

  /**
   * Poll + observe DOM mutations until predicate returns a truthy value or timeout expires.
   */
  function waitFor(predicate, { timeoutMs = 5000, intervalMs = 120, root = document.body } = {}) {
    return new Promise((resolve, reject) => {
      const immediate = predicate();
      if (immediate) {
        resolve(immediate);
        return;
      }

      let settled = false;
      let observer = null;
      let timer = null;
      let poller = null;

      const cleanup = () => {
        if (observer) observer.disconnect();
        if (timer) clearTimeout(timer);
        if (poller) clearInterval(poller);
      };

      const check = () => {
        if (settled) return;
        try {
          const result = predicate();
          if (result) {
            settled = true;
            cleanup();
            resolve(result);
          }
        } catch (err) {
          settled = true;
          cleanup();
          reject(err);
        }
      };

      if (root) {
        observer = new MutationObserver(check);
        observer.observe(root, {
          childList: true,
          subtree: true,
          characterData: true
        });
      }

      poller = setInterval(check, intervalMs);
      timer = setTimeout(() => {
        if (settled) return;
        settled = true;
        cleanup();
        resolve(null);
      }, timeoutMs);
    });
  }

  function queryFirstVisible(selectors, root = document) {
    for (const selector of selectors) {
      const nodes = root.querySelectorAll(selector);
      for (const el of nodes) {
        if (isVisible(el)) return el;
      }
    }
    return null;
  }

  function simulateClick(el) {
    if (!el || !el.isConnected) return;
    el.scrollIntoView({ block: "nearest", inline: "nearest" });
    if (typeof el.focus === "function") {
      try {
        el.focus({ preventScroll: true });
      } catch {
        // Ignore non-focusable elements
      }
    }

    const rect = el.getBoundingClientRect();
    const clientX = rect.left + rect.width / 2;
    const clientY = rect.top + rect.height / 2;
    const commonOpts = {
      bubbles: true,
      cancelable: true,
      view: window,
      clientX,
      clientY,
      button: 0,
      buttons: 1
    };

    if (typeof PointerEvent === "function") {
      el.dispatchEvent(new PointerEvent("pointerdown", { ...commonOpts, pointerId: 1, pointerType: "mouse", isPrimary: true }));
    }
    el.dispatchEvent(new MouseEvent("mousedown", commonOpts));

    if (typeof PointerEvent === "function") {
      el.dispatchEvent(new PointerEvent("pointerup", { ...commonOpts, pointerId: 1, pointerType: "mouse", isPrimary: true }));
    }
    el.dispatchEvent(new MouseEvent("mouseup", commonOpts));

    if (typeof el.click === "function") {
      el.click();
    } else {
      el.dispatchEvent(new MouseEvent("click", commonOpts));
    }
  }

  function clearEditable(el) {
    el.focus();
    if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) {
      const nativeSetter = Object.getOwnPropertyDescriptor(
        Object.getPrototypeOf(el),
        "value"
      )?.set;
      if (nativeSetter) {
        nativeSetter.call(el, "");
      } else {
        el.value = "";
      }
      el.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "deleteContentBackward" }));
      el.dispatchEvent(new Event("change", { bubbles: true }));
      return;
    }

    const selection = window.getSelection();
    if (selection) {
      const range = document.createRange();
      range.selectNodeContents(el);
      selection.removeAllRanges();
      selection.addRange(range);
    }
    document.execCommand("delete", false);
  }

  /**
   * Insert text into WhatsApp Web's React / Lexical editor reliably, preserving newlines.
   */
  async function setInputText(el, text) {
    clearEditable(el);
    await sleep(60);

    if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) {
      const nativeSetter = Object.getOwnPropertyDescriptor(
        Object.getPrototypeOf(el),
        "value"
      )?.set;
      if (nativeSetter) {
        nativeSetter.call(el, text);
      } else {
        el.value = text;
      }
      el.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "insertText", data: text }));
      el.dispatchEvent(new Event("change", { bubbles: true }));
      return;
    }

    el.focus();
    let pasted = false;

    try {
      const dataTransfer = new DataTransfer();
      dataTransfer.setData("text/plain", text);
      const pasteEvent = new ClipboardEvent("paste", {
        clipboardData: dataTransfer,
        bubbles: true,
        cancelable: true
      });
      el.dispatchEvent(pasteEvent);
      await sleep(80);
      pasted = (el.innerText || "").trim().length > 0;
    } catch {
      pasted = false;
    }

    if (!pasted) {
      const lines = text.split(/\r?\n/);
      for (let i = 0; i < lines.length; i++) {
        if (lines[i].length > 0) {
          document.execCommand("insertText", false, lines[i]);
        }
        if (i < lines.length - 1) {
          el.dispatchEvent(
            new KeyboardEvent("keydown", {
              key: "Enter",
              code: "Enter",
              keyCode: 13,
              which: 13,
              shiftKey: true,
              bubbles: true,
              cancelable: true
            })
          );
        }
      }
    }

    await sleep(80);
  }

  function isLoadingScreenVisible() {
    return Boolean(
      queryFirstVisible([
        '[data-testid="wa-web-loading-screen"]',
        '#app progress'
      ])
    );
  }

  function isQrScreenVisible() {
    return Boolean(
      queryFirstVisible([
        'canvas[aria-label*="Scan" i]',
        '[data-testid="qrcode"]'
      ])
    );
  }

  /**
   * Wait until WhatsApp Web finishes downloading messages (loading screen gone)
   * and mounts the sidebar, search box, and chat list.
   */
  async function waitForWhatsAppReady({ timeoutMs = 90000 } = {}) {
    let qrFirstSeenAt = null;
    let paneReadyWithoutRowsAt = null;

    const ready = await waitFor(
      () => {
        if (isLoadingScreenVisible()) {
          qrFirstSeenAt = null;
          paneReadyWithoutRowsAt = null;
          return false;
        }

        if (isQrScreenVisible()) {
          if (qrFirstSeenAt === null) {
            qrFirstSeenAt = Date.now();
          } else if (Date.now() - qrFirstSeenAt >= 2500) {
            throw new Error(
              "WhatsApp Web opened — please scan the QR code to log in, then click Prepare Bill again."
            );
          }
          return false;
        }
        qrFirstSeenAt = null;

        const paneSide = queryFirstVisible(["#pane-side", "#side"]);
        const searchInput = findSidebarSearchInput();
        if (!paneSide || !searchInput) {
          paneReadyWithoutRowsAt = null;
          return false;
        }

        if (getCandidateRows(paneSide).length > 0) {
          return true;
        }

        // Allow empty accounts (0 chats) after sidebar + search remain mounted with loading gone
        if (paneReadyWithoutRowsAt === null) {
          paneReadyWithoutRowsAt = Date.now();
          return false;
        }
        return Date.now() - paneReadyWithoutRowsAt >= 1500;
      },
      { timeoutMs, intervalMs: 250, root: document.body }
    );

    if (!ready) {
      throw new Error(
        "Timed out waiting for WhatsApp Web to finish loading chats."
      );
    }

    // Brief settle beat after chat list mounts
    await sleep(400);
  }

  function dismissOverlays() {
    document.dispatchEvent(
      new KeyboardEvent("keydown", {
        key: "Escape",
        code: "Escape",
        keyCode: 27,
        which: 27,
        bubbles: true,
        cancelable: true
      })
    );
  }

  function findSidebarSearchInput() {
    return queryFirstVisible([
      '#side input[data-tab="3"]',
      'input[data-tab="3"][role="textbox"]',
      '#side div[contenteditable="true"][data-tab="3"]',
      '#side div[role="textbox"][contenteditable="true"]',
      '#side input[type="search"]',
      '#side input[type="text"]',
      'div[contenteditable="true"][aria-label*="Search" i]',
      'div[role="textbox"][aria-label*="Search" i]'
    ]);
  }

  function findNewChatButton() {
    const direct = queryFirstVisible([
      'button[aria-label*="New chat" i]',
      '[role="button"][aria-label*="New chat" i]',
      '[title*="New chat" i]'
    ]);
    if (direct) return direct;

    const icon = document.querySelector('span[data-icon="new-chat-outline"], span[data-icon="chat"]');
    if (icon) {
      const clickable = icon.closest('button, [role="button"]');
      if (isVisible(clickable)) return clickable;
    }
    return null;
  }

  function findComposer() {
    return queryFirstVisible([
      '[data-testid="conversation-compose-box-input"][data-lexical-editor="true"]',
      '#main footer div[contenteditable="true"][data-tab="10"]',
      'div[contenteditable="true"][data-tab="10"][role="textbox"]',
      '#main footer div[role="textbox"][contenteditable="true"]',
      '#main footer div[contenteditable="true"]'
    ]);
  }

  function findChatHeader() {
    const direct = queryFirstVisible(["#main header", '[data-testid="conversation-header"]']);
    if (direct) return direct;

    const infoBtn = queryFirstVisible([
      'button[data-testid="conversation-info-header-button"]',
      '#main [data-tab="6"]'
    ]);
    if (infoBtn) {
      const header = infoBtn.closest("header") || infoBtn.parentElement;
      if (isVisible(header)) return header;
    }
    return null;
  }

  function getOpenChatSignature() {
    const header = findChatHeader();
    const composer = findComposer();
    if (!header && !composer) return "";

    const infoBtn = queryFirstVisible(['button[data-testid="conversation-info-header-button"]']);
    const headerText = (header?.innerText || "").trim();
    const composerLabel = composer?.getAttribute("aria-label") || "";
    const labelledBy = infoBtn?.getAttribute("aria-labelledby") || "";
    return `${headerText}|${composerLabel}|${labelledBy}`;
  }

  function getCandidateRows(container) {
    if (!container) return [];
    const selectors = [
      '[role="row"]',
      '[role="listitem"]',
      'div[role="gridcell"][tabindex="0"]',
      '[data-testid="cell-frame-container"]',
      '[data-testid="message-yourself-row"]'
    ];
    const seen = new Set();
    const rows = [];

    for (const sel of selectors) {
      for (const el of container.querySelectorAll(sel)) {
        // Skip inner column layout cells (aria-colindex="1"/"2") inside a row
        if (el.hasAttribute("aria-colindex")) continue;
        const normalized =
          el.closest('[role="row"]') ||
          el.closest('[role="listitem"]') ||
          el.closest('div[role="gridcell"][tabindex="0"]') ||
          el;
        if (seen.has(normalized) || !isVisible(normalized)) continue;
        // Never include both an outer row and an inner child wrapper as separate candidates
        if (rows.some((existing) => existing.contains(normalized) || normalized.contains(existing))) {
          continue;
        }
        seen.add(normalized);
        rows.push(normalized);
      }
    }
    return rows;
  }

  function getRowTitleText(row) {
    const titleContainer = row.querySelector('[data-testid="cell-frame-title"]');
    if (titleContainer) {
      const parts = new Set();
      const text = (titleContainer.innerText || "").trim();
      if (text) parts.add(text);
      for (const node of titleContainer.querySelectorAll("[title]")) {
        const attr = (node.getAttribute("title") || "").trim();
        if (attr) parts.add(attr);
      }
      return Array.from(parts).join("\n");
    }

    const firstTitle = row.querySelector("span[title]");
    if (firstTitle) {
      const parts = new Set();
      const attr = (firstTitle.getAttribute("title") || "").trim();
      const text = (firstTitle.textContent || "").trim();
      if (attr) parts.add(attr);
      if (text) parts.add(text);
      return Array.from(parts).join("\n");
    }

    return "";
  }

  function selectBestMatchingRow(rows, target) {
    const titlePhoneMatched = [];
    const bodyPhoneMatched = [];
    const contactRows = [];

    for (const row of rows) {
      const text = (row.innerText || "").trim();
      if (!text) continue;

      // Skip pure section headers (e.g. CHATS, CONTACTS, MESSAGES)
      if (!row.querySelector('[data-testid="cell-frame-title"], [data-testid="cell-frame-container"], [data-testid="message-yourself-row"]') && text.length < 30 && !/\d{5,}/.test(text)) {
        continue;
      }

      const titleText = getRowTitleText(row);
      if (titleText && extractPhoneCandidates(titleText).some((c) => doesPhoneMatch(c, target))) {
        titlePhoneMatched.push(row);
        continue;
      }

      const titleAttrText = Array.from(row.querySelectorAll("[title]"))
        .map((n) => n.getAttribute("title") || "")
        .join(" ");
      const combined = `${text} ${titleAttrText}`;
      const candidates = extractPhoneCandidates(combined);

      if (candidates.some((c) => doesPhoneMatch(c, target))) {
        bodyPhoneMatched.push(row);
      } else {
        contactRows.push(row);
      }
    }

    if (titlePhoneMatched.length > 0) {
      return titlePhoneMatched[0];
    }
    if (bodyPhoneMatched.length > 0) {
      return bodyPhoneMatched[0];
    }

    // If the contact is saved under a name, WhatsApp Web may show only the name in search results.
    // Only allow clicking when there's a single unambiguous contact result; strict header/drawer
    // verification will still verify the actual phone number before inserting the bill.
    if (contactRows.length === 1) {
      return contactRows[0];
    }

    return null;
  }

  function resolveClickableTarget(row) {
    if (!row) return null;
    const inner = queryFirstVisible(
      [
        'div[tabindex="0"][aria-selected]',
        '[data-testid="message-yourself-row"]',
        '[data-testid="cell-frame-container"]',
        'div[role="gridcell"][tabindex="0"]'
      ],
      row
    );
    return inner || row;
  }

  async function openMatchedRow(findRowFn, previousSignature, target) {
    for (let attempt = 0; attempt < 3; attempt++) {
      const row = findRowFn();
      if (!row || !row.isConnected) {
        await sleep(250);
        continue;
      }

      const clickTarget = attempt === 1 ? row : resolveClickableTarget(row);
      simulateClick(clickTarget);

      if (attempt === 2) {
        clickTarget.dispatchEvent(
          new KeyboardEvent("keydown", {
            key: "Enter",
            code: "Enter",
            keyCode: 13,
            which: 13,
            bubbles: true,
            cancelable: true
          })
        );
      }

      const opened = await waitFor(
        () => {
          const header = findChatHeader();
          const composer = findComposer();
          if (!header && !composer) return false;

          const currentSig = getOpenChatSignature();
          if (!previousSignature || currentSig !== previousSignature) {
            return true;
          }

          // If the target chat was ALREADY open before searching, signature won't change—
          // allow proceeding when the open chat already reflects the target phone, or on
          // the final attempt let verifyOpenedChat inspect Contact Info for saved contacts.
          const openText = `${header?.innerText || ""} ${composer?.getAttribute("aria-label") || ""}`;
          return attempt === 2 || Boolean(checkTextMatchesTargetPhone(openText, target));
        },
        { timeoutMs: 2200 }
      );

      if (opened) {
        return true;
      }

      await sleep(250);
    }

    return false;
  }

  async function searchInSidebar(target) {
    const searchInput = findSidebarSearchInput();
    if (!searchInput) {
      return { stage: "search-input-not-found", opened: false };
    }

    const paneSide = document.querySelector("#pane-side") || document.querySelector("#side");
    const initialSnapshot = paneSide ? paneSide.innerText.slice(0, 200) : "";
    const previousSignature = getOpenChatSignature();

    await setInputText(searchInput, target.digits);

    // Wait for search results to update (or settle with a stable matching row)
    await waitFor(
      () => {
        const rows = getCandidateRows(paneSide);
        if (selectBestMatchingRow(rows, target)) return true;
        const current = paneSide ? paneSide.innerText : "";
        if (!current) return false;
        return current.slice(0, 200) !== initialSnapshot && rows.length === 0;
      },
      { timeoutMs: 4500 }
    );

    // Let buffering/Messages list settle briefly and verify matched row stays stable
    await sleep(300);
    const firstMatch = selectBestMatchingRow(getCandidateRows(paneSide), target);
    if (!firstMatch) {
      clearEditable(searchInput);
      await sleep(200);
      return { stage: "row-not-found", opened: false };
    }

    const opened = await openMatchedRow(
      () => selectBestMatchingRow(getCandidateRows(paneSide), target),
      previousSignature,
      target
    );

    if (opened) {
      return { stage: "opened", opened: true };
    }

    clearEditable(searchInput);
    await sleep(200);
    return { stage: "click-did-not-open-chat", opened: false };
  }

  async function searchInNewChat(target) {
    const newChatBtn = findNewChatButton();
    if (!newChatBtn) {
      return { stage: "new-chat-button-not-found", opened: false };
    }

    const previousSignature = getOpenChatSignature();
    const existingInputs = new Set(
      document.querySelectorAll('div[contenteditable="true"], input[type="text"], input[type="search"]')
    );

    simulateClick(newChatBtn);

    const drawerSearchInput = await waitFor(() => {
      const candidates = document.querySelectorAll(
        'div[contenteditable="true"], input[type="text"], input[type="search"]'
      );
      for (const el of candidates) {
        if (!existingInputs.has(el) && isVisible(el)) {
          return el;
        }
      }
      const fallback = queryFirstVisible([
        'div[contenteditable="true"][aria-label*="Search name or number" i]',
        'div[role="textbox"][aria-label*="Search" i]'
      ]);
      return fallback && !existingInputs.has(fallback) ? fallback : null;
    }, { timeoutMs: 3500 });

    if (!drawerSearchInput) {
      return { stage: "new-chat-input-not-found", opened: false };
    }

    await setInputText(drawerSearchInput, target.raw.startsWith("+") ? target.raw : target.digits);
    await sleep(700);

    const drawerRoot = drawerSearchInput.closest('[data-animate-modal-body="true"], section, div[tabindex="-1"]') || document.body;
    const matchedRow = await waitFor(() => {
      const rows = getCandidateRows(drawerRoot);
      return selectBestMatchingRow(rows, target);
    }, { timeoutMs: 4500 });

    if (!matchedRow) {
      dismissOverlays();
      return { stage: "new-chat-row-not-found", opened: false };
    }

    const opened = await openMatchedRow(
      () => selectBestMatchingRow(getCandidateRows(drawerRoot), target),
      previousSignature,
      target
    );

    if (!opened) {
      dismissOverlays();
      return { stage: "new-chat-click-did-not-open", opened: false };
    }

    return { stage: "opened", opened: true };
  }

  function findContactInfoDrawer() {
    const subtitle = queryFirstVisible(['[data-testid*="contact-info-subtitle"]']);
    if (subtitle) {
      const container = subtitle.closest('section, [data-testid="contact-info-drawer"], div[tabindex="-1"]') || subtitle.parentElement;
      if (container && !container.closest("#side") && !container.closest("#main")) {
        return container;
      }
    }

    const drawers = document.querySelectorAll(
      '[data-testid="contact-info-drawer"], section, div[aria-label*="Contact info" i]'
    );
    for (const el of drawers) {
      if (!isVisible(el)) continue;
      if (el.closest("#side") || el.closest("#main")) continue;
      return el;
    }

    // Fallback: #app direct panes — WhatsApp renders left (#side), middle (#main), right (info)
    const appSpan = document.querySelector("#app > div > div");
    if (appSpan) {
      const children = Array.from(appSpan.children).filter(isVisible);
      for (const child of children) {
        if (!child.querySelector("#side") && !child.querySelector("#main")) {
          if (extractPhoneCandidates(child.innerText || "").length > 0) {
            return child;
          }
        }
      }
    }

    return null;
  }

  function checkTextMatchesTargetPhone(text, target) {
    const candidates = extractPhoneCandidates(text);
    return candidates.find((c) => doesPhoneMatch(c, target)) || null;
  }

  async function verifyOpenedChat(target) {
    const ready = await waitFor(() => findChatHeader() || findComposer(), { timeoutMs: 7000 });
    if (!ready) {
      throw new Error("Could not open the WhatsApp conversation.");
    }

    const header = findChatHeader();
    const composer = findComposer();

    // Fast path: header text or composer aria-label ("Type a message to +91 ...") shows phone number
    const headerTitleAttrs = header
      ? Array.from(header.querySelectorAll("[title]")).map((n) => n.getAttribute("title") || "").join(" ")
      : "";
    const directText = `${header?.innerText || ""} ${headerTitleAttrs} ${composer?.getAttribute("aria-label") || ""}`;
    const directMatch = checkTextMatchesTargetPhone(directText, target);
    if (directMatch) {
      return {
        verifiedPhone: directMatch,
        contactName: header?.innerText.split("\n")[0]?.trim() || directMatch
      };
    }

    // Saved contact path: open Contact Info drawer briefly to verify the real phone number
    const infoButton = queryFirstVisible([
      'button[data-testid="conversation-info-header-button"]',
      '#main [data-tab="6"]'
    ]);
    const headerClickable =
      infoButton ||
      (header ? queryFirstVisible(['div[role="button"]', "span[title]", "h2", "h1"], header) || header : null);

    if (headerClickable) {
      simulateClick(headerClickable);
    }

    const verifiedFromDrawer = await waitFor(() => {
      const subtitleEl = queryFirstVisible(['[data-testid*="contact-info-subtitle"]']);
      if (subtitleEl) {
        const subMatch = checkTextMatchesTargetPhone(subtitleEl.innerText || "", target);
        if (subMatch) {
          return {
            verifiedPhone: subMatch,
            contactName: header?.innerText.split("\n")[0]?.trim() || subMatch
          };
        }
      }

      const drawer = findContactInfoDrawer();
      if (!drawer) return null;
      const match = checkTextMatchesTargetPhone(drawer.innerText || "", target);
      if (!match) return null;
      return {
        verifiedPhone: match,
        contactName: header?.innerText.split("\n")[0]?.trim() || match
      };
    }, { timeoutMs: 4000 });

    // Close the Contact Info drawer cleanly
    const drawer = findContactInfoDrawer();
    if (drawer) {
      const closeBtn = queryFirstVisible(
        ['button[aria-label*="Close" i]', '[role="button"][aria-label*="Close" i]', 'span[data-icon="x"]'],
        drawer
      );
      if (closeBtn) {
        simulateClick(closeBtn.closest('button, [role="button"]') || closeBtn);
      } else {
        dismissOverlays();
      }
      await sleep(150);
    }

    if (!verifiedFromDrawer) {
      throw new Error(
        `Contact verification failed: opened chat does not match ${target.raw}. Bill was not inserted.`
      );
    }

    return verifiedFromDrawer;
  }

  function looksLikeGroupRow(row) {
    if (!row) return false;
    if (
      row.querySelector(
        'span[data-icon="default-group"], span[data-icon*="group" i], [data-testid="default-group"]'
      )
    ) {
      return true;
    }
    const subtitleEl = row.querySelector('[data-testid="last-msg-status"]');
    const rowText = (row.innerText || "").toLowerCase();
    return Boolean(subtitleEl && /you:|:\s/.test(rowText));
  }

  function selectBestGroupRow(rows, target) {
    // WhatsApp Web virtualizes [role="row"] elements using translateY, so sort by visual top position
    const orderedRows = [...rows].sort(
      (a, b) => a.getBoundingClientRect().top - b.getBoundingClientRect().top
    );

    const exactMatches = [];
    let inMessagesSection = false;

    for (const row of orderedRows) {
      const text = (row.innerText || "").trim();
      if (!text) continue;

      const isSectionHeader = !row.querySelector(
        '[data-testid="cell-frame-title"], [data-testid="cell-frame-container"], [data-testid="message-yourself-row"]'
      );

      if (isSectionHeader) {
        const headerLabel = text.toLowerCase();
        if (headerLabel === "messages") {
          inMessagesSection = true;
          continue;
        }
        if (headerLabel === "chats" || headerLabel === "groups") {
          inMessagesSection = false;
          continue;
        }
        if (text.length < 30 && !/\d{5,}/.test(text)) {
          continue;
        }
      }

      if (inMessagesSection) {
        continue;
      }

      const titleText = getRowTitleText(row);
      if (titleText && doesGroupTitleMatch(titleText, target)) {
        exactMatches.push(row);
      }
    }

    if (exactMatches.length === 0) {
      return null;
    }

    const groupMatches = exactMatches.filter(looksLikeGroupRow);
    return groupMatches[0] || exactMatches[0];
  }

  async function searchGroupInSidebar(target) {
    const searchInput = findSidebarSearchInput();
    if (!searchInput) {
      return { stage: "search-input-not-found", opened: false };
    }

    const paneSide =
      document.querySelector("#pane-side") || document.querySelector("#side");
    const initialSnapshot = paneSide ? paneSide.innerText.slice(0, 200) : "";
    const previousSignature = getOpenChatSignature();

    await setInputText(searchInput, target.raw);

    await waitFor(
      () => {
        const rows = getCandidateRows(paneSide);
        if (selectBestGroupRow(rows, target)) return true;
        const current = paneSide ? paneSide.innerText : "";
        if (!current) return false;
        return current.slice(0, 200) !== initialSnapshot && rows.length === 0;
      },
      { timeoutMs: 4500 }
    );

    await sleep(300);
    const matchedRow = selectBestGroupRow(getCandidateRows(paneSide), target);
    if (!matchedRow) {
      clearEditable(searchInput);
      await sleep(150);
      return { stage: "group-not-found", opened: false };
    }

    for (let attempt = 0; attempt < 3; attempt++) {
      const row = selectBestGroupRow(getCandidateRows(paneSide), target);
      if (!row || !row.isConnected) {
        await sleep(250);
        continue;
      }

      const clickTarget = attempt === 1 ? row : resolveClickableTarget(row);
      simulateClick(clickTarget);

      const opened = await waitFor(
        () => {
          const header = findChatHeader();
          const composer = findComposer();
          if (!header && !composer) return false;

          const currentSig = getOpenChatSignature();
          if (!previousSignature || currentSig !== previousSignature) {
            return true;
          }

          const titleEl = header
            ? queryFirstVisible(
                [
                  '[data-testid="conversation-info-header-title"]',
                  'span[title][dir="auto"]',
                  "span[title]",
                ],
                header
              )
            : null;
          const headerTitle =
            titleEl?.getAttribute("title") ||
            titleEl?.textContent ||
            header?.innerText ||
            "";
          return doesGroupTitleMatch(headerTitle, target);
        },
        { timeoutMs: 2200 }
      );

      if (opened) {
        clearEditable(searchInput);
        await sleep(150);
        return { stage: "opened", opened: true };
      }

      await sleep(250);
    }

    clearEditable(searchInput);
    await sleep(150);
    return { stage: "group-click-did-not-open", opened: false };
  }

  async function verifyOpenedGroup(target) {
    const ready = await waitFor(() => findChatHeader() || findComposer(), {
      timeoutMs: 7000
    });
    if (!ready) {
      throw new Error("Could not open the WhatsApp group conversation.");
    }

    await sleep(200);
    const header = findChatHeader();
    const headerTitleAttrs = header
      ? Array.from(header.querySelectorAll("[title]"))
          .map((n) => (n.getAttribute("title") || "").trim())
          .filter(Boolean)
      : [];
    const titleEl = header
      ? queryFirstVisible(
          [
            '[data-testid="conversation-info-header-title"]',
            'span[title][dir="auto"]',
            "span[title]",
          ],
          header
        )
      : null;
    const primaryHeaderTitle = (
      titleEl?.getAttribute("title") ||
      titleEl?.textContent ||
      header?.innerText?.split("\n")[0] ||
      ""
    ).trim();
    const allHeaderCandidates = [
      primaryHeaderTitle,
      header?.innerText || "",
      ...headerTitleAttrs,
    ]
      .filter(Boolean)
      .join("\n");

    if (!doesGroupTitleMatch(allHeaderCandidates, target)) {
      throw new Error(
        `Group verification failed: opened chat "${primaryHeaderTitle || "unknown"}" does not match "${target.raw}". Bill was not inserted.`
      );
    }

    const headerTextLower = (header?.innerText || "").toLowerCase();
    if (headerTextLower.includes("contact info")) {
      throw new Error(
        `"${target.raw}" opened a 1:1 contact instead of a WhatsApp Group. Bill was not inserted.`
      );
    }

    const matchedTitle =
      [primaryHeaderTitle, ...headerTitleAttrs].find((t) =>
        doesGroupTitleMatch(t, target)
      ) || target.raw;

    return {
      groupName: matchedTitle,
      targetLabel: matchedTitle
    };
  }

  async function insertBillMessage(message) {
    const composer = await waitFor(() => findComposer(), { timeoutMs: 4000 });

    if (!composer) {
      throw new Error("Could not locate the WhatsApp message input box.");
    }

    await setInputText(composer, message);

    const insertedText = (composer.innerText || "").trim();
    if (!insertedText) {
      throw new Error("Failed to insert bill message into WhatsApp input box.");
    }
  }

  let activeDraftCleanup = null;

  function getStableChatKey() {
    const header = findChatHeader();
    if (!header) return "";
    const titleEl = queryFirstVisible(
      [
        '[data-testid="conversation-info-header-title"]',
        'span[title][dir="auto"]',
        "span[title]",
      ],
      header
    );
    const firstLine = (header.innerText || "").split("\n")[0] || "";
    return (
      titleEl?.getAttribute("title") ||
      titleEl?.textContent ||
      firstLine
    ).trim();
  }

  function isComposerEmpty(composer) {
    if (!composer || !composer.isConnected) return true;
    const raw = composer.innerText || composer.textContent || "";
    return raw.replace(/[\s\u200B\uFEFF]+/g, "").length === 0;
  }

  function watchForDraftSend(dispatchId, verifiedPhone, targetLabel = null) {
    if (typeof activeDraftCleanup === "function") {
      activeDraftCleanup();
      activeDraftCleanup = null;
    }

    if (!dispatchId || isTornDown) return;

    const initialChatKey = getStableChatKey();
    let settled = false;
    let verifyingSend = false;

    const cleanup = () => {
      if (settled) return;
      settled = true;
      document.removeEventListener("click", onClick, true);
      document.removeEventListener("keydown", onKeyDown, true);
      clearTimeout(expireTimer);
      if (activeDraftCleanup === cleanup) {
        activeDraftCleanup = null;
      }
    };

    const confirmSendIfComposerCleared = async () => {
      if (settled || verifyingSend || isTornDown) return;
      verifyingSend = true;
      const cleared = await waitFor(
        () => isComposerEmpty(findComposer()),
        { timeoutMs: 3000, intervalMs: 120 }
      );
      verifyingSend = false;
      if (settled || !cleared || isTornDown) return;

      cleanup();
      try {
        chrome.runtime.sendMessage(
          {
            type: "BILL_SENT_OBSERVED",
            dispatchId,
            phone: verifiedPhone,
            targetLabel: targetLabel || verifiedPhone,
            sentAt: new Date().toISOString()
          },
          () => {
            void chrome.runtime.lastError;
          }
        );
      } catch {
        // Ignore if extension context was invalidated
      }
    };

    const isSendTriggerElement = (targetEl) => {
      if (!(targetEl instanceof Element)) return false;
      const main = document.querySelector("#main");
      if (!main || !main.contains(targetEl)) return false;
      if (
        targetEl.closest(
          'button[aria-label*="Send" i], [role="button"][aria-label*="Send" i], [data-testid="send"], [data-testid="compose-btn-send"], button[data-tab="11"], [data-icon*="send" i]'
        )
      ) {
        return true;
      }
      const footer = main.querySelector("footer");
      const footerBtn = footer ? targetEl.closest('button, [role="button"]') : null;
      if (footer && footerBtn && footer.contains(footerBtn)) {
        const aria = (footerBtn.getAttribute("aria-label") || "").toLowerCase();
        const ignore = ["emoji", "attach", "sticker", "gif", "voice", "ptt", "mic", "close", "cancel", "clear"];
        if (!ignore.some((word) => aria.includes(word))) {
          return true;
        }
      }
      return false;
    };

    const hasSwitchedToDifferentChat = () => {
      if (!initialChatKey) return false;
      const currentChatKey = getStableChatKey();
      return Boolean(currentChatKey && currentChatKey !== initialChatKey);
    };

    const onClick = (event) => {
      if (settled || isTornDown) return;
      if (hasSwitchedToDifferentChat()) {
        cleanup();
        return;
      }
      if (isSendTriggerElement(event.target)) {
        void confirmSendIfComposerCleared();
      }
    };

    const onKeyDown = (event) => {
      if (settled || isTornDown) return;
      if (event.key !== "Enter" || event.shiftKey) return;
      if (hasSwitchedToDifferentChat()) {
        cleanup();
        return;
      }
      const composer = findComposer();
      if (composer && event.target instanceof Node && composer.contains(event.target)) {
        void confirmSendIfComposerCleared();
      }
    };

    const expireTimer = setTimeout(cleanup, 15 * 60 * 1000);
    document.addEventListener("click", onClick, true);
    document.addEventListener("keydown", onKeyDown, true);
    activeDraftCleanup = cleanup;
  }

  async function prepareBill(request) {
    const targetType = request.targetType === "group" ? "group" : "phone";

    if (targetType === "group") {
      const targetGroup = parseTargetGroup(request.groupName);
      await waitForWhatsAppReady();

      dismissOverlays();
      await sleep(100);

      const result = await searchGroupInSidebar(targetGroup);
      if (!result.opened) {
        throw new Error(
          `Could not find WhatsApp group "${targetGroup.raw}" (${result.stage}).`
        );
      }

      const verification = await verifyOpenedGroup(targetGroup);
      await insertBillMessage(request.message);
      watchForDraftSend(request.dispatchId, null, verification.targetLabel);

      return {
        success: true,
        targetType: "group",
        verifiedGroup: verification.groupName,
        contactName: verification.groupName
      };
    }

    const target = parseTargetPhone(request.phone);
    await waitForWhatsAppReady();

    dismissOverlays();
    await sleep(100);

    const result = await searchInNewChat(target);

    if (!result.opened) {
      throw new Error(
        `Could not open WhatsApp chat for ${target.raw} (${result.stage}).`
      );
    }

    const verification = await verifyOpenedChat(target);
    await insertBillMessage(request.message);
    watchForDraftSend(
      request.dispatchId,
      verification.verifiedPhone,
      verification.verifiedPhone
    );

    return {
      success: true,
      targetType: "phone",
      verifiedPhone: verification.verifiedPhone,
      contactName: verification.contactName
    };
  }

  const onRuntimeMessage = (request, _sender, sendResponse) => {
    if (isTornDown || !request || request.type !== "PREPARE_BILL") {
      return;
    }

    prepareBill(request)
      .then((result) => sendResponse(result))
      .catch((error) =>
        sendResponse({
          success: false,
          error: error?.message || "Failed to prepare bill"
        })
      );

    return true;
  };

  chrome.runtime.onMessage.addListener(onRuntimeMessage);

  window.__billinTeardown = () => {
    isTornDown = true;
    if (typeof activeDraftCleanup === "function") {
      activeDraftCleanup();
      activeDraftCleanup = null;
    }
    try {
      chrome.runtime.onMessage.removeListener(onRuntimeMessage);
    } catch {
      // Ignore if extension context already invalidated
    }
  };
})();

// @ts-check

/** @param {any} record @param {any} browser @param {{associate?:(recordId:string, tabId:number, details:any)=>Promise<void>, now?:()=>string, newUnassociated?:boolean}} options */
export async function activateTitle(
  record,
  browser,
  {
    associate,
    now = () => new Date().toISOString(),
    newUnassociated = false,
  } = {},
) {
  if (record.status === "active" && record.tabId != null) {
    await browser.windows.update(
      record.windowId ?? record.lastKnown?.windowId,
      { focused: true },
    );
    await browser.tabs.update(record.tabId, { active: true });
    return;
  }
  const tab = await browser.tabs.create({
    url: record.url ?? record.lastKnown?.url,
    active: true,
  });
  if (!newUnassociated && tab.id != null)
    await associate?.(record.id, tab.id, {
      lastReopenedAt: now(),
      preserveOpenedAt: true,
    });
}

/** @param {string} action @param {any[]} records @param {any} browser @param {any} hooks */
export async function dispatchAction(action, records, browser, hooks = {}) {
  const active = records.filter(
    (record) => record.status === "active" && record.tabId != null,
  );
  for (const record of active) {
    if (action === "focus") await activateTitle(record, browser, hooks);
    else if (action === "close") await browser.tabs.remove(record.tabId);
    else if (action === "reload") await browser.tabs.reload(record.tabId);
    else if (action === "duplicate") {
      const tab = await browser.tabs.duplicate(record.tabId);
      if (tab?.id != null)
        await hooks.createDuplicateRecord?.(tab.id, {
          emptyCustomFields: true,
          newOpenedAt: true,
        });
    } else if (action === "pin" || action === "unpin")
      await browser.tabs.update(record.tabId, { pinned: action === "pin" });
    else if (action === "mute" || action === "unmute")
      await browser.tabs.update(record.tabId, { muted: action === "mute" });
    else if (action === "discard") await browser.tabs.discard(record.tabId);
    // Reloading is the only API that wakes a discarded tab without focusing it.
    else if (action === "wake") await browser.tabs.reload(record.tabId);
  }
}

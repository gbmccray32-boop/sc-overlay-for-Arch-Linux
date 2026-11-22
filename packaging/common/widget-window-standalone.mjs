import { nativeWidgetChromeScript, nativeWidgetChromeStyle } from "./widget-window-native-chrome.mjs";

export const standaloneWidgets = {
  blueprint: { title: "Mission & BP Tracker", page: "missions.html", width: 380, height: 300 },
  mining: { title: "Mining Scanner", page: "mining.html", width: 420, height: 480 },
  notepad: { title: "Journal", page: "notepad.html", width: 420, height: 480 },
  twitchChat: { title: "Twitch Chat", page: "twitchchat.html", width: 420, height: 480 },
  party: { title: "Loot Split", page: "party.html", width: 420, height: 540 },
  battaglia: { title: "Event Tracker", page: "battaglia.html", width: 420, height: 540 },
  hauling: { title: "Hauling", page: "hauling.html", width: 480, height: 620 },
  verseFinder: { title: "Verse Finder", page: "versefinder.html", width: 420, height: 540 },
  chat: { title: "Chat", page: "chat.html", width: 420, height: 540 },
  webView: { title: "Web Page", page: "webview.html", width: 620, height: 480 },
};

export function standaloneWidgetPage() {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>ArchVerse Widget</title>
<link rel="stylesheet" href="/widget-theme.css">
<style>
  * { box-sizing: border-box; }
  html, body { width: 100%; height: 100%; margin: 0; overflow: hidden; background: transparent; }
  #panel { height: 100%; display: flex; flex-direction: column; color: var(--cyan-text); font-family: var(--sans); }
  .head { display: flex; align-items: center; gap: 8px; padding: 5px 8px; flex: none; }
  .head strong { flex: 1; font-size: calc(12px * var(--native-widget-text-scale, 1)); }
  .hbtn { color: inherit; background: transparent; border: 1px solid var(--border); cursor: pointer; }
  html #panel.wpanel { background: transparent; border: 0; box-shadow: none; backdrop-filter: none; }
  html:not(.native-arrange) .head { display: none; }
  #panel > iframe { width: 100%; flex: 1; min-height: 0; border: 0; opacity: 1; }
  #resize { display: none; position: absolute; bottom: 0; right: 0; width: 28px; height: 28px;
    cursor: nwse-resize; color: var(--cyan-text); background: var(--panel-solid); touch-action: none; }
  html.native-arrange #resize { display: block; }
  html.native-arrange .head { cursor: move; touch-action: none; background: rgba(var(--accent-rgb), 0.18); }
${nativeWidgetChromeStyle}
</style>
</head>
<body>
<main id="panel" class="wpanel">
  <header class="head"><strong id="title"></strong></header>
  <iframe id="content"></iframe>
</main>
<button type="button" id="resize" aria-label="Resize widget">◢</button>
<script>
  (() => {
    const id = new URLSearchParams(location.hash.slice(1)).get("widgetId");
    const widgets = ${JSON.stringify(standaloneWidgets)};
    const api = window.archverseNativeWidget;
    if (!api || !Object.hasOwn(widgets, id)) return;
    const { title, page } = widgets[id];
    const panel = document.getElementById("panel");
    const head = panel.querySelector(".head");
    const frame = document.getElementById("content");
    document.getElementById("title").textContent = title;
    frame.title = title;
    const compact = id === "blueprint" || id === "mining";
    let observer;
    function reportCardHeight() {
      const card = frame.contentDocument?.getElementById("panel");
      if (!card) return;
      api.fitCard(Math.ceil(card.getBoundingClientRect().height + head.getBoundingClientRect().height));
    }
    frame.addEventListener("load", () => {
      observer?.disconnect();
      const doc = frame.contentDocument;
      const card = doc?.getElementById("panel");
      if (!card) return;
      const style = doc.createElement("style");
      style.textContent = "html,body { margin:0; background:transparent; } #panel { box-sizing:border-box; width:100%; margin:0; transform:none; }"
        + (compact ? "#panel .brandtab, #panel > .whood, #panel > #resizeHandle, #panel > #moveBanner { display:none !important; }" : "");

      doc.head.appendChild(style);
      if (!compact) return;
      observer = new ResizeObserver(reportCardHeight);
      observer.observe(card);
      observer.observe(head);
      reportCardHeight();
    });
    frame.src = "/" + page;

${nativeWidgetChromeScript({ title: "Widget", iframeId: "content" })}

    let arrange = false;
    let interactive = false;
    api.onState((state) => {
      arrange = state?.arrangeMode === true;
      interactive = state?.interactive === true;
      nativeAppearanceInteractive = interactive;
      applyNativeAppearance();
      document.documentElement.classList.toggle("native-arrange", arrange);
      document.getElementById("title").textContent = arrange && !interactive ? title + " · Hold F to move" : title;
      if (!interactive || !arrange) nativeMenu.classList.remove("open");
    });

    function routePointer(element, send) {
      let pointer = null;
      element.addEventListener("pointerdown", (event) => {
        if (!arrange || !interactive || event.button !== 0 || event.target.closest(".archverse-native-menu-button")) return;
        pointer = event.pointerId;
        try { element.setPointerCapture(pointer); } catch { /* pointer already released */ }
        send("start", event.screenX, event.screenY);
        event.preventDefault();
      });
      element.addEventListener("pointermove", (event) => {
        if (pointer === event.pointerId && interactive) send("move", event.screenX, event.screenY);
      });
      const end = (event) => {
        if (pointer !== event.pointerId) return;
        pointer = null;
        send("end", event.screenX, event.screenY);
      };
      element.addEventListener("pointerup", end);
      element.addEventListener("pointercancel", end);
      element.addEventListener("lostpointercapture", end);
    }
    routePointer(head, api.drag);
    routePointer(document.getElementById("resize"), api.resize);
    api.ready();
  })();
</script>
</body>
</html>`;
}

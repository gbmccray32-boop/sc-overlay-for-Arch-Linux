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
  html #panel.wpanel { position: relative; background: transparent; border: 0; box-shadow: none;
    backdrop-filter: none; border-radius: 12px; overflow: hidden; }
  html:not(.native-arrange) .head { display: none; position: absolute; inset: auto 4px 0 auto; z-index: 2; padding: 4px; }
  html.widget-interactive:not(.native-arrange) #panel:hover .head,
  html.widget-interactive:not(.native-arrange) body:has(.archverse-native-menu.open) .head { display: flex; }
  html:not(.native-arrange) .head strong { display: none; }
  #panel > iframe { width: 100%; flex: 1; min-height: 0; border: 0; opacity: 1; }
  #resize { display: none; position: absolute; bottom: 0; right: 0; width: 28px; height: 28px;
    cursor: nwse-resize; color: var(--cyan-text); background: var(--panel-solid); touch-action: none; }
  html.native-arrange #resize { display: block; }
  html.native-arrange .head { cursor: move; touch-action: none; background: rgba(var(--accent-rgb), 0.18); }
  html.ocr-outline #panel.wpanel { border: 2px dashed #70dcea; outline: 1px solid #112326; outline-offset: -3px; }
  html.ocr-outline #panel > iframe, html.ocr-outline .archverse-native-menu-button { display: none; }
  html.ocr-outline:not(.native-arrange) .head { display: flex; inset: 0 auto auto 0; pointer-events: none; }
  html.ocr-outline:not(.native-arrange) .head strong { display: block; background: #101e27; padding: 4px; }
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
    const outline = id === "resourceOcrOutline";
    if (!api || (!outline && !Object.hasOwn(widgets, id))) return;
    const { title, page } = outline ? { title: "Resource OCR area" } : widgets[id];
    document.documentElement.classList.toggle("ocr-outline", outline);
    const panel = document.getElementById("panel");
    const head = panel.querySelector(".head");
    const frame = document.getElementById("content");
    document.getElementById("title").textContent = title;
    frame.title = title;
    const compact = id === "blueprint" || id === "mining";
    let observer;
    let requestedVisible = false;
    const syncMiningAudio = () => {
      if (id === "mining") frame.contentWindow?.__miningSetHidden?.(!requestedVisible);
    };
    function reportCardHeight() {
      const card = frame.contentDocument?.getElementById("panel");
      if (!card) return;
      api.fitCard(Math.ceil(card.getBoundingClientRect().height + (document.documentElement.classList.contains("native-arrange") ? head.getBoundingClientRect().height : 0)));
    }
    frame.addEventListener("load", () => {
      observer?.disconnect();
      syncMiningAudio();
      const doc = frame.contentDocument;
      const card = doc?.getElementById("panel");
      if (!card) return;
      const style = doc.createElement("style");
      style.textContent = "html,body { margin:0; background:transparent; } #panel { box-sizing:border-box; width:100%; margin:0; transform:none; border-radius:12px; overflow:hidden; }"
        + (compact ? "#panel .brandtab, #panel > .whood, #panel > #resizeHandle, #panel > #moveBanner { display:none !important; }" : "");

      doc.head.appendChild(style);
      if (!compact) return;
      observer = new ResizeObserver(reportCardHeight);
      observer.observe(card);
      observer.observe(head);
      reportCardHeight();
    });
    if (page) frame.src = "/" + page;

${nativeWidgetChromeScript({ title: "Widget", iframeId: "content" })}

    if (id === "mining") {
      const miningOptions = document.createElement("details");
      miningOptions.innerHTML = '<summary>Resource OCR</summary>'
        + '<label><input type="checkbox" data-ocr-enable> Enable Mining Scanner OCR</label>'
        + '<div data-ocr-region></div><p role="status"></p>';
      nativeMenu.appendChild(miningOptions);
      const enable = miningOptions.querySelector("[data-ocr-enable]");
      const status = miningOptions.querySelector("[role=status]");
      const defaults = { x: 0.33, y: 0.26, w: 0.34, h: 0.225 };
      const sliders = {};
      for (const [key, label] of Object.entries({ x: "Left", y: "Top", w: "Width", h: "Height" })) {
        const row = document.createElement("label");
        row.className = "archverse-native-menu-row";
        row.innerHTML = "<span>" + label + "</span><input type=range max=100 step=0.5><output></output>";
        const input = row.querySelector("input");
        input.min = key === "w" || key === "h" ? "1" : "0";
        const output = row.querySelector("output");
        input.addEventListener("input", () => { output.textContent = input.value + "%"; });
        sliders[key] = { input, output };
        miningOptions.querySelector("[data-ocr-region]").appendChild(row);
      }
      const save = document.createElement("button");
      save.type = "button";
      save.className = "archverse-native-menu-action";
      save.textContent = "Save Resource OCR";
      miningOptions.appendChild(save);
      const outlineButton = document.createElement("button");
      outlineButton.type = "button";
      outlineButton.className = "archverse-native-menu-action";
      outlineButton.textContent = "Show / hide OCR outline";
      miningOptions.appendChild(outlineButton);
      const saveOutline = document.createElement("button");
      saveOutline.type = "button";
      saveOutline.className = "archverse-native-menu-action";
      saveOutline.textContent = "Use visible outline as OCR crop";
      miningOptions.appendChild(saveOutline);
      saveOutline.addEventListener("click", async () => {
        const result = await api.menuAction("save-resource-ocr-outline");
        status.textContent = result?.message || "OCR outline unavailable.";
      });
      outlineButton.addEventListener("click", async () => {
        const result = await api.menuAction("resource-ocr-outline");
        status.textContent = result?.message || "OCR outline unavailable.";
      });
      save.addEventListener("click", async () => {
        const region = Object.fromEntries(Object.entries(sliders).map(([key, { input }]) => [key, Number(input.value) / 100]));
        if (region.x + region.w > 1.000001 || region.y + region.h > 1.000001) {
          status.textContent = "Keep the region inside the game image.";
          return;
        }
        try {
          const response = await fetch("/api/config", {
            method: "POST", headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ miningAssistant: enable.checked, scanRegion: region, linuxOcrRegions: { resourceSignature: region } }),
          });
          if (!response.ok) throw new Error("save failed");
          status.textContent = "Saved";
        } catch { status.textContent = "Could not save OCR settings."; }
      });
      miningOptions.addEventListener("toggle", async () => {
        if (!miningOptions.open) return;
        try {
          const response = await fetch("/api/config", { cache: "no-store" });
          if (!response.ok) throw new Error("load failed");
          const config = await response.json();
          const region = config.linuxOcrRegions?.resourceSignature || config.scanRegion || defaults;
          enable.checked = config.miningAssistant === true;
          for (const [key, { input, output }] of Object.entries(sliders)) {
            input.value = String(Math.round((region[key] ?? defaults[key]) * 200) / 2);
            output.textContent = input.value + "%";
          }
          save.disabled = false;
          status.textContent = "Percentages are relative to the captured game image.";
        } catch { save.disabled = true; status.textContent = "Could not load OCR settings."; }
      });
      save.disabled = true;
    }


    let arrange = false;
    let interactive = false;
    api.onState((state) => {
      requestedVisible = state?.requestedVisible === true;
      syncMiningAudio();
      arrange = state?.arrangeMode === true;
      interactive = state?.interactive === true;
      document.documentElement.classList.toggle("widget-interactive", interactive);
      nativeAppearanceInteractive = interactive;
      applyNativeAppearance();
      document.documentElement.classList.toggle("native-arrange", arrange);
      document.getElementById("title").textContent = arrange && !interactive ? title + " · Hold F to move" : title;
      if (!interactive) nativeMenu.classList.remove("open");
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

import { nativeWidgetChromeScript, nativeWidgetChromeStyle } from "./widget-window-native-chrome.mjs";

const mustReplace = (source, before, after, label) => {
  const count = source.split(before).length - 1;
  if (count !== 1) throw new Error(`${label}: expected one anchor, found ${count}`);
  return source.replace(before, after);
};

const nativeWindowScript = `
<script id="archverse-native-widget-window">
  (() => {
    const api = window.archverseNativeWidget;
    if (!api) return;
    const head = document.querySelector(".head");
    const card = document.getElementById("card");
    let arrange = false;
    let dragPointer = null;
    let resizePointer = null;
    const resizeHandle = document.createElement("div");
    resizeHandle.className = "archverse-native-resize-handle";
    resizeHandle.title = "Resize SC Feed";
    resizeHandle.setAttribute("aria-hidden", "true");
    document.body.appendChild(resizeHandle);

${nativeWidgetChromeScript({ title: "SC Feed", panelId: "card" })}

    api.onState((state) => {
      nativeAppearanceInteractive = state?.interactive === true;
      applyNativeTheme(state?.theme);
      applyNativeAppearance();
      const wasArranging = arrange;
      arrange = state?.arrangeMode === true;
      if (arrange !== wasArranging) window.__scFeedPreview?.(arrange);
      document.documentElement.classList.toggle("native-arrange", arrange);
      if (!arrange && (state?.interactive !== true || state?.contentActive !== true)) {
        nativeMenu.classList.remove("open");
      }
    });


    card?.addEventListener("pointerdown", (event) => {
      if (!arrange || event.button !== 0 || event.target?.closest?.("button, input, select, textarea, a, label, [contenteditable]")) return;
      dragPointer = event.pointerId;
      try { card.setPointerCapture(event.pointerId); } catch {}
      api.drag("start", event.screenX, event.screenY);
      event.preventDefault();
    });
    card?.addEventListener("pointermove", (event) => {
      if (event.pointerId === dragPointer) api.drag("move", event.screenX, event.screenY);
    });
    const endDrag = (event) => {
      if (event.pointerId !== dragPointer) return;
      api.drag("end", event.screenX, event.screenY);
      dragPointer = null;
    };
    card?.addEventListener("pointerup", endDrag);
    card?.addEventListener("pointercancel", endDrag);
    card?.addEventListener("lostpointercapture", endDrag);
    resizeHandle.addEventListener("pointerdown", (event) => {
      if (!arrange || event.button !== 0) return;
      resizePointer = event.pointerId;
      try { resizeHandle.setPointerCapture(event.pointerId); } catch {}
      api.resize("start", event.screenX, event.screenY);
      event.preventDefault();
      event.stopPropagation();
    });
    resizeHandle.addEventListener("pointermove", (event) => {
      if (event.pointerId === resizePointer) api.resize("move", event.screenX, event.screenY);
    });
    const endResize = (event) => {
      if (event.pointerId !== resizePointer) return;
      api.resize("end", event.screenX, event.screenY);
      resizePointer = null;
    };
    resizeHandle.addEventListener("pointerup", endResize);
    resizeHandle.addEventListener("pointercancel", endResize);
    api.ready();
  })();
</script>`;

export function portNativeScFeedWindow(input) {
  let html = input;
  html = mustReplace(
    html,
    '  const EMBEDDED = new URLSearchParams(location.search).has("embedded");\n  // Same-origin bridge to the parent canvas (present only when embedded on the overlay).\n  const host = () => (EMBEDDED && window.parent) ? window.parent.__scFeedHost : null;',
    '  const PARAMS = new URLSearchParams(location.search);\n  const NATIVE_PARAMS = new URLSearchParams(location.hash.slice(1));\n  const EMBEDDED = PARAMS.has("embedded");\n  const NATIVE_WINDOW = NATIVE_PARAMS.has("widgetWindow");\n  // Use the canvas bridge when embedded and the restricted preload bridge in a native window.\n  const host = () => (EMBEDDED && window.parent) ? window.parent.__scFeedHost\n    : (NATIVE_WINDOW ? window.archverseNativeWidget : null);',
    "SC Feed host bridge",
  );
  html = mustReplace(
    html,
    '  .head { flex: none; display: flex; align-items: center; gap: 8px; padding: 8px 10px 8px 12px;\n    border-bottom: 1px solid var(--divider); }',
    '  .head { flex: none; display: flex; align-items: center; gap: 8px; padding: 8px 10px 8px 12px;\n    border-bottom: 1px solid var(--divider); }\n  html.native-arrange #card { cursor: move; touch-action: none; user-select: none; }\n  html.native-arrange #open { pointer-events: none; }',
    "SC Feed native arrange style",
  );
  html = mustReplace(
    html,
    "</style>",
    `  html.native-window #card.wpanel {
    background: linear-gradient(180deg,
      color-mix(in srgb, var(--panel-top) calc(var(--wsurf) * 100%), transparent),
      color-mix(in srgb, var(--panel-bot) calc(var(--wsurf) * 100%), transparent));
    border-color: rgba(var(--accent-rgb), calc(0.38 * var(--wsurf)));
    box-shadow: 0 10px 34px rgba(0, 0, 0, calc(0.5 * var(--wsurf)));
    backdrop-filter: blur(calc(9px * var(--wsurf)));
  }
  html.native-window.amd-lite #card.wpanel {
    background: color-mix(in srgb, var(--panel-solid) calc(var(--wsurf) * 100%), transparent) !important;
  }
  html.native-window #card .title { font-size: calc(13px * var(--native-widget-text-scale, 1)); }
  html.native-window #audio { overflow-y: auto; }
  .archverse-native-resize-handle { display: none; }
  html.native-arrange .archverse-native-resize-handle { display: block; position: fixed; right: 0; bottom: 0;
    width: 28px; height: 28px; z-index: 2147483647; cursor: nwse-resize; touch-action: none;
    background: linear-gradient(135deg, transparent 0 42%, rgba(var(--accent-rgb), 0.92) 43% 53%, transparent 54% 62%, rgba(var(--accent-rgb), 0.92) 63% 73%, transparent 74%); }
  ${nativeWidgetChromeStyle}
</style>`,
    "SC Feed native window style",
  );
  html = mustReplace(
    html,
    '  const NATIVE_WINDOW = NATIVE_PARAMS.has("widgetWindow");',
    '  const NATIVE_WINDOW = NATIVE_PARAMS.has("widgetWindow");\n  if (NATIVE_WINDOW) document.documentElement.classList.add("native-window");',
    "SC Feed native appearance scope",
  );
  html = mustReplace(
    html,
    '    } else if (!queue.length) hide();',
    '    } else if (NATIVE_WINDOW ? current?.preview === true : !queue.length) hide();',
    "SC Feed arrange exit",
  );
  html = mustReplace(
    html,
    'show({ source: "SC Feed", tag: "Preview",',
    'show({ preview: true, source: "SC Feed", tag: "Preview",',
    "SC Feed sample marker",
  );
  html = mustReplace(html, "\n</body>\n</html>", `${nativeWindowScript}\n</body>\n</html>`, "SC Feed native script");
  return html;
}

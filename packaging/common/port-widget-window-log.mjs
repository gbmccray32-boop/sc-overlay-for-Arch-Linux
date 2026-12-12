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
    const card = document.getElementById("panel");
    let arrange = false;
    let dragPointer = null;
    let resizePointer = null;
    const resizeHandle = document.createElement("div");
    resizeHandle.className = "archverse-native-resize-handle";
    resizeHandle.title = "Resize Log";
    resizeHandle.setAttribute("aria-hidden", "true");
    document.body.appendChild(resizeHandle);

${nativeWidgetChromeScript({ title: "Log" })}

    api.onState((state) => {
      nativeAppearanceInteractive = state?.interactive === true;
      applyNativeTheme(state?.theme);
      applyNativeAppearance();
      arrange = state?.arrangeMode === true;
      document.documentElement.classList.toggle("native-arrange", arrange);
      if (!arrange && state?.interactive !== true) nativeMenu.classList.remove("open");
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

export function portNativeLogWindow(input) {
  let html = input;
  html = mustReplace(
    html,
    '  body.embedded { overflow: visible; background: transparent; }\n  body.embedded #panel { width: 100%; height: 100%; margin: 0; }',
    '  body.embedded, body.native-window { overflow: visible; background: transparent; }\n  body.embedded #panel, body.native-window #panel { width: 100%; height: 100%; margin: 0; }\n  body.native-window #rows { font-size: calc(10.5px * var(--native-widget-text-scale, 1)); }\n  body.native-window #filter { font-size: calc(11px * var(--native-widget-text-scale, 1)); }\n  body.native-window .foot { font-size: calc(9.5px * var(--native-widget-text-scale, 1)); }\n  html.native-arrange #panel { cursor: move; touch-action: none; user-select: none; }\n  .archverse-native-resize-handle { display: none; }\n  html.native-arrange body.native-window .archverse-native-resize-handle { display: block; position: fixed; right: 0; bottom: 0; width: 28px; height: 28px; z-index: 2147483647; cursor: nwse-resize; touch-action: none; background: linear-gradient(135deg, transparent 0 42%, rgba(var(--accent-rgb), 0.92) 43% 53%, transparent 54% 62%, rgba(var(--accent-rgb), 0.92) 63% 73%, transparent 74%); }\n' + nativeWidgetChromeStyle,
    "Log native window style",
  );
  html = mustReplace(
    html,
    '  const EMBEDDED = new URLSearchParams(location.search).has("embedded");\n  if (EMBEDDED) document.body.classList.add("embedded");\n  // Same-origin bridge to the parent canvas (present only when embedded on the overlay).\n  const host = () => (EMBEDDED && window.parent) ? window.parent.__logViewHost : null;',
    '  const PARAMS = new URLSearchParams(location.search);\n  const NATIVE_PARAMS = new URLSearchParams(location.hash.slice(1));\n  const EMBEDDED = PARAMS.has("embedded");\n  const NATIVE_WINDOW = NATIVE_PARAMS.has("widgetWindow");\n  if (EMBEDDED) document.body.classList.add("embedded");\n  if (NATIVE_WINDOW) document.body.classList.add("native-window");\n  // Use the canvas bridge when embedded and the restricted preload bridge in a native window.\n  const host = () => (EMBEDDED && window.parent) ? window.parent.__logViewHost\n    : (NATIVE_WINDOW ? window.archverseNativeWidget : null);',
    "Log host bridge",
  );
  html = mustReplace(html, "\n</body>\n</html>", `${nativeWindowScript}\n</body>\n</html>`, "Log native script");
  return html;
}

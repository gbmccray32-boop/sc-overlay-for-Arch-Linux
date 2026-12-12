const { execFile } = require("node:child_process");
const { promisify } = require("node:util");

const run = promisify(execFile);
const helper = "/usr/lib/archverse-preview10/setup-hyprland";

async function offerHyprlandCardTitleBars(window, dialog) {
  if (!process.env.HYPRLAND_INSTANCE_SIGNATURE) return;
  try {
    await run(helper, ["--check"], { timeout: 5000 });
  } catch {
    // No supported config, the package helper is unavailable, or the rule already exists.
    return;
  }
  if (window.isDestroyed()) return;

  const { response } = await dialog.showMessageBox(window, {
    type: "question",
    title: "ArchVerse Setup",
    message: "Hide ArchVerse card title bars?",
    detail: "ArchVerse will back up your Hyprland config and add a rule for its overlay cards. Other windows will keep their current decorations.",
    buttons: ["Yes, hide title bars", "Keep title bars"],
    defaultId: 1,
    cancelId: 1,
  });
  if (response !== 0 || window.isDestroyed()) return;

  try {
    await run(helper, [], { timeout: 5000 });
  } catch (error) {
    console.error("[setup] Could not apply the Hyprland card rule:", error.message);
    if (!window.isDestroyed()) {
      await dialog.showMessageBox(window, {
        type: "warning",
        title: "ArchVerse Setup",
        message: "Could not hide ArchVerse card title bars",
        detail: "You can reopen First-time setup from the ArchVerse tray menu to try again.",
      });
    }
  }
}

module.exports = { offerHyprlandCardTitleBars };

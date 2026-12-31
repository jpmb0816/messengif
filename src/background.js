// Opens settings on install / toolbar click, and relays the keyboard shortcut.
chrome.runtime.onInstalled.addListener(({ reason }) => {
  if (reason === 'install') chrome.runtime.openOptionsPage();
});
chrome.action.onClicked.addListener(() => chrome.runtime.openOptionsPage());
chrome.commands.onCommand.addListener(async (command, tab) => {
  if (command !== 'toggle-picker' || !tab?.id) return;
  // Rejects on tabs without our content script, which is expected.
  chrome.tabs.sendMessage(tab.id, { type: 'toggle' }).catch(() => {});
});

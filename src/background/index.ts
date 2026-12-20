// Service worker: alarms, notifications and badge. Reads storage only; never contacts Crowdmark.

chrome.runtime.onInstalled.addListener((details) => {
  console.debug('[Markwise] installed', details.reason);
});

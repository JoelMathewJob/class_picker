// Background service worker
let lastSelectedElement = null;

// Open side panel when extension icon is clicked
chrome.action.onClicked.addListener((tab) => {
  chrome.sidePanel.open({ windowId: tab.windowId });
});

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  console.log('Background received message:', message);
  
  if (message.type === 'ELEMENT_SELECTED') {
    // Store the selected element data
    lastSelectedElement = message.data;
    
    // Store in chrome.storage so sidepanel can retrieve it
    chrome.storage.local.set({ 
      lastSelectedElement: message.data,
      timestamp: Date.now()
    }, () => {
      console.log('Stored element data:', message.data);
    });
    
    return true;
  }
  
  if (message.type === 'GET_LAST_SELECTED') {
    sendResponse({ data: lastSelectedElement });
    return true;
  }
  
  if (message.type === 'SELECT_MODE_CANCELLED') {
    chrome.storage.local.set({ selectModeCancelled: true });
    return true;
  }
  
  if (message.type === 'SEARCH_RESULTS') {
    chrome.storage.local.set({ 
      searchResults: message.data,
      timestamp: Date.now()
    });
    return true;
  }
});

console.log('Element Inspector background script loaded');
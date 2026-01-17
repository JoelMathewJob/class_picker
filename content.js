// Content script - runs on every page
let isSelectModeActive = false;
let currentHighlight = null;
let allFoundElements = []; // Store references to found elements

// Listen for messages from popup
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  console.log('Content script received:', request);
  
  if (request.action === 'SEARCH_ELEMENTS') {
    const results = searchElements(request.query);
    sendResponse({ success: true, results: results });
    return true;
  }
  
  if (request.action === 'ENABLE_SELECT_MODE') {
    enableSelectMode();
    sendResponse({ success: true });
    return true;
  }
  
  if (request.action === 'DISABLE_SELECT_MODE') {
    disableSelectMode();
    sendResponse({ success: true });
    return true;
  }
  
  if (request.action === 'HIGHLIGHT_ELEMENT') {
    highlightAndScrollToElement(request.index);
    sendResponse({ success: true });
    return true;
  }
  
  if (request.action === 'REMOVE_HIGHLIGHT') {
    removeAllHighlights();
    sendResponse({ success: true });
    return true;
  }
});

function isElementVisible(el) {
  if (!el || !(el instanceof Element)) return false;
  
  const style = window.getComputedStyle(el);
  
  // Check if element is hidden via CSS
  if (style.display === 'none' || 
      style.visibility === 'hidden' || 
      style.opacity === '0') {
    return false;
  }
  
  // Check if element has dimensions
  const rect = el.getBoundingClientRect();
  if (rect.width === 0 || rect.height === 0) {
    return false;
  }
  
  return true;
}

function searchElements(query) {
  console.log('Searching for:', query);
  const results = [];
  allFoundElements = []; // Clear previous references
  
  // Only search visible HTML elements, exclude script, style, link, meta, etc.
  const excludedTags = ['script', 'style', 'link', 'meta', 'noscript', 'head', 'title', 'base'];
  const allElements = document.querySelectorAll('*');
  const searchQuery = query.toLowerCase().trim();

  allElements.forEach((el) => {
    // Skip excluded tags
    if (excludedTags.includes(el.tagName.toLowerCase())) {
      return;
    }
    
    let matches = false;
    
    // Check tag name
    if (el.tagName.toLowerCase().includes(searchQuery)) {
      matches = true;
    }
    
    // Check all attributes
    if (el.hasAttributes()) {
      Array.from(el.attributes).forEach(attr => {
        const attrName = attr.name.toLowerCase();
        const attrValue = (attr.value || '').toLowerCase();
        
        if (attrName.includes(searchQuery) || attrValue.includes(searchQuery)) {
          matches = true;
        }
      });
    }
    
    // Check specific common attributes
    const attributesToCheck = [
      'placeholder', 'title', 'alt', 'name', 'id', 'value', 
      'aria-label', 'aria-placeholder', 'role', 'type', 
      'href', 'src', 'data-testid', 'data-id'
    ];
    
    attributesToCheck.forEach(attrName => {
      const attrValue = el.getAttribute(attrName);
      if (attrValue && attrValue.toLowerCase().includes(searchQuery)) {
        matches = true;
      }
    });
    
    // Check class names
    if (el.className) {
      const classStr = typeof el.className === 'string' ? el.className : el.className.baseVal || '';
      if (classStr.toLowerCase().includes(searchQuery)) {
        matches = true;
      }
    }
    
    // Check text content (only direct text nodes)
    const directText = getDirectText(el);
    if (directText.toLowerCase().includes(searchQuery)) {
      matches = true;
    }

    if (matches) {
      allFoundElements.push(el); // Store reference
      const info = getElementInfo(el, allFoundElements.length - 1);
      results.push(info);
    }
  });

  console.log(`Found ${results.length} matching elements`);
  return results.slice(0, 100);
}

function getDirectText(el) {
  let text = '';
  for (let node of el.childNodes) {
    if (node.nodeType === Node.TEXT_NODE) {
      text += node.textContent.trim() + ' ';
    }
  }
  return text.trim();
}

function getElementInfo(el, index) {
  const attrs = {};
  
  if (el.hasAttributes()) {
    Array.from(el.attributes).forEach(attr => {
      attrs[attr.name] = attr.value;
    });
  }

  const classStr = el.className ? 
    (typeof el.className === 'string' ? el.className : el.className.baseVal || '') : '';
  
  const classes = classStr.split(' ').filter(c => c.trim());

  return {
    index: index,
    tag: el.tagName.toLowerCase(),
    selector: generateCSSSelector(el),
    xpath: generateXPath(el),
    id: el.id || '',
    classes: classes,
    attributes: attrs,
    text: getDirectText(el).substring(0, 150),
    parent: el.parentElement ? {
      tag: el.parentElement.tagName.toLowerCase(),
      id: el.parentElement.id || '',
      classes: el.parentElement.className ? 
        (typeof el.parentElement.className === 'string' ? el.parentElement.className : el.parentElement.className.baseVal || '') : ''
    } : null,
    isVisible: isElementVisible(el)
  };
}

function generateCSSSelector(el) {
  if (el.id) {
    return `#${el.id}`;
  }
  
  let selector = el.tagName.toLowerCase();
  
  if (el.className) {
    const classStr = typeof el.className === 'string' ? el.className : el.className.baseVal || '';
    const classes = classStr.split(' ').filter(c => c.trim());
    if (classes.length > 0) {
      selector += '.' + classes.slice(0, 3).join('.');
    }
  }

  // Add nth-of-type if needed
  if (el.parentElement) {
    const siblings = Array.from(el.parentElement.children).filter(child => 
      child.tagName === el.tagName
    );
    if (siblings.length > 1) {
      const index = siblings.indexOf(el) + 1;
      selector += `:nth-of-type(${index})`;
    }
  }

  return selector;
}

function generateXPath(el) {
  if (el.id) {
    return `//*[@id="${el.id}"]`;
  }
  
  if (el === document.body) {
    return '/html/body';
  }
  
  if (!el.parentNode) {
    return '';
  }
  
  let ix = 0;
  const siblings = el.parentNode.childNodes;
  
  for (let i = 0; i < siblings.length; i++) {
    const sibling = siblings[i];
    if (sibling === el) {
      const parentPath = generateXPath(el.parentNode);
      return parentPath + '/' + el.tagName.toLowerCase() + '[' + (ix + 1) + ']';
    }
    if (sibling.nodeType === 1 && sibling.tagName === el.tagName) {
      ix++;
    }
  }
  
  return '';
}

function highlightAndScrollToElement(index) {
  // Remove previous highlights
  removeAllHighlights();
  
  if (index >= 0 && index < allFoundElements.length) {
    const element = allFoundElements[index];
    
    // Add highlight
    element.classList.add('element-inspector-selected');
    
    // Scroll to element
    element.scrollIntoView({
      behavior: 'smooth',
      block: 'center',
      inline: 'center'
    });
    
    // Flash effect
    let flashCount = 0;
    const flashInterval = setInterval(() => {
      element.classList.toggle('element-inspector-selected');
      flashCount++;
      if (flashCount >= 6) {
        clearInterval(flashInterval);
        element.classList.add('element-inspector-selected');
      }
    }, 200);
  }
}

function removeAllHighlights() {
  document.querySelectorAll('.element-inspector-selected').forEach(el => {
    el.classList.remove('element-inspector-selected');
  });
}

function enableSelectMode() {
  if (isSelectModeActive) return;
  
  console.log('Select mode enabled');
  isSelectModeActive = true;
  
  document.addEventListener('mousemove', handleMouseMove, true);
  document.addEventListener('click', handleClick, true);
  document.addEventListener('keydown', handleKeyDown, true);
}

function disableSelectMode() {
  if (!isSelectModeActive) return;
  
  console.log('Select mode disabled');
  isSelectModeActive = false;
  
  document.removeEventListener('mousemove', handleMouseMove, true);
  document.removeEventListener('click', handleClick, true);
  document.removeEventListener('keydown', handleKeyDown, true);
  
  if (currentHighlight) {
    currentHighlight.classList.remove('element-inspector-highlight');
    currentHighlight = null;
  }
}

function handleMouseMove(e) {
  // Skip if hovering over script, style, or other excluded elements
  const excludedTags = ['script', 'style', 'link', 'meta', 'noscript', 'head', 'title'];
  if (excludedTags.includes(e.target.tagName.toLowerCase())) {
    return;
  }
  
  if (currentHighlight) {
    currentHighlight.classList.remove('element-inspector-highlight');
  }
  currentHighlight = e.target;
  currentHighlight.classList.add('element-inspector-highlight');
}

function handleClick(e) {
  // Skip if clicking on script, style, or other excluded elements
  const excludedTags = ['script', 'style', 'link', 'meta', 'noscript', 'head', 'title'];
  if (excludedTags.includes(e.target.tagName.toLowerCase())) {
    return;
  }
  
  e.preventDefault();
  e.stopPropagation();
  
  const elementInfo = getElementInfo(e.target, -1);
  
  // Add visual feedback
  e.target.classList.remove('element-inspector-highlight');
  e.target.classList.add('element-inspector-selected');
  setTimeout(() => {
    e.target.classList.remove('element-inspector-selected');
  }, 1000);
  
  // Send to background script which will forward to popup
  chrome.runtime.sendMessage({
    type: 'ELEMENT_SELECTED',
    data: elementInfo
  });
  
  console.log('Element selected:', elementInfo);
  
  disableSelectMode();
}

function handleKeyDown(e) {
  if (e.key === 'Escape') {
    disableSelectMode();
    chrome.runtime.sendMessage({ type: 'SELECT_MODE_CANCELLED' });
  }
}

console.log('Element Inspector content script loaded');
let isSelectMode = false;
let checkInterval = null;

document.getElementById('searchBtn').addEventListener('click', searchElements);
document.getElementById('selectBtn').addEventListener('click', toggleSelectMode);
document.getElementById('searchInput').addEventListener('keypress', (e) => {
  if (e.key === 'Enter') searchElements();
});

// Check for selected element when popup opens
window.addEventListener('load', () => {
  chrome.storage.local.get(['lastSelectedElement'], (result) => {
    if (result.lastSelectedElement) {
      displayResults([result.lastSelectedElement]);
      // Clear it after displaying
      chrome.storage.local.remove('lastSelectedElement');
    }
  });
});

async function searchElements() {
  const query = document.getElementById('searchInput').value.trim();
  if (!query) {
    alert('Please enter a search term');
    return;
  }

  const resultsDiv = document.getElementById('results');
  resultsDiv.innerHTML = '<div class="no-results">Searching...</div>';

  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    
    chrome.tabs.sendMessage(
      tab.id,
      { action: 'SEARCH_ELEMENTS', query: query },
      (response) => {
        if (chrome.runtime.lastError) {
          console.error('Error:', chrome.runtime.lastError);
          resultsDiv.innerHTML = '<div class="no-results">Error: Please refresh the page and try again</div>';
          return;
        }
        
        if (response && response.success) {
          console.log('Search results:', response.results);
          displayResults(response.results);
        } else {
          resultsDiv.innerHTML = '<div class="no-results">No results found</div>';
        }
      }
    );
  } catch (error) {
    console.error('Search error:', error);
    resultsDiv.innerHTML = '<div class="no-results">Error occurred during search</div>';
  }
}

async function toggleSelectMode() {
  const btn = document.getElementById('selectBtn');
  isSelectMode = !isSelectMode;

  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });

  if (isSelectMode) {
    btn.textContent = 'Selecting... (Press ESC to cancel)';
    btn.classList.add('active');
    
    // Enable select mode
    chrome.tabs.sendMessage(
      tab.id,
      { action: 'ENABLE_SELECT_MODE' },
      (response) => {
        if (chrome.runtime.lastError) {
          console.error('Error enabling select mode:', chrome.runtime.lastError);
          alert('Please refresh the page and try again');
          isSelectMode = false;
          btn.textContent = 'Select Element on Page';
          btn.classList.remove('active');
          return;
        }
        console.log('Select mode enabled');
      }
    );
    
    // Start checking for selected element
    startCheckingForSelection();
    
  } else {
    btn.textContent = 'Select Element on Page';
    btn.classList.remove('active');
    
    // Disable select mode
    chrome.tabs.sendMessage(
      tab.id,
      { action: 'DISABLE_SELECT_MODE' },
      (response) => {
        console.log('Select mode disabled');
      }
    );
    
    stopCheckingForSelection();
  }
}

function startCheckingForSelection() {
  // Check every 300ms if an element was selected
  checkInterval = setInterval(() => {
    chrome.storage.local.get(['lastSelectedElement', 'selectModeCancelled'], (result) => {
      if (result.lastSelectedElement) {
        displayResults([result.lastSelectedElement]);
        chrome.storage.local.remove('lastSelectedElement');
        
        // Update button state
        isSelectMode = false;
        const btn = document.getElementById('selectBtn');
        btn.textContent = 'Select Element on Page';
        btn.classList.remove('active');
        
        stopCheckingForSelection();
      }
      
      if (result.selectModeCancelled) {
        chrome.storage.local.remove('selectModeCancelled');
        isSelectMode = false;
        const btn = document.getElementById('selectBtn');
        btn.textContent = 'Select Element on Page';
        btn.classList.remove('active');
        stopCheckingForSelection();
      }
    });
  }, 300);
}

function stopCheckingForSelection() {
  if (checkInterval) {
    clearInterval(checkInterval);
    checkInterval = null;
  }
}

async function highlightElement(index) {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  chrome.tabs.sendMessage(tab.id, { action: 'HIGHLIGHT_ELEMENT', index: index });
}

async function removeHighlight() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  chrome.tabs.sendMessage(tab.id, { action: 'REMOVE_HIGHLIGHT' });
}

function displayResults(elements) {
  const resultsDiv = document.getElementById('results');
  
  if (!elements || elements.length === 0) {
    resultsDiv.innerHTML = '<div class="no-results">No elements found</div>';
    return;
  }

  resultsDiv.innerHTML = `
    <div style="padding: 10px; background: #e3f2fd; border-bottom: 2px solid #2196F3; font-weight: 600; position: sticky; top: 0; z-index: 10;">
      Found ${elements.length} element${elements.length > 1 ? 's' : ''} (Hover to highlight on page)
    </div>
  ` + elements.map((el, idx) => `
    <div class="element-item" data-index="${el.index !== undefined ? el.index : idx}" style="position: relative;">
      <div class="element-tag">&lt;${escapeHtml(el.tag)}&gt;</div>
      
      <div class="element-detail">
        <span class="label">CSS Selector:</span> 
        <span class="value">${escapeHtml(el.selector)}</span>
      </div>
      
      ${el.xpath ? `
        <div class="element-detail">
          <span class="label">XPath:</span> 
          <span class="value">${escapeHtml(el.xpath)}</span>
        </div>
      ` : ''}
      
      <div class="element-detail">
        <span class="label">ID:</span> 
        <span class="value">${escapeHtml(el.id)}</span>
      </div>
      
      <div class="element-detail">
        <span class="label">Classes:</span> 
        <span class="value">${el.classes && el.classes.length ? escapeHtml(el.classes.join(', ')) : 'none'}</span>
      </div>
      
      <div class="element-detail">
        <span class="label">Attributes:</span> 
        <div class="value" style="margin-top: 5px;">
          ${Object.entries(el.attributes || {}).map(([k, v]) => 
            `<div style="margin: 2px 0; padding-left: 10px; font-size: 11px;">• ${escapeHtml(k)} = "${escapeHtml(v.substring(0, 80))}${v.length > 80 ? '...' : ''}"</div>`
          ).join('') || 'none'}
        </div>
      </div>
      
      ${el.text ? `
        <div class="element-detail">
          <span class="label">Text:</span> 
          <span class="value">${escapeHtml(el.text.substring(0, 100))}${el.text.length > 100 ? '...' : ''}</span>
        </div>
      ` : ''}
      
      ${el.parent ? `
        <div class="element-detail">
          <span class="label">Parent:</span> 
          <span class="value">&lt;${escapeHtml(el.parent.tag)}&gt; ${el.parent.id !== 'none' ? `#${escapeHtml(el.parent.id)}` : ''} ${el.parent.classes !== 'none' ? `.${escapeHtml(el.parent.classes.split(' ').join('.'))}` : ''}</span>
        </div>
      ` : ''}
      
      <div style="display: flex; gap: 8px; flex-wrap: wrap;">
        <button class="copy-btn" data-text="${escapeHtml(el.selector)}">
          Copy CSS
        </button>
        ${el.xpath ? `
          <button class="copy-btn" data-text="${escapeHtml(el.xpath)}">
            Copy XPath
          </button>
        ` : ''}
        <button class="copy-btn" style="background: #2196F3;" data-index="${el.index !== undefined ? el.index : idx}">
          📍 Show on Page
        </button>
      </div>
    </div>
  `).join('');

  // Add hover handlers for highlighting
  document.querySelectorAll('.element-item').forEach(item => {
    const index = parseInt(item.getAttribute('data-index'));
    
    item.addEventListener('mouseenter', () => {
      if (index >= 0) {
        highlightElement(index);
      }
    });
    
    item.addEventListener('mouseleave', () => {
      removeHighlight();
    });
  });

  // Add click handlers for copy buttons and show buttons
  document.querySelectorAll('.copy-btn').forEach(btn => {
    btn.addEventListener('click', async (e) => {
      e.stopPropagation(); // Prevent triggering parent hover
      
      // Check if it's a "Show on Page" button
      const showIndex = e.target.getAttribute('data-index');
      if (showIndex !== null && e.target.textContent.includes('Show on Page')) {
        highlightElement(parseInt(showIndex));
        return;
      }
      
      // Otherwise it's a copy button
      const text = e.target.getAttribute('data-text');
      if (text) {
        try {
          await navigator.clipboard.writeText(text);
          const originalText = e.target.textContent;
          const originalBg = e.target.style.background;
          e.target.textContent = '✓ Copied!';
          e.target.style.background = '#4CAF50';
          setTimeout(() => {
            e.target.textContent = originalText;
            e.target.style.background = originalBg;
          }, 1500);
        } catch (err) {
          console.error('Failed to copy:', err);
          alert('Failed to copy to clipboard');
        }
      }
    });
  });
}

function escapeHtml(text) {
  if (!text) return '';
  const div = document.createElement('div');
  div.textContent = String(text);
  return div.innerHTML;
}

// Cleanup when popup closes
window.addEventListener('beforeunload', () => {
  stopCheckingForSelection();
  removeHighlight();
});
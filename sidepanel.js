let isSelectMode = false;
let currentTab = null;
let allElements = [];
let groupedElements = {};
let activeTag = 'all';
let visibilityFilter = false;
let currentHighlightedIndex = null;

chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
  if (tabs[0]) currentTab = tabs[0];
});

chrome.tabs.onActivated.addListener((activeInfo) => {
  chrome.tabs.get(activeInfo.tabId, (tab) => {
    currentTab = tab;
  });
});

document.getElementById('searchBtn').addEventListener('click', searchElements);
document.getElementById('selectBtn').addEventListener('click', toggleSelectMode);
document.getElementById('clearBtn').addEventListener('click', clearResults);
document.getElementById('visibilityBtn').addEventListener('click', toggleVisibilityFilter);
document.getElementById('searchInput').addEventListener('keypress', (e) => {
  if (e.key === 'Enter') searchElements();
});

window.addEventListener('load', () => {
  chrome.storage.local.get(['lastSelectedElement'], (result) => {
    if (result.lastSelectedElement) {
      displayResults([result.lastSelectedElement]);
      chrome.storage.local.remove('lastSelectedElement');
    }
  });
  
  setInterval(checkForSelectedElement, 300);
});

function checkForSelectedElement() {
  chrome.storage.local.get(['lastSelectedElement', 'selectModeCancelled'], (result) => {
    if (result.lastSelectedElement) {
      displayResults([result.lastSelectedElement]);
      chrome.storage.local.remove('lastSelectedElement');
      
      if (isSelectMode) {
        isSelectMode = false;
        const btn = document.getElementById('selectBtn');
        btn.textContent = 'Select';
        btn.classList.remove('active');
      }
    }
    
    if (result.selectModeCancelled) {
      chrome.storage.local.remove('selectModeCancelled');
      if (isSelectMode) {
        isSelectMode = false;
        const btn = document.getElementById('selectBtn');
        btn.textContent = 'Select';
        btn.classList.remove('active');
      }
    }
  });
}

function toggleVisibilityFilter() {
  visibilityFilter = !visibilityFilter;
  const btn = document.getElementById('visibilityBtn');
  
  if (visibilityFilter) {
    btn.classList.add('active');
  } else {
    btn.classList.remove('active');
  }
  
  // Re-render with filter applied
  if (allElements.length > 0) {
    const filteredElements = visibilityFilter 
      ? allElements.filter(el => el.isVisible) 
      : allElements;
    
    groupedElements = groupElementsByTag(filteredElements);
    createTabs(groupedElements);
    
    if (activeTag === 'all') {
      renderElements(filteredElements);
    } else {
      renderElements(groupedElements[activeTag] || []);
    }
  }
}

async function searchElements() {
  const query = document.getElementById('searchInput').value.trim();
  if (!query) return;

  const resultsDiv = document.getElementById('results');
  resultsDiv.innerHTML = '<div class="loading"><div class="spinner"></div></div>';
  document.getElementById('tabsSection').classList.remove('show');

  try {
    if (!currentTab) {
      const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
      currentTab = tabs[0];
    }
    
    chrome.tabs.sendMessage(
      currentTab.id,
      { action: 'SEARCH_ELEMENTS', query: query },
      (response) => {
        if (chrome.runtime.lastError) {
          resultsDiv.innerHTML = `
            <div class="no-results">
              <svg width="56" height="56" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5">
                <circle cx="12" cy="12" r="10"></circle>
                <line x1="12" y1="8" x2="12" y2="12"></line>
                <line x1="12" y1="16" x2="12.01" y2="16"></line>
              </svg>
              <div class="no-results-text">Please refresh the page and try again</div>
            </div>`;
          return;
        }
        
        if (response && response.success) {
          displayResults(response.results);
        } else {
          resultsDiv.innerHTML = `
            <div class="no-results">
              <svg width="56" height="56" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5">
                <circle cx="11" cy="11" r="8"></circle>
                <path d="m21 21-4.35-4.35"></path>
              </svg>
              <div class="no-results-text">No elements found</div>
            </div>`;
        }
      }
    );
  } catch (error) {
    resultsDiv.innerHTML = `
      <div class="no-results">
        <svg width="56" height="56" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5">
          <circle cx="12" cy="12" r="10"></circle>
          <line x1="15" y1="9" x2="9" y2="15"></line>
          <line x1="9" y1="9" x2="15" y2="15"></line>
        </svg>
        <div class="no-results-text">Error occurred</div>
      </div>`;
  }
}

async function toggleSelectMode() {
  const btn = document.getElementById('selectBtn');
  isSelectMode = !isSelectMode;

  if (!currentTab) {
    const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
    currentTab = tabs[0];
  }

  if (isSelectMode) {
    btn.textContent = 'Cancel';
    btn.classList.add('active');
    
    chrome.tabs.sendMessage(
      currentTab.id,
      { action: 'ENABLE_SELECT_MODE' },
      (response) => {
        if (chrome.runtime.lastError) {
          isSelectMode = false;
          btn.textContent = 'Select';
          btn.classList.remove('active');
        }
      }
    );
  } else {
    btn.textContent = 'Select';
    btn.classList.remove('active');
    chrome.tabs.sendMessage(currentTab.id, { action: 'DISABLE_SELECT_MODE' });
  }
}

function clearResults() {
  document.getElementById('results').innerHTML = `
    <div class="no-results">
      <svg width="56" height="56" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5">
        <circle cx="11" cy="11" r="8"></circle>
        <path d="m21 21-4.35-4.35"></path>
      </svg>
      <div class="no-results-text">Search for elements or select them on the page</div>
    </div>`;
  document.getElementById('searchInput').value = '';
  document.getElementById('tabsSection').classList.remove('show');
  allElements = [];
  groupedElements = {};
  activeTag = 'all';
  removeHighlight();
}

async function highlightElement(index) {
  if (!currentTab) {
    const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
    currentTab = tabs[0];
  }
  
  // Highlight card in sidebar
  document.querySelectorAll('.element-item').forEach(item => {
    item.classList.remove('highlighted');
  });
  
  const card = document.querySelector(`[data-index="${index}"]`);
  if (card) {
    card.classList.add('highlighted');
  }
  
  currentHighlightedIndex = index;
  chrome.tabs.sendMessage(currentTab.id, { action: 'HIGHLIGHT_ELEMENT', index: index });
}

async function removeHighlight() {
  if (!currentTab) {
    const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
    currentTab = tabs[0];
  }
  
  document.querySelectorAll('.element-item').forEach(item => {
    item.classList.remove('highlighted');
  });
  
  currentHighlightedIndex = null;
  chrome.tabs.sendMessage(currentTab.id, { action: 'REMOVE_HIGHLIGHT' });
}

function groupElementsByTag(elements) {
  const groups = {};
  elements.forEach(el => {
    const tag = el.tag.toLowerCase();
    if (!groups[tag]) groups[tag] = [];
    groups[tag].push(el);
  });
  return groups;
}

function createTabs(grouped) {
  const tabsContainer = document.getElementById('tabs');
  const tabsSection = document.getElementById('tabsSection');
  const sortedTags = Object.keys(grouped).sort();
  const totalCount = Object.values(grouped).reduce((sum, arr) => sum + arr.length, 0);
  
  let tabsHTML = `<button class="tab active" data-tag="all">all <span class="tab-count">${totalCount}</span></button>`;
  
  sortedTags.forEach(tag => {
    tabsHTML += `<button class="tab" data-tag="${tag}">${tag} <span class="tab-count">${grouped[tag].length}</span></button>`;
  });
  
  tabsContainer.innerHTML = tabsHTML;
  tabsSection.classList.add('show');
  
  document.querySelectorAll('.tab').forEach(tab => {
    tab.addEventListener('click', () => {
      document.querySelectorAll('.tab').forEach(t => t.classList.remove('active'));
      tab.classList.add('active');
      
      const selectedTag = tab.getAttribute('data-tag');
      activeTag = selectedTag;
      
      if (selectedTag === 'all') {
        const filtered = visibilityFilter ? allElements.filter(el => el.isVisible) : allElements;
        renderElements(filtered);
      } else {
        renderElements(groupedElements[selectedTag] || []);
      }
    });
  });
}

function displayResults(elements) {
  if (!elements || elements.length === 0) {
    document.getElementById('results').innerHTML = `
      <div class="no-results">
        <svg width="56" height="56" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5">
          <circle cx="11" cy="11" r="8"></circle>
          <path d="m21 21-4.35-4.35"></path>
        </svg>
        <div class="no-results-text">No elements found</div>
      </div>`;
    document.getElementById('tabsSection').classList.remove('show');
    return;
  }

  allElements = elements;
  const filteredElements = visibilityFilter ? elements.filter(el => el.isVisible) : elements;
  groupedElements = groupElementsByTag(filteredElements);
  activeTag = 'all';
  createTabs(groupedElements);
  renderElements(filteredElements);
}

function renderElements(elements) {
  const resultsDiv = document.getElementById('results');
  
  if (!elements || elements.length === 0) {
    resultsDiv.innerHTML = `
      <div class="no-results">
        <svg width="56" height="56" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5">
          <circle cx="11" cy="11" r="8"></circle>
          <path d="m21 21-4.35-4.35"></path>
        </svg>
        <div class="no-results-text">No elements in this category</div>
      </div>`;
    return;
  }

  resultsDiv.innerHTML = `<div class="results-header">${elements.length} Result${elements.length > 1 ? 's' : ''}</div>` + 
    elements.map((el, idx) => `
      <div class="element-item ${currentHighlightedIndex === (el.index !== undefined ? el.index : idx) ? 'highlighted' : ''}" data-index="${el.index !== undefined ? el.index : idx}">
        <div class="element-header">
          <div class="element-tag">&lt;${escapeHtml(el.tag)}&gt;</div>
          <div class="visibility-badge ${el.isVisible ? 'visible' : 'hidden'}">
            ${el.isVisible ? 'Visible' : 'Hidden'}
          </div>
        </div>
        
        <div class="primary-info">
          ${el.id ? `
            <div class="info-row">
              <span class="label">ID</span>
              <span class="value">${escapeHtml(el.id)}</span>
            </div>
          ` : ''}
          
          ${el.classes && el.classes.length ? `
            <div class="info-row">
              <span class="label">Classes</span>
              <span class="value">${escapeHtml(el.classes.join(' '))}</span>
            </div>
          ` : ''}
          
          ${el.parent ? `
            <div class="info-row">
              <span class="label">Parent</span>
              <span class="value">&lt;${escapeHtml(el.parent.tag)}&gt;${el.parent.id ? ' #' + escapeHtml(el.parent.id) : ''}</span>
            </div>
          ` : ''}
        </div>
        
        <div class="secondary-info" id="secondary-${el.index !== undefined ? el.index : idx}">
          <div class="info-row">
            <span class="label">Selector</span>
            <span class="value">${escapeHtml(el.selector)}</span>
          </div>
          
          ${el.xpath ? `
            <div class="info-row">
              <span class="label">XPath</span>
              <span class="value">${escapeHtml(el.xpath)}</span>
            </div>
          ` : ''}
          
          ${el.text ? `
            <div class="info-row">
              <span class="label">Text</span>
              <span class="value">${escapeHtml(el.text.substring(0, 100))}${el.text.length > 100 ? '...' : ''}</span>
            </div>
          ` : ''}
          
          ${Object.keys(el.attributes || {}).length > 0 ? `
            <div class="info-row">
              <span class="label">Attributes</span>
              <div class="attribute-list">
                ${Object.entries(el.attributes || {}).map(([k, v]) => 
                  `<div class="attribute-item">${escapeHtml(k)}="${escapeHtml(v.substring(0, 60))}${v.length > 60 ? '...' : ''}"</div>`
                ).join('')}
              </div>
            </div>
          ` : ''}
        </div>
        
        <div class="action-bar">
          <button class="action-btn show-more-btn" data-target="secondary-${el.index !== undefined ? el.index : idx}">
            Show More
          </button>
          <button class="action-btn" data-text="${escapeHtml(el.selector)}">Copy CSS</button>
          ${el.xpath ? `<button class="action-btn" data-text="${escapeHtml(el.xpath)}">Copy XPath</button>` : ''}
        </div>
      </div>
    `).join('');

  // Add show more handlers
  document.querySelectorAll('.show-more-btn').forEach(btn => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const targetId = btn.getAttribute('data-target');
      const section = document.getElementById(targetId);
      
      if (section.classList.contains('show')) {
        section.classList.remove('show');
        btn.textContent = 'Show More';
      } else {
        section.classList.add('show');
        btn.textContent = 'Show Less';
      }
    });
  });

  document.querySelectorAll('.element-item').forEach(item => {
    const index = parseInt(item.getAttribute('data-index'));
    item.addEventListener('mouseenter', () => {
      if (index >= 0) highlightElement(index);
    });
    item.addEventListener('mouseleave', () => removeHighlight());
    item.addEventListener('click', () => {
      if (index >= 0) highlightElement(index);
    });
  });

  document.querySelectorAll('.action-btn:not(.show-more-btn)').forEach(btn => {
    btn.addEventListener('click', async (e) => {
      e.stopPropagation();
      const text = e.target.getAttribute('data-text');
      if (text) {
        try {
          await navigator.clipboard.writeText(text);
          const originalText = e.target.textContent;
          e.target.textContent = 'Copied!';
          setTimeout(() => {
            e.target.textContent = originalText;
          }, 1500);
        } catch (err) {
          console.error('Failed to copy:', err);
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
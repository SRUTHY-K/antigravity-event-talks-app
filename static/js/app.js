// State Management
let state = {
    rawEntries: [],     // Raw entries from API
    allUpdates: [],     // Parsed list of individual updates
    filteredUpdates: [],// List after search and filters
    selectedIds: new Set(), // Set of selected update IDs
    activeFilters: {
        search: '',
        categories: new Set(),
        timeRange: 'all' // 'all', '7d', '30d', '90d'
    },
    isLoading: false,
    lastUpdated: null
};

// DOM Elements
const searchInput = document.getElementById('search-input');
const filterItems = document.querySelectorAll('.filter-item');
const timeBtns = document.querySelectorAll('.time-btn');
const refreshBtn = document.getElementById('refresh-btn');
const refreshIcon = refreshBtn ? refreshBtn.querySelector('i') : null;
const feedContent = document.getElementById('feed-content');
const lastUpdatedSpan = document.getElementById('last-updated-time');
const tweetSelectedBtn = document.getElementById('tweet-selected-btn');

// Stat Elements
const statTotal = document.getElementById('stat-total');
const statFeatures = document.getElementById('stat-features');
const statIssues = document.getElementById('stat-issues');

// Modal Elements
const modalOverlay = document.getElementById('tweet-modal');
const modalClose = document.getElementById('modal-close');
const composerTextarea = document.getElementById('composer-textarea');
const charCountText = document.getElementById('char-count');
const progressCircle = document.querySelector('.progress-ring-circle');
const sendTweetBtn = document.getElementById('send-tweet-btn');

// Toast Container
const toastContainer = document.getElementById('toast-container');

// Progress ring calculations
let circleRadius, circleCircumference;
if (progressCircle) {
    circleRadius = progressCircle.r.baseVal.value;
    circleCircumference = circleRadius * 2 * Math.PI;
    progressCircle.style.strokeDasharray = `${circleCircumference} ${circleCircumference}`;
    progressCircle.style.strokeDashoffset = circleCircumference;
}

// -------------------------------------------------------------
// Core Initialization
// -------------------------------------------------------------
document.addEventListener('DOMContentLoaded', () => {
    initTheme();
    setupEventListeners();
    fetchReleases();
});

function initTheme() {
    const savedTheme = localStorage.getItem('theme') || 'dark';
    const themeToggle = document.getElementById('theme-toggle');
    
    if (savedTheme === 'light') {
        document.body.classList.add('light-theme');
        if (themeToggle) themeToggle.checked = true;
    } else {
        document.body.classList.remove('light-theme');
        if (themeToggle) themeToggle.checked = false;
    }
}

function setupEventListeners() {
    // Search
    if (searchInput) {
        searchInput.addEventListener('input', (e) => {
            state.activeFilters.search = e.target.value.toLowerCase();
            applyFilters();
        });
    }

    // Category Filters
    filterItems.forEach(item => {
        item.addEventListener('click', () => {
            const category = item.dataset.category;
            item.classList.toggle('active');
            
            if (state.activeFilters.categories.has(category)) {
                state.activeFilters.categories.delete(category);
            } else {
                state.activeFilters.categories.add(category);
            }
            applyFilters();
        });
    });

    // Time Filters
    timeBtns.forEach(btn => {
        btn.addEventListener('click', () => {
            timeBtns.forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
            state.activeFilters.timeRange = btn.dataset.time;
            applyFilters();
        });
    });

    // Refresh
    if (refreshBtn) {
        refreshBtn.addEventListener('click', fetchReleases);
    }

    // Export CSV
    const exportCsvBtn = document.getElementById('export-csv-btn');
    if (exportCsvBtn) {
        exportCsvBtn.addEventListener('click', exportToCSV);
    }

    // Theme Toggle Switch
    const themeToggle = document.getElementById('theme-toggle');
    if (themeToggle) {
        themeToggle.addEventListener('change', (e) => {
            if (e.target.checked) {
                document.body.classList.add('light-theme');
                localStorage.setItem('theme', 'light');
                showToast('Swapped to Light Theme', 'info');
            } else {
                document.body.classList.remove('light-theme');
                localStorage.setItem('theme', 'dark');
                showToast('Swapped to Dark Theme', 'info');
            }
        });
    }

    // Tweet Selected
    if (tweetSelectedBtn) {
        tweetSelectedBtn.addEventListener('click', openComposerForSelected);
    }

    // Modal Close
    if (modalClose) {
        modalClose.addEventListener('click', closeComposer);
    }
    if (modalOverlay) {
        modalOverlay.addEventListener('click', (e) => {
            if (e.target === modalOverlay) closeComposer();
        });
    }

    // Composer Input Validation
    if (composerTextarea) {
        composerTextarea.addEventListener('input', updateCharCount);
    }

    // Trigger Tweet send
    if (sendTweetBtn) {
        sendTweetBtn.addEventListener('click', publishTweet);
    }
}

// -------------------------------------------------------------
// Data Fetching and Parsing
// -------------------------------------------------------------
async function fetchReleases() {
    if (state.isLoading) return;
    
    setLoading(true);
    try {
        const response = await fetch('/api/releases');
        if (!response.ok) throw new Error('API server returned an error');
        
        const data = await response.json();
        
        state.rawEntries = data.entries || [];
        state.allUpdates = parseAllEntries(state.rawEntries);
        state.selectedIds.clear();
        
        state.lastUpdated = new Date();
        if (lastUpdatedSpan) {
            lastUpdatedSpan.textContent = state.lastUpdated.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
        }
        
        showToast('Successfully updated release notes feed', 'success');
        applyFilters();
        
    } catch (error) {
        console.error('Error fetching release notes:', error);
        showToast('Failed to fetch release notes. Please try again.', 'error');
        renderErrorState();
    } finally {
        setLoading(false);
    }
}

function setLoading(isLoading) {
    state.isLoading = isLoading;
    if (refreshBtn && refreshIcon) {
        if (isLoading) {
            refreshIcon.classList.add('spinner');
            refreshBtn.disabled = true;
        } else {
            refreshIcon.classList.remove('spinner');
            refreshBtn.disabled = false;
        }
    }
    
    if (isLoading && state.allUpdates.length === 0) {
        renderLoadingState();
    }
}

// Helper to parse feed items
function parseAllEntries(entries) {
    let list = [];
    entries.forEach(entry => {
        const updates = parseEntryContent(entry);
        list = list.concat(updates);
    });
    return list;
}

function parseEntryContent(entry) {
    const parser = new DOMParser();
    const doc = parser.parseFromString(entry.content, 'text/html');
    const nodes = Array.from(doc.body.childNodes);
    
    const updates = [];
    let currentUpdate = null;
    let index = 0;
    
    nodes.forEach(node => {
        // Ignore empty whitespace text nodes
        if (node.nodeType === Node.TEXT_NODE && !node.textContent.trim()) {
            return;
        }
        
        const isHeading = node.nodeType === Node.ELEMENT_NODE && /^H[1-6]$/i.test(node.tagName);
        
        if (isHeading) {
            if (currentUpdate) {
                updates.push(currentUpdate);
            }
            const type = node.textContent.trim();
            currentUpdate = {
                id: `${entry.id}-${index++}`,
                titleDate: entry.title,
                dateObj: new Date(entry.updated),
                link: entry.link,
                type: type,
                htmlContent: '',
                textContent: ''
            };
        } else {
            if (!currentUpdate) {
                // Default block if content begins without heading
                currentUpdate = {
                    id: `${entry.id}-${index++}`,
                    titleDate: entry.title,
                    dateObj: new Date(entry.updated),
                    link: entry.link,
                    type: 'General',
                    htmlContent: '',
                    textContent: ''
                };
            }
            
            if (node.nodeType === Node.ELEMENT_NODE) {
                currentUpdate.htmlContent += node.outerHTML;
                currentUpdate.textContent += node.textContent + ' ';
            } else if (node.nodeType === Node.TEXT_NODE) {
                currentUpdate.htmlContent += node.textContent;
                currentUpdate.textContent += node.textContent + ' ';
            }
        }
    });
    
    if (currentUpdate) {
        updates.push(currentUpdate);
    }
    
    // Cleanup spacing and trim contents
    updates.forEach(u => {
        u.textContent = u.textContent.replace(/\s+/g, ' ').trim();
    });
    
    return updates;
}

// -------------------------------------------------------------
// Filters & Search Logic
// -------------------------------------------------------------
function applyFilters() {
    const { search, categories, timeRange } = state.activeFilters;
    const now = new Date();
    
    state.filteredUpdates = state.allUpdates.filter(update => {
        // Search Filter
        const matchesSearch = !search || 
            update.textContent.toLowerCase().includes(search) || 
            update.type.toLowerCase().includes(search) || 
            update.titleDate.toLowerCase().includes(search);
            
        // Category Filter
        const matchesCategory = categories.size === 0 || categories.has(update.type);
        
        // Time Filter
        let matchesTime = true;
        if (timeRange !== 'all') {
            const diffTime = Math.abs(now - update.dateObj);
            const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
            
            if (timeRange === '7d' && diffDays > 7) matchesTime = false;
            else if (timeRange === '30d' && diffDays > 30) matchesTime = false;
            else if (timeRange === '90d' && diffDays > 90) matchesTime = false;
        }
        
        return matchesSearch && matchesCategory && matchesTime;
    });
    
    updateAnalytics();
    renderFeed();
    updateGlobalTweetButtonState();
}

function updateAnalytics() {
    // Count stats in parsed updates
    const total = state.allUpdates.length;
    const features = state.allUpdates.filter(u => u.type === 'Feature').length;
    const issues = state.allUpdates.filter(u => u.type === 'Issue').length;
    
    if (statTotal) statTotal.textContent = total;
    if (statFeatures) statFeatures.textContent = features;
    if (statIssues) statIssues.textContent = issues;
    
    // Dynamically update numbers on filter tags
    const counts = {
        Feature: 0,
        Issue: 0,
        Deprecation: 0,
        Announcement: 0,
        Change: 0,
        General: 0
    };
    
    state.allUpdates.forEach(u => {
        if (counts[u.type] !== undefined) {
            counts[u.type]++;
        } else {
            counts.General++;
        }
    });
    
    // Update badge numbers in Sidebar
    filterItems.forEach(item => {
        const cat = item.dataset.category;
        const countSpan = item.querySelector('.filter-count');
        if (countSpan && counts[cat] !== undefined) {
            countSpan.textContent = counts[cat];
        }
    });
}

// -------------------------------------------------------------
// Rendering Content
// -------------------------------------------------------------
function renderFeed() {
    if (!feedContent) return;
    feedContent.innerHTML = '';
    
    if (state.filteredUpdates.length === 0) {
        renderEmptyState();
        return;
    }
    
    // Group updates by Date Title
    const groups = {};
    state.filteredUpdates.forEach(update => {
        if (!groups[update.titleDate]) {
            groups[update.titleDate] = {
                title: update.titleDate,
                link: update.link,
                items: []
            };
        }
        groups[update.titleDate].items.push(update);
    });
    
    // Render group blocks
    Object.values(groups).forEach(group => {
        const block = document.createElement('div');
        block.className = 'day-block';
        
        block.innerHTML = `
            <div class="day-header">
                <div class="day-date">${group.title}</div>
                <a href="${group.link}" target="_blank" rel="noopener noreferrer" class="day-link">
                    Original Notes <i class="fa-solid fa-arrow-up-right-from-square"></i>
                </a>
            </div>
            <div class="updates-list"></div>
        `;
        
        const listContainer = block.querySelector('.updates-list');
        
        group.items.forEach(update => {
            const card = document.createElement('div');
            card.className = `update-card ${state.selectedIds.has(update.id) ? 'selected' : ''}`;
            card.dataset.id = update.id;
            card.dataset.category = update.type;
            
            // Map CSS badge classes based on categories
            let badgeClass = 'badge-general';
            if (update.type === 'Feature') badgeClass = 'badge-feature';
            else if (update.type === 'Issue') badgeClass = 'badge-issue';
            else if (update.type === 'Deprecation') badgeClass = 'badge-deprecation';
            else if (update.type === 'Announcement') badgeClass = 'badge-announcement';
            else if (update.type === 'Change') badgeClass = 'badge-general';
            
            card.innerHTML = `
                <div class="card-select-wrapper">
                    <div class="card-checkbox" onclick="toggleCardSelection('${update.id}', event)">
                        <i class="fa-solid fa-check"></i>
                    </div>
                </div>
                <div class="card-content-wrapper">
                    <div class="card-header">
                        <span class="category-badge ${badgeClass}">${update.type}</span>
                        <div class="card-actions">
                            <button class="icon-btn btn-share-tweet" title="Tweet this update" onclick="openComposerForSingle('${update.id}', event)">
                                <i class="fa-brands fa-x-twitter"></i>
                            </button>
                            <button class="icon-btn" title="Copy text" onclick="copyCardText('${update.id}', event)">
                                <i class="fa-regular fa-copy"></i>
                            </button>
                        </div>
                    </div>
                    <div class="card-body">
                        ${update.htmlContent}
                    </div>
                </div>
            `;
            
            // Allow clicking card itself to toggle select (excluding clicking links/buttons)
            card.addEventListener('click', (e) => {
                if (e.target.tagName !== 'A' && e.target.tagName !== 'BUTTON' && !e.target.closest('.card-actions') && !e.target.closest('a')) {
                    toggleCardSelection(update.id);
                }
            });
            
            listContainer.appendChild(card);
        });
        
        feedContent.appendChild(block);
    });
}

function renderLoadingState() {
    if (!feedContent) return;
    feedContent.innerHTML = `
        <div class="loading-state">
            <div class="state-icon-wrapper loading-icon">
                <i class="fa-solid fa-circle-notch spinner"></i>
            </div>
            <div class="state-title">Retrieving Release Notes</div>
            <div class="state-desc">Connecting to Google Cloud RSS feeds to fetch the latest updates for Google BigQuery...</div>
        </div>
    `;
}

function renderEmptyState() {
    if (!feedContent) return;
    feedContent.innerHTML = `
        <div class="empty-state">
            <div class="state-icon-wrapper">
                <i class="fa-solid fa-magnifying-glass"></i>
            </div>
            <div class="state-title">No Release Notes Found</div>
            <div class="state-desc">We couldn't find any release notes matching your search criteria or active filters. Try resetting filters.</div>
            <button class="btn btn-secondary" onclick="resetAllFilters()">Reset Filters</button>
        </div>
    `;
}

function renderErrorState() {
    if (!feedContent) return;
    feedContent.innerHTML = `
        <div class="empty-state">
            <div class="state-icon-wrapper" style="border-color: rgba(239,68,68,0.2); color: var(--color-deprecation)">
                <i class="fa-solid fa-triangle-exclamation"></i>
            </div>
            <div class="state-title">Failed to load feed</div>
            <div class="state-desc">An error occurred while trying to request the BigQuery release feed. This might be a temporary connection issue.</div>
            <button class="btn btn-primary" onclick="fetchReleases()">
                <i class="fa-solid fa-rotate"></i> Try Again
            </button>
        </div>
    `;
}

function resetAllFilters() {
    if (searchInput) searchInput.value = '';
    state.activeFilters.search = '';
    state.activeFilters.categories.clear();
    state.activeFilters.timeRange = 'all';
    
    filterItems.forEach(item => item.classList.remove('active'));
    timeBtns.forEach(btn => {
        btn.classList.remove('active');
        if (btn.dataset.time === 'all') btn.classList.add('active');
    });
    
    applyFilters();
}

// -------------------------------------------------------------
// Card Selection Handling
// -------------------------------------------------------------
function toggleCardSelection(id, event) {
    if (event) {
        event.stopPropagation();
    }
    
    const card = document.querySelector(`.update-card[data-id="${id}"]`);
    if (!card) return;
    
    if (state.selectedIds.has(id)) {
        state.selectedIds.delete(id);
        card.classList.remove('selected');
    } else {
        state.selectedIds.add(id);
        card.classList.add('selected');
    }
    
    updateGlobalTweetButtonState();
}

function updateGlobalTweetButtonState() {
    if (!tweetSelectedBtn) return;
    const selectedCount = state.selectedIds.size;
    
    if (selectedCount > 0) {
        tweetSelectedBtn.style.display = 'inline-flex';
        tweetSelectedBtn.innerHTML = `<i class="fa-brands fa-x-twitter"></i> Tweet Selected (${selectedCount})`;
    } else {
        tweetSelectedBtn.style.display = 'none';
    }
}

// -------------------------------------------------------------
// Tweet Generation Logic
// -------------------------------------------------------------
function openComposerForSingle(id, event) {
    if (event) event.stopPropagation();
    
    const update = state.allUpdates.find(u => u.id === id);
    if (!update) return;
    
    const draftText = generateDraftText([update]);
    openComposer(draftText);
}

function openComposerForSelected() {
    const selectedUpdates = state.allUpdates.filter(u => state.selectedIds.has(u.id));
    if (selectedUpdates.length === 0) return;
    
    const draftText = generateDraftText(selectedUpdates);
    openComposer(draftText);
}

function generateDraftText(updates) {
    if (updates.length === 1) {
        const u = updates[0];
        // Shorten content if too long
        let text = u.textContent;
        const limit = 150;
        if (text.length > limit) {
            text = text.substring(0, limit) + '...';
        }
        return `Google BigQuery Update (${u.titleDate}):\n\n📌 [${u.type}] ${text}\n\nRead details: ${u.link}`;
    } else {
        const date = updates[0].titleDate;
        let listStr = '';
        updates.forEach((u, i) => {
            let itemText = u.textContent;
            if (itemText.length > 50) itemText = itemText.substring(0, 47) + '...';
            listStr += `\n• [${u.type}] ${itemText}`;
        });
        
        const combinedText = `Google BigQuery Updates (${date}):\n${listStr}\n\nRead details: ${updates[0].link}`;
        return combinedText;
    }
}

function openComposer(text) {
    if (!modalOverlay || !composerTextarea) return;
    composerTextarea.value = text;
    modalOverlay.classList.add('active');
    updateCharCount();
}

function closeComposer() {
    if (!modalOverlay) return;
    modalOverlay.classList.remove('active');
}

function updateCharCount() {
    if (!composerTextarea || !charCountText || !progressCircle) return;
    
    const textLength = composerTextarea.value.length;
    const maxLength = 280;
    const remaining = maxLength - textLength;
    
    charCountText.textContent = remaining;
    
    // Update progress ring
    const percentage = Math.min(textLength / maxLength, 1);
    const offset = circleCircumference - (percentage * circleCircumference);
    progressCircle.style.strokeDashoffset = offset;
    
    // Style ring and text color according to length limits
    if (remaining <= 0) {
        progressCircle.classList.remove('warning');
        progressCircle.classList.add('danger');
        charCountText.classList.remove('warning');
        charCountText.classList.add('danger');
        sendTweetBtn.disabled = true;
    } else if (remaining <= 20) {
        progressCircle.classList.remove('danger');
        progressCircle.classList.add('warning');
        charCountText.classList.remove('danger');
        charCountText.classList.add('warning');
        sendTweetBtn.disabled = false;
    } else {
        progressCircle.classList.remove('danger', 'warning');
        charCountText.classList.remove('danger', 'warning');
        sendTweetBtn.disabled = false;
    }
}

function publishTweet() {
    if (!composerTextarea) return;
    const tweetText = composerTextarea.value;
    
    if (tweetText.length > 280) {
        showToast('Tweet is too long! Limit is 280 characters.', 'error');
        return;
    }
    
    const tweetUrl = `https://twitter.com/intent/tweet?text=${encodeURIComponent(tweetText)}`;
    window.open(tweetUrl, '_blank', 'noopener,noreferrer');
    closeComposer();
    showToast('Redirected to Twitter composer', 'success');
}

// -------------------------------------------------------------
// Copy utility and Toast Notifications
// -------------------------------------------------------------
async function copyCardText(id, event) {
    if (event) event.stopPropagation();
    
    const update = state.allUpdates.find(u => u.id === id);
    if (!update) return;
    
    const copyText = `BigQuery Update (${update.titleDate}) - [${update.type}]\n\n${update.textContent}\n\nDetails: ${update.link}`;
    
    try {
        await navigator.clipboard.writeText(copyText);
        showToast('Update text copied to clipboard!', 'success');
    } catch (err) {
        console.error('Failed to copy text: ', err);
        showToast('Failed to copy text', 'error');
    }
}

function showToast(message, type = 'success') {
    if (!toastContainer) return;
    
    const toast = document.createElement('div');
    toast.className = 'toast';
    
    let icon = 'fa-circle-check';
    let iconColor = 'var(--bq-teal)';
    if (type === 'error') {
        icon = 'fa-triangle-exclamation';
        iconColor = 'var(--google-red)';
        toast.style.borderLeftColor = 'var(--google-red)';
    } else if (type === 'info') {
        icon = 'fa-circle-info';
        iconColor = 'var(--google-blue)';
        toast.style.borderLeftColor = 'var(--google-blue)';
    }
    
    toast.innerHTML = `
        <i class="fa-solid ${icon} toast-icon" style="color: ${iconColor}"></i>
        <div class="toast-body">${message}</div>
    `;
    
    toastContainer.appendChild(toast);
    
    // Trigger animation frame
    setTimeout(() => {
        toast.classList.add('active');
    }, 10);
    
    // Remove after 4s
    setTimeout(() => {
        toast.classList.remove('active');
        setTimeout(() => {
            toast.remove();
        }, 300);
    }, 4000);
}

// -------------------------------------------------------------
// CSV Export Utility
// -------------------------------------------------------------
function exportToCSV() {
    if (state.filteredUpdates.length === 0) {
        showToast('No updates to export', 'error');
        return;
    }
    
    // Headers
    const headers = ['Date', 'Category', 'Link', 'Content'];
    
    // Rows
    const rows = state.filteredUpdates.map(u => {
        // Escape content quotes and remove newlines for clean CSV lines
        const sanitizedContent = u.textContent.replace(/"/g, '""').replace(/\r?\n|\r/g, ' ');
        return [
            u.titleDate,
            u.type,
            u.link,
            sanitizedContent
        ];
    });
    
    // Combine CSV lines
    const csvContent = [
        headers.join(','),
        ...rows.map(row => row.map(value => `"${value}"`).join(','))
    ].join('\n');
    
    // Create Blob and trigger file download
    try {
        const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.setAttribute('href', url);
        link.setAttribute('download', `bigquery_release_notes_${new Date().toISOString().slice(0,10)}.csv`);
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        
        showToast('CSV export successful!', 'success');
    } catch (error) {
        console.error('CSV Export Error: ', error);
        showToast('Failed to export CSV', 'error');
    }
}

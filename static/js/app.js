document.addEventListener('DOMContentLoaded', () => {
    // App State
    let releaseNotes = [];
    let selectedNoteId = null;
    let initialTweetText = '';
    
    // UI Elements
    const btnRefresh = document.getElementById('btn-refresh');
    const refreshIcon = btnRefresh.querySelector('.icon-refresh');
    const lastFetchedLabel = document.getElementById('last-fetched-label');
    const notesContainer = document.getElementById('notes-container');
    const searchInput = document.getElementById('search-input');
    const clearSearchBtn = document.getElementById('clear-search');
    const filterType = document.getElementById('filter-type');
    const sortOrder = document.getElementById('sort-order');
    const resultsCount = document.getElementById('results-count');
    const activeFilters = document.getElementById('active-filters');
    
    // Composer Elements
    const composerSidebar = document.getElementById('composer-sidebar');
    const composerEmpty = document.getElementById('composer-empty');
    const composerForm = document.getElementById('composer-form');
    const previewBadge = document.getElementById('preview-badge');
    const previewDate = document.getElementById('preview-date');
    const previewText = document.getElementById('preview-text');
    const tweetTextarea = document.getElementById('tweet-textarea');
    const charCountText = document.getElementById('char-count-text');
    const progressCircle = document.querySelector('.progress-ring__circle');
    const btnSubmitTweet = document.getElementById('btn-submit-tweet');
    const btnResetTweet = document.getElementById('btn-reset-tweet');
    const btnCloseComposer = document.getElementById('btn-close-composer');
    const composerStatusBadge = document.getElementById('composer-status-badge');
    const tagButtons = document.querySelectorAll('.btn-tag');

    // Initialize progress ring circumference
    const radius = 14;
    const circumference = 2 * Math.PI * radius;
    if (progressCircle) {
        progressCircle.style.strokeDasharray = `${circumference} ${circumference}`;
        progressCircle.style.strokeDashoffset = circumference;
    }

    // Initialize Lucide Icons
    lucide.createIcons();

    // Event Listeners
    btnRefresh.addEventListener('click', () => fetchNotes(true));
    searchInput.addEventListener('input', handleSearchInput);
    clearSearchBtn.addEventListener('click', clearSearch);
    filterType.addEventListener('change', renderNotes);
    sortOrder.addEventListener('change', renderNotes);
    tweetTextarea.addEventListener('input', updateCharCounter);
    btnResetTweet.addEventListener('click', resetTweetText);
    btnSubmitTweet.addEventListener('click', submitTweet);
    btnCloseComposer.addEventListener('click', closeComposerMobile);

    // Setup Hashtag clicks
    tagButtons.forEach(btn => {
        btn.addEventListener('click', () => {
            const tag = btn.getAttribute('data-tag');
            toggleHashtag(tag);
        });
    });

    // Handle responsive Close Composer button display
    function checkWidth() {
        if (window.innerWidth <= 1024) {
            btnCloseComposer.style.display = 'flex';
        } else {
            btnCloseComposer.style.display = 'none';
            composerSidebar.classList.remove('mobile-active');
        }
    }
    window.addEventListener('resize', checkWidth);
    checkWidth();

    // Load data on start
    fetchNotes(false);

    // 1. Fetch release notes from API
    async function fetchNotes(forceRefresh = false) {
        setLoadingState(true);
        try {
            const url = `/api/notes${forceRefresh ? '?refresh=true' : ''}`;
            const response = await fetch(url);
            const resData = await response.json();
            
            if (resData.success) {
                releaseNotes = resData.data.updates;
                lastFetchedLabel.textContent = `Last synced: ${resData.data.last_fetched}`;
                
                if (forceRefresh) {
                    showToast('Sync Successful', 'Successfully downloaded latest BigQuery release notes.', 'success');
                }
                
                renderNotes();
            } else {
                throw new Error(resData.error || 'Unknown error');
            }
        } catch (error) {
            console.error('Error fetching release notes:', error);
            showToast('Sync Failed', error.message || 'Could not connect to server.', 'error');
            
            // If empty, show failure message inside container
            if (releaseNotes.length === 0) {
                notesContainer.innerHTML = `
                    <div class="no-results-state">
                        <i data-lucide="alert-triangle" class="no-results-icon text-danger"></i>
                        <h3>Failed to Load Release Notes</h3>
                        <p>${error.message || 'Please check your connection and try again.'}</p>
                        <button class="btn btn-secondary mt-4" onclick="location.reload()">Retry</button>
                    </div>
                `;
                lucide.createIcons();
            }
        } finally {
            setLoadingState(false);
        }
    }

    function setLoadingState(isLoading) {
        if (isLoading) {
            btnRefresh.disabled = true;
            refreshIcon.classList.add('spinning');
            notesContainer.innerHTML = `
                <div class="loading-state">
                    <div class="shimmer-card"></div>
                    <div class="shimmer-card"></div>
                    <div class="shimmer-card"></div>
                </div>
            `;
        } else {
            btnRefresh.disabled = false;
            refreshIcon.classList.remove('spinning');
        }
    }

    // 2. Render release notes list
    function renderNotes() {
        const query = searchInput.value.toLowerCase().trim();
        const type = filterType.value;
        const sort = sortOrder.value;

        // Apply filters
        let filtered = releaseNotes.filter(note => {
            const matchesSearch = !query || 
                note.plain_text.toLowerCase().includes(query) ||
                note.type.toLowerCase().includes(query) ||
                note.date.toLowerCase().includes(query);
            
            const matchesType = type === 'all' || note.type.toLowerCase() === type.toLowerCase();
            
            return matchesSearch && matchesType;
        });

        // Apply sort
        filtered.sort((a, b) => {
            const dateA = new Date(a.iso_date);
            const dateB = new Date(b.iso_date);
            return sort === 'asc' ? dateA - dateB : dateB - dateA;
        });

        // Update statistics
        resultsCount.textContent = `Showing ${filtered.length} of ${releaseNotes.length} updates`;
        updateActiveFiltersBadge(type, query);

        // Display results
        if (filtered.length === 0) {
            notesContainer.innerHTML = `
                <div class="no-results-state">
                    <i data-lucide="search-x" class="no-results-icon"></i>
                    <h3>No release notes match your criteria</h3>
                    <p>Try clearing your search query or selecting "All Updates" to browse all entries.</p>
                </div>
            `;
            lucide.createIcons();
            return;
        }

        notesContainer.innerHTML = '';
        
        filtered.forEach(note => {
            const isSelected = note.id === selectedNoteId;
            const card = document.createElement('div');
            card.className = `note-card ${isSelected ? 'selected' : ''}`;
            card.setAttribute('data-id', note.id);
            
            // Format badge class
            const badgeClass = `badge-${note.type.toLowerCase()}`;
            
            card.innerHTML = `
                <div class="note-header">
                    <span class="badge ${badgeClass}">${note.type}</span>
                    <div class="note-date-container">
                        <i data-lucide="calendar" class="icon-calendar"></i>
                        <span>${note.date}</span>
                    </div>
                </div>
                <div class="note-body">
                    ${note.html_content}
                </div>
                <div class="note-footer">
                    <a href="${note.link}" target="_blank" class="btn-card-action doc-action" title="View official Google documentation">
                        <i data-lucide="external-link" style="width:14px; height:14px;"></i>
                        <span>Docs</span>
                    </a>
                    <button class="btn-card-action tweet-action" title="Compose a Tweet about this update">
                        <i data-lucide="twitter" style="width:14px; height:14px; color: var(--twitter);"></i>
                        <span>Tweet</span>
                    </button>
                </div>
            `;

            // Card click selects/highlights it
            card.addEventListener('click', (e) => {
                // If clicked an anchor tag, or document action button, do not select card
                if (e.target.closest('a') || e.target.closest('.doc-action')) {
                    return;
                }
                
                selectNote(note);
            });

            // Special click for the quick Tweet button
            const tweetBtn = card.querySelector('.tweet-action');
            tweetBtn.addEventListener('click', (e) => {
                e.stopPropagation(); // prevent card double clicks
                selectNote(note);
                // focus on the textarea after selection
                setTimeout(() => tweetTextarea.focus(), 100);
            });

            notesContainer.appendChild(card);
        });

        lucide.createIcons();
    }

    function updateActiveFiltersBadge(type, query) {
        activeFilters.innerHTML = '';
        if (type !== 'all') {
            const pill = document.createElement('span');
            pill.className = 'badge badge-update';
            pill.style.background = 'rgba(59, 130, 246, 0.1)';
            pill.style.borderColor = 'rgba(59, 130, 246, 0.3)';
            pill.style.color = 'var(--primary)';
            pill.textContent = `Type: ${type}`;
            activeFilters.appendChild(pill);
        }
        if (query) {
            const pill = document.createElement('span');
            pill.className = 'badge badge-update';
            pill.style.background = 'rgba(139, 92, 246, 0.1)';
            pill.style.borderColor = 'rgba(139, 92, 246, 0.3)';
            pill.style.color = 'var(--purple)';
            pill.textContent = `Search: "${query}"`;
            activeFilters.appendChild(pill);
        }
    }

    // 3. Selection handler
    function selectNote(note) {
        selectedNoteId = note.id;
        
        // Update styling of selected cards
        document.querySelectorAll('.note-card').forEach(card => {
            if (card.getAttribute('data-id') === note.id) {
                card.classList.add('selected');
            } else {
                card.classList.remove('selected');
            }
        });

        // Populate composer UI
        composerEmpty.style.display = 'none';
        composerForm.style.display = 'flex';
        
        // Update badge and date in composer
        previewBadge.className = `badge badge-${note.type.toLowerCase()}`;
        previewBadge.textContent = note.type;
        previewDate.textContent = note.date;
        previewText.textContent = note.plain_text;
        
        // Generate draft text
        generateDraftText(note);
        
        composerStatusBadge.textContent = 'Editing Draft';
        composerStatusBadge.className = 'composer-status active';

        // Check if on mobile layout and slide composer up
        if (window.innerWidth <= 1024) {
            composerSidebar.classList.add('mobile-active');
        }
    }

    function closeComposerMobile() {
        composerSidebar.classList.remove('mobile-active');
    }

    // 4. Generate Tweet Draft text
    function generateDraftText(note) {
        const prefix = `BigQuery ${note.type} [${note.date}]: `;
        const suffix = `\n\nDocs: ${note.link}\n#BigQuery #GoogleCloud`;
        
        // Target tweet length is 280, URL in tweet is counted as 23 chars.
        // Calculate remaining length for summary
        // 280 - (prefix length) - (suffix length with URL treated as 23)
        const dummyUrl = 'https://t.co/xxxxxxxxxx'; // 23 characters
        const suffixWithDummy = suffix.replace(note.link, dummyUrl);
        const fixedLength = prefix.length + suffixWithDummy.length;
        const availableTextSpace = 280 - fixedLength - 5; // offset buffer
        
        let textContent = note.plain_text;
        if (textContent.length > availableTextSpace) {
            textContent = textContent.substring(0, availableTextSpace - 3) + '...';
        }
        
        initialTweetText = `${prefix}${textContent}${suffix}`;
        tweetTextarea.value = initialTweetText;
        
        // Update hashtag active states based on default generation
        updateHashtagButtonStates();
        updateCharCounter();
    }

    function resetTweetText() {
        if (!selectedNoteId) return;
        tweetTextarea.value = initialTweetText;
        updateHashtagButtonStates();
        updateCharCounter();
        showToast('Draft Reset', 'Tweet has been restored to its original generated draft.', 'info');
    }

    // 5. Character counting with Twitter URL rules
    function calculateTweetLength(text) {
        // Twitter treats any HTTP/HTTPS URL as exactly 23 characters
        const urlRegex = /https?:\/\/[^\s]+/g;
        const textWithoutUrls = text.replace(urlRegex, '');
        const urls = text.match(urlRegex) || [];
        return textWithoutUrls.length + (urls.length * 23);
    }

    function updateCharCounter() {
        const text = tweetTextarea.value;
        const len = calculateTweetLength(text);
        const limit = 280;
        const remaining = limit - len;
        
        charCountText.textContent = remaining;

        // Circular progress calculations
        if (progressCircle) {
            const offset = circumference - (Math.min(len, limit) / limit) * circumference;
            progressCircle.style.strokeDashoffset = offset;
            
            // Color states
            if (remaining < 0) {
                progressCircle.style.stroke = 'var(--danger)';
                charCountText.style.color = 'var(--danger)';
                btnSubmitTweet.disabled = true;
            } else if (remaining <= 20) {
                progressCircle.style.stroke = 'var(--warning)';
                charCountText.style.color = 'var(--warning)';
                btnSubmitTweet.disabled = false;
            } else {
                progressCircle.style.stroke = 'var(--twitter)';
                charCountText.style.color = 'var(--text-secondary)';
                btnSubmitTweet.disabled = text.trim().length === 0;
            }
        }
        
        updateHashtagButtonStates();
    }

    // 6. Manage tags toggle
    function toggleHashtag(tag) {
        let text = tweetTextarea.value;
        const tagRegex = new RegExp(`\\s*${tag}\\b`, 'gi');
        
        if (tagRegex.test(text)) {
            // Remove hashtag
            text = text.replace(tagRegex, '');
        } else {
            // Append hashtag
            text = text.trim();
            text = text + (text.length > 0 ? ' ' : '') + tag;
        }
        
        tweetTextarea.value = text;
        updateCharCounter();
    }

    function updateHashtagButtonStates() {
        const text = tweetTextarea.value;
        tagButtons.forEach(btn => {
            const tag = btn.getAttribute('data-tag');
            const hasTag = new RegExp(`\\b${tag}\\b`, 'i').test(text);
            if (hasTag) {
                btn.classList.add('active');
            } else {
                btn.classList.remove('active');
            }
        });
    }

    // 7. Search Input Logic
    function handleSearchInput() {
        if (searchInput.value.length > 0) {
            clearSearchBtn.style.display = 'flex';
        } else {
            clearSearchBtn.style.display = 'none';
        }
        renderNotes();
    }

    function clearSearch() {
        searchInput.value = '';
        clearSearchBtn.style.display = 'none';
        renderNotes();
        searchInput.focus();
    }

    // 8. Submit Tweet via Web Intent
    function submitTweet() {
        const text = tweetTextarea.value;
        if (!text.trim() || calculateTweetLength(text) > 280) {
            return;
        }
        
        const twitterIntentUrl = `https://twitter.com/intent/tweet?text=${encodeURIComponent(text)}`;
        window.open(twitterIntentUrl, '_blank', 'noopener,noreferrer');
        
        showToast('Redirected to Twitter', 'A new tab has been opened to publish your Tweet.', 'success');
    }

    // 9. Toast Notification System
    function showToast(title, message, type = 'info') {
        const container = document.getElementById('toast-container');
        
        // Define icons based on type
        let iconName = 'info';
        if (type === 'success') iconName = 'check-circle';
        if (type === 'error') iconName = 'alert-octagon';
        
        const toast = document.createElement('div');
        toast.className = `toast toast-${type}`;
        
        toast.innerHTML = `
            <i data-lucide="${iconName}" class="toast-icon"></i>
            <div class="toast-content">
                <span class="toast-title">${title}</span>
                <span class="toast-message">${message}</span>
            </div>
        `;
        
        container.appendChild(toast);
        lucide.createIcons();
        
        // Slide out and remove toast
        setTimeout(() => {
            toast.classList.add('toast-fade-out');
            toast.addEventListener('animationend', () => {
                toast.remove();
            });
        }, 4000);

        // Allow clicking toast to dismiss early
        toast.addEventListener('click', () => {
            toast.classList.add('toast-fade-out');
            toast.addEventListener('animationend', () => {
                toast.remove();
            });
        });
    }
});

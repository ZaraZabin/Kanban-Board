/**
 * AeroFlow Kanban Board
 * Pure Vanilla ES6 JavaScript Core Application Logic
 */

// --- Constants & Global Variables ---
const LOCAL_STORAGE_KEY = 'aeroflow_kanban_state';

// State container
let boardState = {
    columns: []
};

// Application state caches
let activeSearchQuery = '';
let activePriorityFilter = 'all';
let activeTagFilter = 'all';

// Drag & Drop tracking variables
let draggedCardId = null;
let sourceColumnId = null;

// Modal edit buffer (temporary card clone)
let cardEditBuffer = null;
let currentEditingCardId = null;
let currentEditingColumnId = null;

// --- Helper Functions ---
function generateId() {
    return 'id-' + Math.random().toString(36).substr(2, 9);
}

function formatDate(date) {
    const d = new Date(date);
    let month = '' + (d.getMonth() + 1);
    let day = '' + d.getDate();
    const year = d.getFullYear();

    if (month.length < 2) month = '0' + month;
    if (day.length < 2) day = '0' + day;

    return [year, month, day].join('-');
}

// Generate relative date strings
function getRelativeDateString(daysOffset) {
    const date = new Date();
    date.setDate(date.getDate() + daysOffset);
    return formatDate(date);
}

// --- Default Seed Data ---
const defaultData = {
    columns: [
        {
            id: 'col-todo',
            title: 'To Do 🎯',
            cards: [
                {
                    id: 'card-1',
                    title: 'Refactor Theme Variables',
                    desc: 'Clean up index.css variables, consolidate dark themes, and configure responsive typography breakpoints.',
                    priority: 'high',
                    dueDate: getRelativeDateString(3),
                    tags: ['design', 'css'],
                    checklist: [
                        { id: 'sub-1-1', text: 'Consolidate color theme variables', completed: true },
                        { id: 'sub-1-2', text: 'Audit padding and margin classes', completed: false },
                        { id: 'sub-1-3', text: 'Verify typography sizes on mobile viewport', completed: false }
                    ]
                },
                {
                    id: 'card-2',
                    title: 'Auth Middleware Security Audit',
                    desc: 'Review JWT expiry timelines and check bcrypt salting parameters. Run dependency vulnerabilities scanner.',
                    priority: 'medium',
                    dueDate: getRelativeDateString(1),
                    tags: ['backend', 'security'],
                    checklist: [
                        { id: 'sub-2-1', text: 'Update dependencies to fix vulnerabilities', completed: false },
                        { id: 'sub-2-2', text: 'Shorten active token life parameters', completed: false }
                    ]
                }
            ]
        },
        {
            id: 'col-inprogress',
            title: 'In Progress ⚡',
            cards: [
                {
                    id: 'card-3',
                    title: 'HTML5 Drag & Drop Engine',
                    desc: 'Implement card ordering calculus using boundingClientRect offsets. Include animated dashed target placeholders.',
                    priority: 'high',
                    dueDate: getRelativeDateString(0), // Today
                    tags: ['frontend', 'js'],
                    checklist: [
                        { id: 'sub-3-1', text: 'Design skeleton hover placeholder CSS', completed: true },
                        { id: 'sub-3-2', text: 'Implement cursor tracking offset logic', completed: true },
                        { id: 'sub-3-3', text: 'Map DOM inserts back to State arrays', completed: false }
                    ]
                },
                {
                    id: 'card-4',
                    title: 'Copywriting for Landing Hero Section',
                    desc: 'A/B test different core taglines highlighting flow efficiency and the dark developer aesthetic.',
                    priority: 'low',
                    dueDate: getRelativeDateString(7),
                    tags: ['marketing'],
                    checklist: []
                }
            ]
        },
        {
            id: 'col-review',
            title: 'In Review 🧪',
            cards: [
                {
                    id: 'card-5',
                    title: 'Board Export/Import Sync',
                    desc: 'Test clipboard string serialization. Check edge cases for corrupted JSON uploads and alert user.',
                    priority: 'medium',
                    dueDate: getRelativeDateString(-2), // Overdue
                    tags: ['data', 'js'],
                    checklist: [
                        { id: 'sub-5-1', text: 'Build data transfer modal markup', completed: true },
                        { id: 'sub-5-2', text: 'Implement parser verify checks', completed: true },
                        { id: 'sub-5-3', text: 'Add reset board template recovery', completed: true }
                    ]
                }
            ]
        },
        {
            id: 'col-done',
            title: 'Done 🎉',
            cards: [
                {
                    id: 'card-6',
                    title: 'Project Initial Scaffolding',
                    desc: 'Create folder structures, connect index.html styles, and set up metadata configurations.',
                    priority: 'low',
                    dueDate: getRelativeDateString(-5),
                    tags: ['setup'],
                    checklist: [
                        { id: 'sub-6-1', text: 'Create workspace folders', completed: true },
                        { id: 'sub-6-2', text: 'Hook Google Fonts linkage', completed: true },
                        { id: 'sub-6-3', text: 'Seed initial project specifications', completed: true }
                    ]
                }
            ]
        }
    ]
};

// --- Storage Utilities ---
function loadBoardState() {
    try {
        const stored = localStorage.getItem(LOCAL_STORAGE_KEY);
        if (stored) {
            boardState = JSON.parse(stored);
        } else {
            boardState = JSON.parse(JSON.stringify(defaultData)); // Deep copy default
            saveBoardState();
        }
    } catch (e) {
        console.error('Failed to load board state from localStorage. Using defaults.', e);
        boardState = JSON.parse(JSON.stringify(defaultData));
    }
}

function saveBoardState() {
    try {
        localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(boardState));
    } catch (e) {
        console.error('Failed to save state to localStorage', e);
    }
}

// --- App Render Engine ---
function renderBoard() {
    const boardContainer = document.getElementById('board-columns');
    if (!boardContainer) return;

    // Clear board columns
    boardContainer.innerHTML = '';

    // Collect all tags for dynamic filter list population
    const allTags = new Set();

    boardState.columns.forEach((column) => {
        // Create Column DOM Element
        const columnEl = document.createElement('div');
        columnEl.className = 'kanban-column';
        columnEl.dataset.columnId = column.id;

        // Count visible cards
        const visibleCards = column.cards.filter(card => matchesFilters(card));

        // Column Header HTML
        const headerHTML = `
            <div class="column-header">
                <div class="column-header-title-container">
                    <input type="text" class="column-title-input" value="${escapeHTML(column.title)}" data-col-id="${column.id}">
                </div>
                <div class="column-header-actions">
                    <span class="column-task-count">${visibleCards.length}</span>
                    <button class="btn-icon-sm delete-column-btn" data-col-id="${column.id}" title="Delete Column">
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"></polyline><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path></svg>
                    </button>
                </div>
            </div>
        `;

        // Card List DOM Container
        const cardListContainer = document.createElement('div');
        cardListContainer.className = 'column-cards-wrapper';
        if (visibleCards.length === 0) {
            cardListContainer.classList.add('empty-column');
        }

        // Render individual card elements
        visibleCards.forEach((card) => {
            // Collect tags
            card.tags.forEach(t => allTags.add(t));

            const cardEl = document.createElement('div');
            cardEl.className = `card priority-${card.priority}`;
            cardEl.draggable = true;
            cardEl.dataset.cardId = card.id;
            cardEl.dataset.columnId = column.id;

            // Prepare Checklist Summary
            const checklistCount = card.checklist.length;
            const completedCount = card.checklist.filter(item => item.completed).length;
            const checklistProgress = checklistCount > 0 ? Math.round((completedCount / checklistCount) * 100) : 0;
            
            const checklistHTML = checklistCount > 0 ? `
                <div class="card-checklist-summary">
                    <div class="checklist-info-row">
                        <span>
                            <svg style="display:inline; vertical-align:middle" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="9 11 12 14 22 4"></polyline><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"></path></svg>
                            ${completedCount}/${checklistCount} checklist
                        </span>
                        <span>${checklistProgress}%</span>
                    </div>
                    <div class="checklist-progress-bar-container">
                        <div class="checklist-progress-bar" style="width: ${checklistProgress}%"></div>
                    </div>
                </div>
            ` : '';

            // Tag badges HTML
            const tagsHTML = card.tags.length > 0 ? `
                <div class="card-header-tags">
                    ${card.tags.map(tag => `<span class="tag-badge tag-${escapeHTML(tag.toLowerCase())}">${escapeHTML(tag)}</span>`).join('')}
                </div>
            ` : '';

            // Due Date details
            let dateHTML = '';
            if (card.dueDate) {
                const isOverdue = checkIsOverdue(card.dueDate) && column.id !== 'col-done' && !column.title.toLowerCase().includes('done');
                const formatted = getFormattedDateLabel(card.dueDate);
                
                dateHTML = `
                    <div class="card-footer-item ${isOverdue ? 'overdue' : ''}">
                        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"></circle><polyline points="12 6 12 12 16 14"></polyline></svg>
                        <span>${formatted}</span>
                    </div>
                `;
            }

            cardEl.innerHTML = `
                ${tagsHTML}
                <div class="card-title">${escapeHTML(card.title)}</div>
                <div class="card-desc">${escapeHTML(card.desc)}</div>
                ${checklistHTML}
                <div class="card-footer">
                    ${dateHTML}
                    <div class="card-footer-item">
                        <span class="tag-badge" style="background:transparent; border:none; padding:0; color:var(--text-muted)">#${card.id.split('-')[1] || card.id}</span>
                    </div>
                </div>
            `;

            // Card Event listeners for click/modal
            cardEl.addEventListener('click', (e) => {
                if (e.target.closest('.tag-badge')) return; // ignore clicks on badges
                openCardDetailsModal(card.id, column.id);
            });

            // Card Drag events
            cardEl.addEventListener('dragstart', handleDragStart);
            cardEl.addEventListener('dragend', handleDragEnd);

            cardListContainer.appendChild(cardEl);
        });

        // Add Card footer button HTML
        const addCardBtnHTML = `
            <button class="column-add-card-btn" data-col-id="${column.id}">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><line x1="12" y1="5" x2="12" y2="19"></line><line x1="5" y1="12" x2="19" y2="12"></line></svg>
                <span>Add Task</span>
            </button>
        `;

        // Assemble column elements
        columnEl.innerHTML = headerHTML;
        columnEl.appendChild(cardListContainer);
        columnEl.insertAdjacentHTML('beforeend', addCardBtnHTML);

        // Column drag-over events
        cardListContainer.addEventListener('dragover', handleDragOver);
        cardListContainer.addEventListener('dragenter', handleDragEnter);
        cardListContainer.addEventListener('dragleave', handleDragLeave);
        cardListContainer.addEventListener('drop', handleDrop);

        boardContainer.appendChild(columnEl);
    });

    // Populate dynamic columns input events (double click, focus out renames)
    setupColumnRenameEvents();
    
    // Bind column footer add card buttons
    document.querySelectorAll('.column-add-card-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            const colId = btn.dataset.colId;
            openNewCardDialog(colId);
        });
    });

    // Dynamic tags filter populator
    updateTagFilterSelector(allTags);
}

// Check if a date string is before today
function checkIsOverdue(dateString) {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const checkDate = new Date(dateString);
    return checkDate < today;
}

// Convert ISO date strings to cleaner UI labels
function getFormattedDateLabel(dateString) {
    const parts = dateString.split('-');
    if (parts.length !== 3) return dateString;
    
    const year = parts[0];
    const month = parseInt(parts[1], 10);
    const day = parseInt(parts[2], 10);
    
    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    return `${months[month - 1]} ${day}`;
}

// Setup double click title rename events
function setupColumnRenameEvents() {
    document.querySelectorAll('.column-title-input').forEach(input => {
        // Blur event saves title
        input.addEventListener('blur', (e) => {
            const newTitle = e.target.value.trim();
            const colId = e.target.dataset.colId;
            if (newTitle) {
                const column = boardState.columns.find(c => c.id === colId);
                if (column && column.title !== newTitle) {
                    column.title = newTitle;
                    saveBoardState();
                }
            } else {
                // Restore if left empty
                const column = boardState.columns.find(c => c.id === colId);
                if (column) e.target.value = column.title;
            }
        });

        // Enter key fires blur
        input.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') {
                e.target.blur();
            }
        });
    });

    // Bind Column delete buttons
    document.querySelectorAll('.delete-column-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            const colId = btn.dataset.colId;
            const column = boardState.columns.find(c => c.id === colId);
            if (!column) return;

            if (column.cards.length > 0) {
                showConfirmModal(
                    'Delete Populated Column?',
                    `Deleting column "${column.title}" will also permanently erase all of its ${column.cards.length} task(s). Are you sure?`,
                    () => deleteColumn(colId)
                );
            } else {
                deleteColumn(colId);
            }
        });
    });
}

// Add column function
function addColumn(title) {
    const id = 'col-' + generateId();
    boardState.columns.push({
        id: id,
        title: title,
        cards: []
    });
    saveBoardState();
    renderBoard();
}

function deleteColumn(colId) {
    boardState.columns = boardState.columns.filter(c => c.id !== colId);
    saveBoardState();
    renderBoard();
}

// HTML Escaping to prevent injection
function escapeHTML(str) {
    if (!str) return '';
    return str.replace(/[&<>'"]/g, 
        tag => ({
            '&': '&amp;',
            '<': '&lt;',
            '>': '&gt;',
            "'": '&#39;',
            '"': '&quot;'
        }[tag] || tag)
    );
}

// --- Dynamic Filter Updater ---
function updateTagFilterSelector(tagSet) {
    const select = document.getElementById('filter-tag');
    if (!select) return;

    // Cache current value
    const curValue = select.value;

    select.innerHTML = '<option value="all">All Tags</option>';
    
    // Sort tags alphabetically
    const sorted = Array.from(tagSet).sort((a, b) => a.localeCompare(b));
    sorted.forEach(tag => {
        const option = document.createElement('option');
        option.value = tag;
        option.textContent = tag;
        select.appendChild(option);
    });

    // Recover selection if it exists in new set
    if (tagSet.has(curValue)) {
        select.value = curValue;
    } else {
        activeTagFilter = 'all';
        select.value = 'all';
    }
}

// --- Filter Evaluator ---
function matchesFilters(card) {
    // 1. Search Query
    if (activeSearchQuery) {
        const q = activeSearchQuery.toLowerCase();
        const tMatch = card.title.toLowerCase().includes(q);
        const dMatch = card.desc.toLowerCase().includes(q);
        const idMatch = card.id.toLowerCase().includes(q);
        if (!tMatch && !dMatch && !idMatch) return false;
    }

    // 2. Priority Filter
    if (activePriorityFilter !== 'all') {
        if (card.priority !== activePriorityFilter) return false;
    }

    // 3. Tag Filter
    if (activeTagFilter !== 'all') {
        if (!card.tags.includes(activeTagFilter)) return false;
    }

    return true;
}

// --- HTML5 Drag & Drop Controller ---

function handleDragStart(e) {
    draggedCardId = e.currentTarget.dataset.cardId;
    sourceColumnId = e.currentTarget.dataset.columnId;
    
    e.currentTarget.classList.add('dragging');
    
    // Configure Drag Ghost effect properties
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', draggedCardId);
}

function handleDragEnd(e) {
    e.currentTarget.classList.remove('dragging');
    
    // Remove all drop placeholders
    document.querySelectorAll('.drop-placeholder').forEach(p => p.remove());
    document.querySelectorAll('.column-cards-wrapper').forEach(w => w.classList.remove('drag-over'));
    
    draggedCardId = null;
    sourceColumnId = null;
}

function handleDragEnter(e) {
    e.preventDefault();
    const wrapper = e.currentTarget.closest('.column-cards-wrapper');
    if (wrapper) wrapper.classList.add('drag-over');
}

function handleDragLeave(e) {
    const wrapper = e.currentTarget.closest('.column-cards-wrapper');
    // Ensure we are leaving the actual drop container, not just passing over children
    if (wrapper && !wrapper.contains(e.relatedTarget)) {
        wrapper.classList.remove('drag-over');
    }
}

function handleDragOver(e) {
    e.preventDefault();
    const wrapper = e.currentTarget.closest('.column-cards-wrapper');
    if (!wrapper) return;

    // Check if placeholder already exists in this wrapper
    let placeholder = wrapper.querySelector('.drop-placeholder');
    if (!placeholder) {
        placeholder = document.createElement('div');
        placeholder.className = 'drop-placeholder';
    }

    // Find the closest draggable card elements in this container
    const afterElement = getDragAfterElement(wrapper, e.clientY);
    
    if (afterElement == null) {
        wrapper.appendChild(placeholder);
    } else {
        wrapper.insertBefore(placeholder, afterElement);
    }
}

function handleDrop(e) {
    e.preventDefault();
    const wrapper = e.currentTarget.closest('.column-cards-wrapper');
    const targetColId = wrapper.closest('.kanban-column').dataset.columnId;
    
    if (!draggedCardId || !targetColId) return;

    // Find active placeholder insertion point
    const placeholder = wrapper.querySelector('.drop-placeholder');
    if (!placeholder) return;

    // Determine target index based on the element immediately after placeholder
    const cardElements = Array.from(wrapper.querySelectorAll('.card:not(.dragging)'));
    const placeholderIndex = Array.from(wrapper.children).indexOf(placeholder);
    
    // Find the next card DOM element after the placeholder
    let afterCardId = null;
    let nextEl = placeholder.nextElementSibling;
    while (nextEl) {
        if (nextEl.classList.contains('card') && !nextEl.classList.contains('dragging')) {
            afterCardId = nextEl.dataset.cardId;
            break;
        }
        nextEl = nextEl.nextElementSibling;
    }

    // Move Card in State model
    moveCardInState(draggedCardId, sourceColumnId, targetColId, afterCardId);
}

// Bounding box calculus to position drop placeholder
function getDragAfterElement(container, y) {
    const draggableElements = [...container.querySelectorAll('.card:not(.dragging)')];
    
    return draggableElements.reduce((closest, child) => {
        const box = child.getBoundingClientRect();
        const offset = y - box.top - box.height / 2; // cursor vertical distance from center
        if (offset < 0 && offset > closest.offset) {
            return { offset: offset, element: child };
        } else {
            return closest;
        }
    }, { offset: Number.NEGATIVE_INFINITY }).element;
}

// State transformation controller
function moveCardInState(cardId, fromColId, toColId, afterCardId) {
    // 1. Locate and retrieve card object
    const fromCol = boardState.columns.find(c => c.id === fromColId);
    if (!fromCol) return;
    
    const cardIndex = fromCol.cards.findIndex(c => c.id === cardId);
    if (cardIndex === -1) return;
    
    const cardObj = fromCol.cards[cardIndex];

    // 2. Remove card from original column
    fromCol.cards.splice(cardIndex, 1);

    // 3. Locate destination column
    const toCol = boardState.columns.find(c => c.id === toColId);
    if (!toCol) return;

    // 4. Calculate insertion index
    let insertIndex = toCol.cards.length; // Default to end
    if (afterCardId) {
        const targetIdx = toCol.cards.findIndex(c => c.id === afterCardId);
        if (targetIdx !== -1) {
            insertIndex = targetIdx;
        }
    }

    // 5. Insert card at target index
    toCol.cards.splice(insertIndex, 0, cardObj);

    // 6. Save and re-render
    saveBoardState();
    renderBoard();
}

// --- CARD EDITOR MODAL HOOKS ---

function openCardDetailsModal(cardId, columnId) {
    currentEditingCardId = cardId;
    currentEditingColumnId = columnId;

    const column = boardState.columns.find(c => c.id === columnId);
    if (!column) return;
    
    const card = column.cards.find(c => c.id === cardId);
    if (!card) return;

    // Deep clone the card state into a temporary edit buffer
    cardEditBuffer = JSON.parse(JSON.stringify(card));

    // Populate form fields
    document.getElementById('modal-card-title').value = cardEditBuffer.title;
    document.getElementById('modal-card-desc').value = cardEditBuffer.desc || '';
    document.getElementById('modal-card-due').value = cardEditBuffer.dueDate || '';

    // Set Priority Radios
    const radio = document.querySelector(`input[name="priority"][value="${cardEditBuffer.priority}"]`);
    if (radio) radio.checked = true;

    // Populate status column dropdown
    const colSelect = document.getElementById('modal-card-column');
    colSelect.innerHTML = '';
    boardState.columns.forEach(col => {
        const opt = document.createElement('option');
        opt.value = col.id;
        opt.textContent = col.title;
        if (col.id === columnId) opt.selected = true;
        colSelect.appendChild(opt);
    });

    // Populate Checklist Items
    renderModalChecklist();

    // Populate Tags
    renderModalTags();

    // Clear input fields
    document.getElementById('input-new-checklist').value = '';
    document.getElementById('input-new-tag').value = '';

    // Open Modal
    document.getElementById('modal-card-details').classList.add('active');
}

function openNewCardDialog(columnId) {
    // Generate empty dummy card buffer
    cardEditBuffer = {
        id: 'card-' + generateId(),
        title: 'New Task Title',
        desc: '',
        priority: 'low',
        dueDate: formatDate(new Date()),
        tags: [],
        checklist: []
    };
    currentEditingCardId = cardEditBuffer.id;
    currentEditingColumnId = columnId;

    // Set title and details
    document.getElementById('modal-card-title').value = cardEditBuffer.title;
    document.getElementById('modal-card-desc').value = '';
    document.getElementById('modal-card-due').value = cardEditBuffer.dueDate;

    // Low priority checked by default
    const radioLow = document.querySelector('input[name="priority"][value="low"]');
    if (radioLow) radioLow.checked = true;

    // Populate status column dropdown
    const colSelect = document.getElementById('modal-card-column');
    colSelect.innerHTML = '';
    boardState.columns.forEach(col => {
        const opt = document.createElement('option');
        opt.value = col.id;
        opt.textContent = col.title;
        if (col.id === columnId) opt.selected = true;
        colSelect.appendChild(opt);
    });

    // Clear checklist and tags views
    renderModalChecklist();
    renderModalTags();

    document.getElementById('input-new-checklist').value = '';
    document.getElementById('input-new-tag').value = '';

    // Show modal
    document.getElementById('modal-card-details').classList.add('active');
}

function saveCardDetails() {
    if (!cardEditBuffer) return;

    // Gather text elements from edit forms
    cardEditBuffer.title = document.getElementById('modal-card-title').value.trim() || 'Untitled Task';
    cardEditBuffer.desc = document.getElementById('modal-card-desc').value.trim();
    cardEditBuffer.dueDate = document.getElementById('modal-card-due').value;
    
    // Priority
    const priorityChecked = document.querySelector('input[name="priority"]:checked');
    if (priorityChecked) {
        cardEditBuffer.priority = priorityChecked.value;
    }

    const selectedColumnId = document.getElementById('modal-card-column').value;

    // Locate target card in main state to replace or append
    let sourceCol = boardState.columns.find(c => c.id === currentEditingColumnId);
    let cardIndex = -1;
    if (sourceCol) {
        cardIndex = sourceCol.cards.findIndex(c => c.id === currentEditingCardId);
    }

    if (cardIndex !== -1) {
        // Editing existing card
        if (currentEditingColumnId === selectedColumnId) {
            // No column change: just replace properties in place
            sourceCol.cards[cardIndex] = cardEditBuffer;
        } else {
            // Column changed: remove from source, push to destination column
            sourceCol.cards.splice(cardIndex, 1);
            const targetCol = boardState.columns.find(c => c.id === selectedColumnId);
            if (targetCol) {
                targetCol.cards.push(cardEditBuffer);
            }
        }
    } else {
        // Appending brand new card
        const targetCol = boardState.columns.find(c => c.id === selectedColumnId);
        if (targetCol) {
            targetCol.cards.push(cardEditBuffer);
        }
    }

    saveBoardState();
    closeAllModals();
    renderBoard();
}

function deleteCurrentCard() {
    if (!currentEditingCardId || !currentEditingColumnId) return;

    const col = boardState.columns.find(c => c.id === currentEditingColumnId);
    if (!col) return;

    col.cards = col.cards.filter(c => c.id !== currentEditingCardId);
    
    saveBoardState();
    closeAllModals();
    renderBoard();
}

// --- Modal Subtask/Checklist Manager ---
function renderModalChecklist() {
    const listEl = document.getElementById('modal-checklist-items');
    const progressText = document.getElementById('checklist-progress-text');
    const progressBar = document.getElementById('checklist-progress-bar');
    
    if (!listEl || !cardEditBuffer) return;

    listEl.innerHTML = '';
    const total = cardEditBuffer.checklist.length;
    const completed = cardEditBuffer.checklist.filter(i => i.completed).length;
    const percent = total > 0 ? Math.round((completed / total) * 100) : 0;

    progressText.textContent = `${percent}% completed`;
    progressBar.style.width = `${percent}%`;

    cardEditBuffer.checklist.forEach((item, index) => {
        const itemRow = document.createElement('div');
        itemRow.className = `checklist-item-row ${item.completed ? 'completed' : ''}`;
        
        itemRow.innerHTML = `
            <div class="checklist-item-left">
                <div style="position:relative; width:16px; height:16px;">
                    <input type="checkbox" class="checkbox-custom" data-idx="${index}" ${item.completed ? 'checked' : ''}>
                    <div class="checkbox-visual"></div>
                </div>
                <span class="checklist-item-text" contenteditable="true" data-idx="${index}">${escapeHTML(item.text)}</span>
            </div>
            <button class="btn-icon-sm delete-checklist-item" data-idx="${index}" title="Remove subtask">
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>
            </button>
        `;

        // Checkbox toggle changes checklist status
        itemRow.querySelector('.checkbox-custom').addEventListener('change', (e) => {
            const idx = parseInt(e.target.dataset.idx, 10);
            cardEditBuffer.checklist[idx].completed = e.target.checked;
            renderModalChecklist();
        });

        // Contenteditable blur updates checklist title text
        const textSpan = itemRow.querySelector('.checklist-item-text');
        textSpan.addEventListener('blur', (e) => {
            const idx = parseInt(e.target.dataset.idx, 10);
            const val = e.target.textContent.trim();
            if (val) {
                cardEditBuffer.checklist[idx].text = val;
            } else {
                // If left empty, delete it
                cardEditBuffer.checklist.splice(idx, 1);
                renderModalChecklist();
            }
        });

        textSpan.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') {
                e.preventDefault();
                e.target.blur();
            }
        });

        // Delete subtask button
        itemRow.querySelector('.delete-checklist-item').addEventListener('click', (e) => {
            const idx = parseInt(e.currentTarget.dataset.idx, 10);
            cardEditBuffer.checklist.splice(idx, 1);
            renderModalChecklist();
        });

        listEl.appendChild(itemRow);
    });
}

function addChecklistItem() {
    const input = document.getElementById('input-new-checklist');
    if (!input || !cardEditBuffer) return;

    const val = input.value.trim();
    if (val) {
        cardEditBuffer.checklist.push({
            id: 'sub-' + generateId(),
            text: val,
            completed: false
        });
        input.value = '';
        renderModalChecklist();
    }
}

// --- Modal Tags Manager ---
function renderModalTags() {
    const tagsWrapper = document.getElementById('modal-tags-container');
    if (!tagsWrapper || !cardEditBuffer) return;

    tagsWrapper.innerHTML = '';

    cardEditBuffer.tags.forEach((tag, idx) => {
        const chip = document.createElement('div');
        chip.className = `modal-tag-chip tag-${escapeHTML(tag.toLowerCase())}`;
        chip.innerHTML = `
            <span>${escapeHTML(tag)}</span>
            <button class="modal-tag-delete" data-idx="${idx}">&times;</button>
        `;

        chip.querySelector('.modal-tag-delete').addEventListener('click', (e) => {
            const index = parseInt(e.target.dataset.idx, 10);
            cardEditBuffer.tags.splice(index, 1);
            renderModalTags();
        });

        tagsWrapper.appendChild(chip);
    });
}

function addCardTag() {
    const input = document.getElementById('input-new-tag');
    if (!input || !cardEditBuffer) return;

    const tag = input.value.trim().toLowerCase();
    // Validate tag text to be alphanumeric and avoid duplicates
    if (tag && !cardEditBuffer.tags.includes(tag) && tag.length <= 15) {
        cardEditBuffer.tags.push(tag);
        input.value = '';
        renderModalTags();
    }
}

// --- Close Modals Helpers ---
function closeAllModals() {
    document.querySelectorAll('.modal-overlay').forEach(overlay => {
        overlay.classList.remove('active');
    });
    // Wipe buffer states
    cardEditBuffer = null;
    currentEditingCardId = null;
    currentEditingColumnId = null;
}

// --- CONFIRMATION DIALOG MODAL CONTROLS ---
let confirmCallback = null;

function showConfirmModal(title, message, onConfirm) {
    document.getElementById('confirm-title').textContent = title;
    document.getElementById('confirm-message').textContent = message;
    confirmCallback = onConfirm;
    document.getElementById('modal-confirm').classList.add('active');
}

function handleConfirmAction() {
    if (confirmCallback) {
        confirmCallback();
    }
    closeConfirmModal();
}

function closeConfirmModal() {
    document.getElementById('modal-confirm').classList.remove('active');
    confirmCallback = null;
}

// --- DATA TRANSFER EXPORT/IMPORT MODALS ---

function openDataTransferModal() {
    const textarea = document.getElementById('data-transfer-textarea');
    if (!textarea) return;

    // Serialize current boardState to text
    textarea.value = JSON.stringify(boardState, null, 4);

    document.getElementById('modal-data-transfer').classList.add('active');
}

function copyBoardConfigToClipboard() {
    const textarea = document.getElementById('data-transfer-textarea');
    if (!textarea) return;

    textarea.select();
    try {
        navigator.clipboard.writeText(textarea.value);
        
        // Temporarily change button text for visual confirmation
        const btn = document.getElementById('btn-copy-config');
        const origHTML = btn.innerHTML;
        btn.innerHTML = `
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="var(--accent-success)" stroke-width="2"><polyline points="20 6 9 17 4 12"></polyline></svg>
            <span style="color:var(--accent-success)">Copied!</span>
        `;
        setTimeout(() => {
            btn.innerHTML = origHTML;
        }, 2000);
    } catch (err) {
        console.error('Failed to copy configuration to clipboard', err);
    }
}

function importBoardConfig() {
    const textarea = document.getElementById('data-transfer-textarea');
    if (!textarea) return;

    try {
        const parsed = JSON.parse(textarea.value);
        
        // Basic schema verification checks
        if (parsed && Array.isArray(parsed.columns)) {
            let isValidSchema = true;
            
            // Validate columns array elements structure
            parsed.columns.forEach(col => {
                if (!col.id || !col.title || !Array.isArray(col.cards)) {
                    isValidSchema = false;
                } else {
                    col.cards.forEach(card => {
                        if (!card.id || !card.title || !Array.isArray(card.tags) || !Array.isArray(card.checklist)) {
                            isValidSchema = false;
                        }
                    });
                }
            });

            if (isValidSchema) {
                boardState = parsed;
                saveBoardState();
                closeAllModals();
                renderBoard();
            } else {
                alert('Invalid JSON Schema: Config lacks required properties (id, title, cards list, tags, or checklists).');
            }
        } else {
            alert('Invalid Format: Config root must be an object containing a "columns" list.');
        }
    } catch (e) {
        alert('Invalid JSON String: Failed to parse board configuration. Please verify spelling.');
        console.error(e);
    }
}

// --- STATS / ANALYTICS MODAL CONTROLS ---

function openAnalyticsModal() {
    // 1. Calculate General Metrics
    let totalTasksCount = 0;
    let completedTasksCount = 0;
    let overdueTasksCount = 0;
    
    const prioritiesCount = { high: 0, medium: 0, low: 0 };
    const columnDistribution = [];

    const todayDate = formatDate(new Date());

    boardState.columns.forEach((col, colIdx) => {
        const isDoneColumn = col.id === 'col-done' || col.title.toLowerCase().includes('done') || colIdx === boardState.columns.length - 1;
        const colCardCount = col.cards.length;

        columnDistribution.push({
            title: col.title,
            count: colCardCount
        });

        col.cards.forEach(card => {
            totalTasksCount++;

            // Count completed cards (Done column status)
            if (isDoneColumn) {
                completedTasksCount++;
            } else {
                // If not in Done, test if it is overdue
                if (card.dueDate && checkIsOverdue(card.dueDate)) {
                    overdueTasksCount++;
                }
            }

            // Count priorities breakdown
            if (prioritiesCount.hasOwnProperty(card.priority)) {
                prioritiesCount[card.priority]++;
            }
        });
    });

    // 2. Populate Metrics Summary Cards
    document.getElementById('stat-total-tasks').textContent = totalTasksCount;
    
    const rate = totalTasksCount > 0 ? Math.round((completedTasksCount / totalTasksCount) * 100) : 0;
    document.getElementById('stat-completion-rate').textContent = `${rate}%`;
    document.getElementById('stat-overdue-tasks').textContent = overdueTasksCount;

    // 3. Render Custom CSS Columns Bars Chart
    const barsContainer = document.getElementById('chart-columns-bars');
    barsContainer.innerHTML = '';
    
    // Find highest count to scale progress percentage relative to max
    const maxVal = Math.max(...columnDistribution.map(c => c.count), 1);

    columnDistribution.forEach(col => {
        const fillPercent = Math.round((col.count / maxVal) * 100);
        const rowHTML = `
            <div class="bar-chart-row">
                <div class="bar-chart-label" title="${escapeHTML(col.title)}">${escapeHTML(col.title)}</div>
                <div class="bar-chart-track">
                    <div class="bar-chart-filler" style="width: 0%" data-width="${fillPercent}%"></div>
                </div>
                <div class="bar-chart-value">${col.count}</div>
            </div>
        `;
        barsContainer.insertAdjacentHTML('beforeend', rowHTML);
    });

    // 4. Render Priorities breakdown list
    const priorityList = document.getElementById('priority-breakdown-list');
    priorityList.innerHTML = '';

    const priorityLevels = [
        { key: 'high', label: 'High', color: 'high', bullet: 'bullet-high', fillClass: 'fill-high' },
        { key: 'medium', label: 'Medium', color: 'medium', bullet: 'bullet-medium', fillClass: 'fill-medium' },
        { key: 'low', label: 'Low', color: 'low', bullet: 'bullet-low', fillClass: 'fill-low' }
    ];

    priorityLevels.forEach(level => {
        const count = prioritiesCount[level.key];
        const percent = totalTasksCount > 0 ? Math.round((count / totalTasksCount) * 100) : 0;
        
        const priorityRowHTML = `
            <div class="priority-row-stat">
                <div class="priority-row-header">
                    <span>
                        <span class="priority-bullet ${level.bullet}"></span>
                        ${level.label}
                    </span>
                    <span>${count} (${percent}%)</span>
                </div>
                <div class="priority-mini-bar">
                    <div class="priority-mini-fill ${level.fillClass}" style="width: 0%" data-width="${percent}%"></div>
                </div>
            </div>
        `;
        priorityList.insertAdjacentHTML('beforeend', priorityRowHTML);
    });

    // 5. Open Analytics Modal
    document.getElementById('modal-analytics').classList.add('active');

    // Trigger visual fillers width animations on next layout paint tick
    setTimeout(() => {
        document.querySelectorAll('.bar-chart-filler, .priority-mini-fill').forEach(fill => {
            fill.style.width = fill.dataset.width;
        });
    }, 50);
}

// --- App Event Listeners Setup ---
function setupEventListeners() {
    // 1. Core Header Controls
    const searchInput = document.getElementById('search-input');
    const clearSearchBtn = document.getElementById('clear-search');

    searchInput.addEventListener('input', (e) => {
        activeSearchQuery = e.target.value;
        if (activeSearchQuery) {
            clearSearchBtn.style.display = 'block';
        } else {
            clearSearchBtn.style.display = 'none';
        }
        renderBoard();
    });

    clearSearchBtn.addEventListener('click', () => {
        searchInput.value = '';
        activeSearchQuery = '';
        clearSearchBtn.style.display = 'none';
        renderBoard();
    });

    document.getElementById('filter-priority').addEventListener('change', (e) => {
        activePriorityFilter = e.target.value;
        renderBoard();
    });

    document.getElementById('filter-tag').addEventListener('change', (e) => {
        activeTagFilter = e.target.value;
        renderBoard();
    });

    document.getElementById('btn-add-column').addEventListener('click', () => {
        const val = prompt('Enter name of new column:');
        if (val && val.trim()) {
            addColumn(val.trim());
        }
    });

    document.getElementById('btn-stats').addEventListener('click', openAnalyticsModal);
    
    document.getElementById('btn-export-import').addEventListener('click', openDataTransferModal);

    document.getElementById('btn-reset-board').addEventListener('click', () => {
        showConfirmModal(
            'Reset Board State?',
            'This action will permanently erase your local changes and reset the Kanban workspace back to default sample cards.',
            () => {
                boardState = JSON.parse(JSON.stringify(defaultData));
                saveBoardState();
                renderBoard();
            }
        );
    });

    // 2. Modal Overlay Close Events
    document.querySelectorAll('.modal-overlay').forEach(overlay => {
        overlay.addEventListener('click', (e) => {
            // Close if clicking directly on overlay wrapper, not the inner container
            if (e.target === overlay) {
                closeAllModals();
            }
        });

        const closeBtn = overlay.querySelector('.modal-close-btn');
        if (closeBtn) {
            closeBtn.addEventListener('click', closeAllModals);
        }
    });

    // Esc key closes modals
    window.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') {
            closeAllModals();
            closeConfirmModal();
        }
    });

    // 3. Card details modal events
    document.getElementById('btn-save-card').addEventListener('click', saveCardDetails);
    
    document.getElementById('btn-delete-card').addEventListener('click', () => {
        showConfirmModal(
            'Delete Task?',
            'This will permanently delete this task card. It cannot be recovered.',
            deleteCurrentCard
        );
    });

    // Checklist add item inputs
    document.getElementById('btn-add-checklist-item').addEventListener('click', addChecklistItem);
    document.getElementById('input-new-checklist').addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
            addChecklistItem();
        }
    });

    // Tags add item inputs
    document.getElementById('btn-add-tag').addEventListener('click', addCardTag);
    document.getElementById('input-new-tag').addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
            addCardTag();
        }
    });

    // 4. Confirmation overlay controls
    document.getElementById('btn-confirm-action').addEventListener('click', handleConfirmAction);
    document.getElementById('btn-confirm-cancel').addEventListener('click', closeConfirmModal);

    // 5. Export/import modal actions
    document.getElementById('btn-copy-config').addEventListener('click', copyBoardConfigToClipboard);
    document.getElementById('btn-import-config').addEventListener('click', importBoardConfig);
}

// --- App Entry Point ---
document.addEventListener('DOMContentLoaded', () => {
    loadBoardState();
    setupEventListeners();
    renderBoard();
});

/**
 * Local storage persistence and pure CRUD helpers for custom user kanji lists.
 * Zero dependencies — stores lists in localStorage under `zukanji_lists_v1`.
 */

const LISTS_STORAGE_KEY = 'zukanji_lists_v1';

function generateListId() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `list-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

function sanitizeChars(chars) {
  if (!Array.isArray(chars)) return [];
  const seen = new Set();
  const out = [];
  for (const ch of chars) {
    if (typeof ch !== 'string') continue;
    const trimmed = ch.trim();
    if (!trimmed || seen.has(trimmed)) continue;
    seen.add(trimmed);
    out.push(trimmed);
  }
  return out;
}

function sanitizeList(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const id = typeof raw.id === 'string' && raw.id.trim() ? raw.id.trim() : generateListId();
  const name = typeof raw.name === 'string' && raw.name.trim() ? raw.name.trim().slice(0, 60) : 'Untitled List';
  const createdAt = Number.isFinite(raw.createdAt) ? raw.createdAt : Date.now();
  const updatedAt = Number.isFinite(raw.updatedAt) ? raw.updatedAt : createdAt;
  return {
    id,
    name,
    chars: sanitizeChars(raw.chars),
    createdAt,
    updatedAt,
  };
}

export function loadKanjiLists() {
  try {
    const raw = localStorage.getItem(LISTS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const seenIds = new Set();
    const lists = [];
    for (const item of parsed) {
      const clean = sanitizeList(item);
      if (clean && !seenIds.has(clean.id)) {
        seenIds.add(clean.id);
        lists.push(clean);
      }
    }
    return lists;
  } catch {
    return [];
  }
}

export function saveKanjiLists(lists) {
  try {
    localStorage.setItem(LISTS_STORAGE_KEY, JSON.stringify(lists));
  } catch {
    // Ignore storage quota or private browsing errors
  }
}

export function createKanjiList(lists, name, initialChars = []) {
  const cleanName = String(name || '').trim().slice(0, 60);
  if (!cleanName) {
    throw new Error('Enter a name for your list.');
  }
  const now = Date.now();
  const list = {
    id: generateListId(),
    name: cleanName,
    chars: sanitizeChars(initialChars),
    createdAt: now,
    updatedAt: now,
  };
  return {
    list,
    lists: [list, ...lists],
  };
}

export function renameKanjiList(lists, listId, newName) {
  const cleanName = String(newName || '').trim().slice(0, 60);
  if (!cleanName) {
    throw new Error('List name cannot be empty.');
  }
  const now = Date.now();
  return lists.map((list) =>
    list.id === listId ? { ...list, name: cleanName, updatedAt: now } : list
  );
}

export function deleteKanjiList(lists, listId) {
  return lists.filter((list) => list.id !== listId);
}

export function addKanjiToList(lists, listId, charsToAdd) {
  const incoming = Array.isArray(charsToAdd) ? charsToAdd : [charsToAdd];
  const now = Date.now();
  let addedCount = 0;
  const next = lists.map((list) => {
    if (list.id !== listId) return list;
    const existing = new Set(list.chars);
    const additions = [];
    for (const ch of incoming) {
      if (typeof ch !== 'string') continue;
      const clean = ch.trim();
      if (!clean || existing.has(clean)) continue;
      existing.add(clean);
      additions.push(clean);
    }
    if (additions.length === 0) return list;
    addedCount = additions.length;
    return {
      ...list,
      chars: [...list.chars, ...additions],
      updatedAt: now,
    };
  });
  return { lists: next, addedCount };
}

export function removeKanjiFromList(lists, listId, charToRemove) {
  const now = Date.now();
  return lists.map((list) => {
    if (list.id !== listId) return list;
    const filtered = list.chars.filter((ch) => ch !== charToRemove);
    if (filtered.length === list.chars.length) return list;
    return {
      ...list,
      chars: filtered,
      updatedAt: now,
    };
  });
}

export function getListsContainingChar(lists, char) {
  return lists.filter((list) => list.chars.includes(char));
}

const BOOKMARKS_STORAGE_KEY = 'zukanji_bookmarks_v1';
const LEARNED_STORAGE_KEY = 'zukanji_learned_v1';

function loadCharSet(storageKey) {
  try {
    const raw = localStorage.getItem(storageKey);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    return new Set(sanitizeChars(parsed));
  } catch {
    return new Set();
  }
}

function saveCharSet(storageKey, charSet) {
  try {
    localStorage.setItem(storageKey, JSON.stringify(Array.from(charSet)));
  } catch {
    // Ignore storage quota or private browsing errors
  }
}

export function loadBookmarkedKanji() {
  return loadCharSet(BOOKMARKS_STORAGE_KEY);
}

export function saveBookmarkedKanji(charSet) {
  saveCharSet(BOOKMARKS_STORAGE_KEY, charSet);
}

export function loadLearnedKanji() {
  return loadCharSet(LEARNED_STORAGE_KEY);
}

export function saveLearnedKanji(charSet) {
  saveCharSet(LEARNED_STORAGE_KEY, charSet);
}

import test from 'node:test';
import assert from 'node:assert/strict';
import {
  STORAGE_TABS_KEY,
  DEFAULT_PROJECT_TITLE,
  createEmptyProjectBundle,
  createTab,
  initTabsState,
  getActiveTab,
  switchTabState,
  addTabState,
  closeTabState,
  duplicateTabState,
  renameTabState,
  updateActiveTabBundle,
  saveTabsState,
  loadTabsState,
  clearTabsState
} from '../src/lib/project-tabs.js';
import { HOOD_PROJECT_FORMAT, HOOD_PROJECT_VERSION } from '../src/lib/project-io.js';

test('project-tabs: createEmptyProjectBundle structure and defaults', () => {
  const enBundle = createEmptyProjectBundle();
  assert.strictEqual(enBundle.format, HOOD_PROJECT_FORMAT);
  assert.strictEqual(enBundle.version, HOOD_PROJECT_VERSION);
  assert.strictEqual(enBundle.metadata.title, DEFAULT_PROJECT_TITLE);
  assert.strictEqual(enBundle.metadata.lang, 'en');
  assert.strictEqual(enBundle.metadata.mode, 'image');
  assert.strictEqual(enBundle.settings.nm, DEFAULT_PROJECT_TITLE);
  assert.strictEqual(enBundle.settings.tg, 'BREAKING');
  assert.strictEqual(enBundle.settings.hd, '@hood_insiderz');
  assert.strictEqual(enBundle.settings.style.ff, 'Anton');
  assert.strictEqual(enBundle.settings.style.go, 0.8);
  assert.ok(enBundle.settings.templateElements);
  assert.strictEqual(enBundle.settings.templateElements.brand.xOffset, 0);
  assert.strictEqual(enBundle.settings.templateElements.brand.visible, true);
  assert.strictEqual(enBundle.media, null);
  assert.strictEqual(enBundle.logo, null);
  assert.strictEqual(enBundle.editor, null);
  assert.ok(enBundle.timestamp > 0);

  const arBundle = createEmptyProjectBundle('مشروع تجريبي', 'ar');
  assert.strictEqual(arBundle.metadata.title, 'مشروع تجريبي');
  assert.strictEqual(arBundle.metadata.lang, 'ar');
  assert.strictEqual(arBundle.settings.nm, 'مشروع تجريبي');
  assert.strictEqual(arBundle.settings.tg, 'عاجل');
  assert.strictEqual(arBundle.settings.style.ff, 'Cairo');
  assert.strictEqual(arBundle.settings.style.go, 0.8);
  assert.ok(arBundle.settings.templateElements);
  assert.strictEqual(arBundle.settings.templateElements.tag.scale, 1.0);
  assert.strictEqual(arBundle.settings.templateElements.details.visible, true);
  assert.ok(arBundle.settings.segs[0].h.includes('عنوان *الخبر*'));
});

test('project-tabs: createTab returns valid tab object with unique ID', () => {
  const tab1 = createTab('Custom Tab');
  const tab2 = createTab('Custom Tab');

  assert.ok(tab1.id.startsWith('tab_'));
  assert.ok(tab2.id.startsWith('tab_'));
  assert.notStrictEqual(tab1.id, tab2.id);
  assert.strictEqual(tab1.title, 'Custom Tab');
  assert.ok(tab1.createdAt > 0);
  assert.ok(tab1.updatedAt > 0);
  assert.ok(tab1.bundle);
  assert.strictEqual(tab1.bundle.metadata.title, 'Custom Tab');

  const defaultTab = createTab();
  assert.strictEqual(defaultTab.title, DEFAULT_PROJECT_TITLE);
});

test('project-tabs: initTabsState initializes with default state', () => {
  const state = initTabsState();
  assert.strictEqual(state.tabs.length, 1);
  assert.strictEqual(state.activeTabId, state.tabs[0].id);
  assert.strictEqual(state.tabs[0].title, 'Project 1');
  assert.strictEqual(state.tabs[0].bundle.metadata.title, 'Project 1');
  assert.strictEqual(state.tabs[0].bundle.metadata.lang, 'en');
});

test('project-tabs: initTabsState migrates legacy draft into initial tab', () => {
  const legacyDraft = {
    nm: 'GTA 6 Special Draft',
    lang: 'ar',
    tg: 'عاجل',
    cc: '#ff3366',
    segs: [{ t: 0, h: 'عنوان الخبر', d: 'التفاصيل' }]
  };
  const fakeMedia = 'data:image/png;base64,mediaData';
  const fakeLogo = 'data:image/png;base64,logoData';

  const state = initTabsState(legacyDraft, fakeMedia, fakeLogo);
  assert.strictEqual(state.tabs.length, 1);
  assert.strictEqual(state.activeTabId, state.tabs[0].id);
  assert.strictEqual(state.tabs[0].title, 'GTA 6 Special Draft');

  const bundle = state.tabs[0].bundle;
  assert.strictEqual(bundle.format, HOOD_PROJECT_FORMAT);
  assert.strictEqual(bundle.metadata.title, 'GTA 6 Special Draft');
  assert.strictEqual(bundle.metadata.lang, 'ar');
  assert.strictEqual(bundle.media.dataUrl, fakeMedia);
  assert.strictEqual(bundle.logo.dataUrl, fakeLogo);
});

test('project-tabs: getActiveTab retrieves the current active tab or fallback', () => {
  const state = initTabsState();
  const active = getActiveTab(state);
  assert.strictEqual(active.id, state.activeTabId);
  assert.strictEqual(active.title, 'Project 1');

  // Fallback when activeTabId is invalid
  const brokenState = { ...state, activeTabId: 'nonexistent' };
  const fallback = getActiveTab(brokenState);
  assert.strictEqual(fallback.id, state.tabs[0].id);

  assert.strictEqual(getActiveTab(null), null);
  assert.strictEqual(getActiveTab({ tabs: [] }), null);
});

test('project-tabs: switchTabState saves incoming bundle on outgoing tab and switches activeTabId', () => {
  let state = initTabsState();
  state = addTabState(state, 'Project 2');
  const [tab1, tab2] = state.tabs;
  assert.strictEqual(state.activeTabId, tab2.id);

  // Switch back to tab1 while saving updated bundle for tab2
  const updatedBundleTab2 = {
    ...tab2.bundle,
    settings: { ...tab2.bundle.settings, nm: 'Updated Project 2' }
  };

  const switchedState = switchTabState(state, tab1.id, updatedBundleTab2);
  assert.strictEqual(switchedState.activeTabId, tab1.id);

  const foundTab2 = switchedState.tabs.find(t => t.id === tab2.id);
  assert.strictEqual(foundTab2.bundle.settings.nm, 'Updated Project 2');
});

test('project-tabs: addTabState creates new tab and activates it', () => {
  let state = initTabsState();
  assert.strictEqual(state.tabs.length, 1);

  state = addTabState(state);
  assert.strictEqual(state.tabs.length, 2);
  assert.strictEqual(state.tabs[1].title, 'Project 2');
  assert.strictEqual(state.activeTabId, state.tabs[1].id);

  state = addTabState(state, 'Custom Named Project');
  assert.strictEqual(state.tabs.length, 3);
  assert.strictEqual(state.tabs[2].title, 'Custom Named Project');
  assert.strictEqual(state.activeTabId, state.tabs[2].id);
});

test('project-tabs: closeTabState prevents closing last tab, and switches to adjacent neighbor when closing active tab', () => {
  let state = initTabsState();
  const initialTabId = state.tabs[0].id;

  // Cannot close last remaining tab
  const unchangedState = closeTabState(state, initialTabId);
  assert.strictEqual(unchangedState.tabs.length, 1);
  assert.strictEqual(unchangedState.activeTabId, initialTabId);

  // Add 2 more tabs: [tab1, tab2, tab3]
  state = addTabState(state, 'Tab 2');
  const tab2Id = state.activeTabId;
  state = addTabState(state, 'Tab 3');
  const tab3Id = state.activeTabId;
  assert.strictEqual(state.tabs.length, 3);

  // Close middle tab (tab2) while tab3 is active -> activeTabId should stay tab3
  state = closeTabState(state, tab2Id);
  assert.strictEqual(state.tabs.length, 2);
  assert.strictEqual(state.activeTabId, tab3Id);
  assert.strictEqual(state.tabs.some(t => t.id === tab2Id), false);

  // Now active is tab3. Close tab3 -> activeTabId should shift to adjacent predecessor (tab1)
  state = closeTabState(state, tab3Id);
  assert.strictEqual(state.tabs.length, 1);
  assert.strictEqual(state.activeTabId, initialTabId);
  assert.strictEqual(state.tabs[0].id, initialTabId);
});

test('project-tabs: duplicateTabState clones bundle and activates new duplicate', () => {
  let state = initTabsState();
  const originalTab = state.tabs[0];

  // Modify bundle of tab 1
  originalTab.bundle.settings.nm = 'Original Title';
  originalTab.title = 'Original Title';

  state = duplicateTabState(state, originalTab.id);
  assert.strictEqual(state.tabs.length, 2);

  const duplicateTab = state.tabs[1];
  assert.strictEqual(state.activeTabId, duplicateTab.id);
  assert.strictEqual(duplicateTab.title, 'Original Title (Copy)');
  assert.strictEqual(duplicateTab.bundle.metadata.title, 'Original Title (Copy)');
  assert.strictEqual(duplicateTab.bundle.settings.nm, 'Original Title (Copy)');
  assert.notStrictEqual(duplicateTab.id, originalTab.id);

  // Verify deep clone (modifying copy does not mutate original)
  duplicateTab.bundle.settings.nm = 'Mutated';
  assert.strictEqual(state.tabs[0].bundle.settings.nm, 'Original Title');
});

test('project-tabs: renameTabState updates tab title and synchronizes bundle', () => {
  let state = initTabsState();
  const tabId = state.tabs[0].id;

  state = renameTabState(state, tabId, 'Renamed Project Alpha');
  assert.strictEqual(state.tabs[0].title, 'Renamed Project Alpha');
  assert.strictEqual(state.tabs[0].bundle.metadata.title, 'Renamed Project Alpha');
  assert.strictEqual(state.tabs[0].bundle.settings.nm, 'Renamed Project Alpha');
});

test('project-tabs: updateActiveTabBundle updates active tab bundle', () => {
  let state = initTabsState();
  const newBundle = createEmptyProjectBundle('Updated Bundle Title');
  state = updateActiveTabBundle(state, newBundle);

  assert.strictEqual(state.tabs[0].bundle.metadata.title, 'Updated Bundle Title');
  assert.strictEqual(state.tabs[0].title, 'Updated Bundle Title');
});

test('project-tabs: saveTabsState and loadTabsState round-trip through mocked storage', () => {
  const mockStorage = new Map();
  const mockStorageApi = {
    getItem: k => mockStorage.get(k) || null,
    setItem: (k, v) => mockStorage.set(k, String(v)),
    removeItem: k => mockStorage.delete(k)
  };

  let state = initTabsState();
  state = addTabState(state, 'Saved Project 2');

  const saved = saveTabsState(state, mockStorageApi);
  assert.strictEqual(saved, true);
  assert.ok(mockStorage.has(STORAGE_TABS_KEY));

  const loaded = loadTabsState(mockStorageApi);
  assert.ok(loaded);
  assert.strictEqual(loaded.tabs.length, 2);
  assert.strictEqual(loaded.activeTabId, state.activeTabId);
  assert.strictEqual(loaded.tabs[0].title, 'Project 1');
  assert.strictEqual(loaded.tabs[1].title, 'Saved Project 2');

  // Clear storage
  clearTabsState(mockStorageApi);
  assert.strictEqual(mockStorage.has(STORAGE_TABS_KEY), false);
  assert.strictEqual(loadTabsState(mockStorageApi), null);
});

test('project-tabs: loadTabsState gracefully handles corrupted or malformed data', () => {
  const mockStorage = new Map();
  const mockStorageApi = {
    getItem: k => mockStorage.get(k) || null,
    setItem: (k, v) => mockStorage.set(k, String(v)),
    removeItem: k => mockStorage.delete(k)
  };

  mockStorage.set(STORAGE_TABS_KEY, 'not-valid-json');
  assert.strictEqual(loadTabsState(mockStorageApi), null);

  mockStorage.set(STORAGE_TABS_KEY, JSON.stringify({ tabs: [] }));
  assert.strictEqual(loadTabsState(mockStorageApi), null);

  mockStorage.set(STORAGE_TABS_KEY, JSON.stringify({ tabs: [{ id: 't1', title: 'T1' }], activeTabId: 'nonexistent' }));
  const repaired = loadTabsState(mockStorageApi);
  assert.ok(repaired);
  assert.strictEqual(repaired.activeTabId, 't1');
});

test('project-tabs: edge cases for switch, duplicate, close, and storage errors', () => {
  let state = initTabsState();
  const initialId = state.activeTabId;

  // switchTabState with nonexistent id does not change activeTabId
  const switched = switchTabState(state, 'nonexistent');
  assert.strictEqual(switched.activeTabId, initialId);

  // switchTabState on invalid state
  assert.strictEqual(switchTabState(null, 'id'), null);

  // closeTabState with nonexistent tab returns original tabs
  state = addTabState(state, 'Tab 2');
  const closedNonexistent = closeTabState(state, 'nonexistent');
  assert.strictEqual(closedNonexistent.tabs.length, 2);

  // duplicateTabState with nonexistent tab returns state unchanged
  const dupNonexistent = duplicateTabState(state, 'nonexistent');
  assert.strictEqual(dupNonexistent.tabs.length, 2);

  // duplicateTabState with currentActiveBundle updates the active tab's bundle before duplication
  const updatedBundle = {
    ...state.tabs[1].bundle,
    metadata: { ...(state.tabs[1].bundle.metadata || {}), title: 'Pre-dup Updated' },
    settings: { ...(state.tabs[1].bundle.settings || {}), nm: 'Pre-dup Updated' }
  };
  const dupWithActive = duplicateTabState(state, state.activeTabId, updatedBundle);
  assert.strictEqual(dupWithActive.tabs.length, 3);
  assert.strictEqual(dupWithActive.tabs[1].bundle.settings.nm, 'Pre-dup Updated');
  assert.strictEqual(dupWithActive.tabs[2].bundle.settings.nm, 'Pre-dup Updated (Copy)');

  // renameTabState with nonexistent tab leaves tabs unchanged
  const renamedNonexistent = renameTabState(state, 'nonexistent', 'Noop');
  assert.strictEqual(renamedNonexistent.tabs[0].title, state.tabs[0].title);

  // saveTabsState error handling
  assert.strictEqual(saveTabsState(null, {}), false);
  assert.strictEqual(saveTabsState({ tabs: [] }, {}), false);
  const throwingStorage = {
    setItem: () => { throw new Error('Quota exceeded'); },
    removeItem: () => { throw new Error('Security error'); }
  };
  assert.strictEqual(saveTabsState(state, throwingStorage), false);
  assert.strictEqual(clearTabsState(throwingStorage), false);
  assert.strictEqual(clearTabsState(null), false);
});


/**
 * Hood Media Studio - Multi-Project Tabs State & Session Management
 * Manages concurrent project tabs, lifecycle events (add, duplicate, switch, close, rename),
 * project bundles, and persistent session storage.
 */
import { createProjectBundle } from './project-io.js';
import { createDefaultTemplateElementsState } from './template-elements.js';

export const STORAGE_TABS_KEY = 'hood_studio_tabs_v1';
export const DEFAULT_PROJECT_TITLE = 'New Project';

/**
 * Creates an empty, standard project bundle compliant with .hood format.
 */
export function createEmptyProjectBundle(title = DEFAULT_PROJECT_TITLE, lang = 'en') {
  const isAr = lang === 'ar';
  return {
    format: 'hood-studio-project',
    version: '1.0.0',
    timestamp: Date.now(),
    metadata: {
      title,
      lang,
      mode: 'image'
    },
    settings: {
      lang,
      nm: title,
      tg: isAr ? 'عاجل' : 'BREAKING',
      hd: '@hood_insiderz',
      sr: '',
      cc: '#7c6fff',
      fm: '1350',
      bw: '40',
      bl: true,
      tf: false,
      lk: true,
      sf: false,
      platforms: { pc: true, ps: true, xb: true, sw: false },
      ord: ['pc', 'ps', 'xb', 'sw'],
      style: {
        hc: '#ffffff',
        dc: '#ffffff',
        bc: '#07070f',
        bo: 0.92,
        go: 0.8,
        hs: 88,
        hf: true,
        hl: '#a79fff',
        ff: isAr ? 'Cairo' : 'Anton',
        sl: []
      },
      segs: [{
        t: 0,
        h: isAr ? 'عنوان *الخبر* هنا!' : 'MASSIVE LEAK REVEALS *OFFICIAL LAUNCH* DATE FOR GTA 6!',
        d: isAr ? 'تفاصيل الخبر وسطر جديد لكل نقطة' : 'Details line 1\nDetails line 2'
      }],
      arrangement: {
        layout: 'auto',
        density: 'auto',
        cardHeight: 50,
        align: 'center',
        yOffset: 0,
        gap: 6
      },
      mediaTransform: {
        scx: 1,
        scy: 1,
        px: 0,
        py: 0,
        fit: 'contain'
      },
      timelineState: null,
      templateElements: createDefaultTemplateElementsState()
    },
    media: null,
    logo: null,
    editor: null
  };
}

/**
 * Creates a new tab item with a unique ID and bundle.
 */
export function createTab(title, bundle = null) {
  const tabTitle = title || DEFAULT_PROJECT_TITLE;
  const id = 'tab_' + Date.now() + '_' + Math.random().toString(36).slice(2, 7);
  const now = Date.now();
  return {
    id,
    title: tabTitle,
    createdAt: now,
    updatedAt: now,
    bundle: bundle || createEmptyProjectBundle(tabTitle)
  };
}

/**
 * Initializes tabs state from legacy draft or fresh project.
 */
export function initTabsState(legacyDraft = null, mediaDataUrl = null, logoDataUrl = null) {
  let firstTab;
  if (legacyDraft && typeof legacyDraft === 'object') {
    const title = legacyDraft.nm || 'Project 1';
    const lang = legacyDraft.lang || 'en';
    const bundle = createProjectBundle({
      title,
      lang,
      mode: 'image',
      settings: legacyDraft
    }, mediaDataUrl, logoDataUrl);
    firstTab = createTab(title, bundle);
  } else {
    firstTab = createTab('Project 1', createEmptyProjectBundle('Project 1', 'en'));
  }

  return {
    tabs: [firstTab],
    activeTabId: firstTab.id
  };
}

/**
 * Returns the currently active tab object or fallback.
 */
export function getActiveTab(state) {
  if (!state || !Array.isArray(state.tabs) || state.tabs.length === 0) {
    return null;
  }
  const found = state.tabs.find(t => t.id === state.activeTabId);
  return found || state.tabs[0];
}

/**
 * Switches the active tab, saving the outgoing tab's bundle if provided.
 * Pure function returning new state object.
 */
export function switchTabState(state, targetId, currentActiveBundle = null) {
  if (!state || !Array.isArray(state.tabs)) return state;
  const targetExists = state.tabs.some(t => t.id === targetId);
  const nextActiveId = targetExists ? targetId : state.activeTabId;

  let newTabs = state.tabs;
  if (currentActiveBundle) {
    newTabs = state.tabs.map(tab => {
      if (tab.id === state.activeTabId) {
        return {
          ...tab,
          bundle: currentActiveBundle,
          updatedAt: Date.now()
        };
      }
      return tab;
    });
  }

  return {
    ...state,
    tabs: newTabs,
    activeTabId: nextActiveId
  };
}

/**
 * Appends a new tab to state and activates it.
 * Pure function returning new state object.
 */
export function addTabState(state, title = null, bundle = null) {
  const currentTabs = Array.isArray(state?.tabs) ? state.tabs : [];
  const tabTitle = title || `Project ${currentTabs.length + 1}`;
  const newTab = createTab(tabTitle, bundle);

  return {
    ...state,
    tabs: [...currentTabs, newTab],
    activeTabId: newTab.id
  };
}

/**
 * Closes a tab from state.
 * Returns state unchanged if state.tabs.length <= 1.
 * If closed tab was active, activates adjacent tab.
 */
export function closeTabState(state, tabIdToClose) {
  if (!state || !Array.isArray(state.tabs) || state.tabs.length <= 1) {
    return state;
  }
  const idx = state.tabs.findIndex(t => t.id === tabIdToClose);
  if (idx === -1) {
    return state;
  }

  const newTabs = state.tabs.filter(t => t.id !== tabIdToClose);
  let newActiveId = state.activeTabId;

  if (state.activeTabId === tabIdToClose) {
    const nextIdx = Math.min(idx, newTabs.length - 1);
    newActiveId = newTabs[nextIdx].id;
  }

  return {
    ...state,
    tabs: newTabs,
    activeTabId: newActiveId
  };
}

/**
 * Duplicates a tab and its bundle, inserting the duplicate immediately after.
 * Activates the new duplicate tab.
 */
export function duplicateTabState(state, tabIdToDup, currentActiveBundle = null) {
  if (!state || !Array.isArray(state.tabs) || state.tabs.length === 0) {
    return state;
  }

  let currentTabs = state.tabs;
  if (currentActiveBundle && tabIdToDup === state.activeTabId) {
    currentTabs = currentTabs.map(t => (
      t.id === tabIdToDup ? {
        ...t,
        bundle: currentActiveBundle,
        title: currentActiveBundle?.metadata?.title || t.title,
        updatedAt: Date.now()
      } : t
    ));
  }

  const idx = currentTabs.findIndex(t => t.id === tabIdToDup);
  if (idx === -1) {
    return state;
  }

  const target = currentTabs[idx];
  const clonedBundle = typeof globalThis?.structuredClone === 'function'
    ? globalThis.structuredClone(target.bundle)
    : JSON.parse(JSON.stringify(target.bundle));

  const newTitle = `${target.title} (Copy)`;
  if (clonedBundle && typeof clonedBundle === 'object') {
    if (clonedBundle.metadata) {
      clonedBundle.metadata.title = newTitle;
    }
    if (clonedBundle.settings) {
      clonedBundle.settings.nm = newTitle;
    }
  }

  const dupTab = createTab(newTitle, clonedBundle);
  const newTabs = [
    ...currentTabs.slice(0, idx + 1),
    dupTab,
    ...currentTabs.slice(idx + 1)
  ];

  return {
    ...state,
    tabs: newTabs,
    activeTabId: dupTab.id
  };
}

/**
 * Renames a tab and synchronizes bundle metadata title.
 */
export function renameTabState(state, tabId, newTitle) {
  if (!state || !Array.isArray(state.tabs)) return state;
  const title = (newTitle || DEFAULT_PROJECT_TITLE).trim();

  const newTabs = state.tabs.map(tab => {
    if (tab.id === tabId) {
      const updatedBundle = tab.bundle ? {
        ...tab.bundle,
        metadata: {
          ...(tab.bundle.metadata || {}),
          title
        },
        settings: {
          ...(tab.bundle.settings || {}),
          nm: title
        }
      } : tab.bundle;

      return {
        ...tab,
        title,
        updatedAt: Date.now(),
        bundle: updatedBundle
      };
    }
    return tab;
  });

  return {
    ...state,
    tabs: newTabs
  };
}

/**
 * Updates the bundle of the active tab.
 */
export function updateActiveTabBundle(state, bundle) {
  if (!state || !Array.isArray(state.tabs)) return state;
  const newTabs = state.tabs.map(tab => {
    if (tab.id === state.activeTabId) {
      return {
        ...tab,
        bundle,
        updatedAt: Date.now(),
        title: bundle?.metadata?.title || tab.title
      };
    }
    return tab;
  });

  return {
    ...state,
    tabs: newTabs
  };
}

/**
 * Saves tabs state safely to storage.
 */
export function saveTabsState(state, storage = globalThis?.localStorage) {
  if (!storage || !state || !Array.isArray(state.tabs) || state.tabs.length === 0) {
    return false;
  }
  try {
    const payload = JSON.stringify({
      tabs: state.tabs,
      activeTabId: state.activeTabId
    });
    storage.setItem(STORAGE_TABS_KEY, payload);
    return true;
  } catch {
    return false;
  }
}

/**
 * Loads and validates tabs state from storage.
 */
export function loadTabsState(storage = globalThis?.localStorage) {
  if (!storage) return null;
  try {
    const raw = storage.getItem(STORAGE_TABS_KEY);
    if (!raw) return null;
    const data = JSON.parse(raw);
    if (!data || !Array.isArray(data.tabs) || data.tabs.length === 0) {
      return null;
    }
    const hasActive = data.tabs.some(t => t.id === data.activeTabId);
    const activeTabId = hasActive ? data.activeTabId : data.tabs[0].id;
    return {
      tabs: data.tabs,
      activeTabId
    };
  } catch {
    return null;
  }
}

/**
 * Clears tabs state from storage.
 */
export function clearTabsState(storage = globalThis?.localStorage) {
  if (!storage) return false;
  try {
    storage.removeItem(STORAGE_TABS_KEY);
    return true;
  } catch {
    return false;
  }
}

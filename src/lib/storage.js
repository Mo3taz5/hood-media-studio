// LocalStorage auto-save engine for Hood Media Studio
const KEY = 'hood_studio_v1';

export function loadSettings() {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? JSON.parse(raw) : null;
  } catch (e) {
    console.warn('Failed to load settings from localStorage:', e);
    return null;
  }
}

export function saveSettings(data) {
  try {
    localStorage.setItem(KEY, JSON.stringify(data));
    return true;
  } catch (e) {
    console.warn('Failed to save settings to localStorage:', e);
    return false;
  }
}

export function clearSettings() {
  try {
    localStorage.removeItem(KEY);
    return true;
  } catch (e) {
    console.warn('Failed to clear settings:', e);
    return false;
  }
}

export function createDebouncedSaver(delayMs = 400) {
  let timer = null;
  return function (getter) {
    clearTimeout(timer);
    timer = setTimeout(() => {
      const data = typeof getter === 'function' ? getter() : getter;
      if (data) saveSettings(data);
    }, delayMs);
  };
}

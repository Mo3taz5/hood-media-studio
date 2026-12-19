const browser = Object.fromEntries(
  [
    'document', 'window', 'performance', 'requestAnimationFrame', 'cancelAnimationFrame', 'addEventListener',
    'removeEventListener', 'innerHeight', 'innerWidth', 'Image', 'URL', 'globalThis',
    'Event', 'CustomEvent', 'Path2D', 'MediaRecorder', 'AudioContext', 'Blob', 'File',
    'navigator', 'matchMedia', 'MutationObserver', 'Promise', 'Map', 'Set', 'console',
    'setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'Math', 'JSON',
    'Number', 'String', 'Array', 'Object', 'Error', 'isNaN', 'isFinite', 'localStorage',
    'sessionStorage', 'ClipboardItem', 'EyeDropper', 'requestIdleCallback', 'location',
    'fetch', 'Uint8ClampedArray', 'Float32Array', 'Uint32Array', 'Uint8Array', 'webkitAudioContext', 'prompt',
    'FileReader'
  ].map(k => [k, 'readonly'])
);
export default [
  {
    files: ['src/**/*.js', 'test/**/*.js'],
    languageOptions: { ecmaVersion: 2022, sourceType: 'module', globals: browser },
    rules: { 'no-undef': 'error', 'no-dupe-keys': 'error', 'no-redeclare': 'error' },
  },
];

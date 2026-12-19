import test from 'node:test';
import assert from 'node:assert/strict';
import { drawWaveformCanvas } from '../src/lib/waveform.js';

test('Waveform canvas drawing handles null/empty safely', () => {
  assert.doesNotThrow(() => {
    drawWaveformCanvas(null, null);
  });
});

test('Waveform downsampling peaks structure', () => {
  const peaks = new Float32Array(50);
  for (let i = 0; i < 50; i++) peaks[i] = Math.sin(i / 5);

  const mockCtx = {
    clearRect() {},
    fillRect(x, y, w, h) {
      assert.ok(w >= 1);
      assert.ok(h >= 2);
    },
  };
  const mockCanvas = { width: 500, height: 40, getContext: () => mockCtx };

  drawWaveformCanvas(mockCanvas, peaks);
});

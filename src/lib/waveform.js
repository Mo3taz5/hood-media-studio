// Web Audio API Waveform extractor and renderer for video editor timeline.
let audioCtx = null;
const cache = new Map();

export async function extractWaveformPeaks(mediaSrc, buckets = 800) {
  if (cache.has(mediaSrc)) return cache.get(mediaSrc);

  try {
    if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    const res = await fetch(mediaSrc);
    const arrayBuffer = await res.arrayBuffer();
    const audioBuffer = await audioCtx.decodeAudioData(arrayBuffer);

    const channelData = audioBuffer.getChannelData(0);
    const totalSamples = channelData.length;
    const blockSize = Math.floor(totalSamples / buckets);
    const peaks = new Float32Array(buckets);

    for (let i = 0; i < buckets; i++) {
      let max = 0;
      const start = i * blockSize;
      const end = start + blockSize;
      for (let j = start; j < end; j += 4) { // step by 4 for high-speed sampling
        const val = Math.abs(channelData[j]);
        if (val > max) max = val;
      }
      peaks[i] = max;
    }

    cache.set(mediaSrc, peaks);
    return peaks;
  } catch (err) {
    console.warn('Waveform extraction failed or video has no audio track:', err);
    return null;
  }
}

export function drawWaveformCanvas(canvas, peaks, color = '#7c6fff', colorGlow = '#a79fff') {
  if (!peaks || !canvas) return;
  const W = canvas.width;
  const H = canvas.height;
  const c = canvas.getContext('2d');
  c.clearRect(0, 0, W, H);

  const midY = H / 2;
  const step = W / peaks.length;

  c.fillStyle = color;
  c.strokeStyle = colorGlow;
  c.lineWidth = 1;

  for (let i = 0; i < peaks.length; i++) {
    const x = i * step;
    const peakHeight = Math.max(2, peaks[i] * (H * 0.45));
    // Draw mirrored waveform bar
    c.fillRect(x, midY - peakHeight, Math.max(1, step - 0.5), peakHeight * 2);
  }
}

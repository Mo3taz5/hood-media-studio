// Subtitle motion animations: Pop, Slide, Fade, and Typewriter.

const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));

export function getSubtitleMotion(style = 'pop', elapsed = 0, duration = 0.45, text = '') {
  const p = clamp(elapsed / duration);

  switch (style) {
    case 'pop': {
      // Elastic spring bounce
      const s = p >= 1 ? 1 : (p < 0.7 ? 1.15 * (p / 0.7) : 1.15 - 0.15 * ((p - 0.7) / 0.3));
      return {
        alpha: clamp(p * 2),
        scale: Math.max(0.7, s),
        translateY: (1 - p) * 20,
        visibleText: text,
      };
    }
    case 'slide': {
      // Smooth cubic slide up
      const ease = 1 - Math.pow(1 - p, 3);
      return {
        alpha: ease,
        scale: 1,
        translateY: (1 - ease) * 36,
        visibleText: text,
      };
    }
    case 'typewriter': {
      // Step typewriter
      const chars = text.length;
      const count = Math.min(chars, Math.max(1, Math.floor(chars * clamp(elapsed / (duration * 1.5)))));
      const isTyping = count < chars;
      const cursor = isTyping && Math.floor(elapsed * 10) % 2 === 0 ? '▏' : '';
      return {
        alpha: 1,
        scale: 1,
        translateY: 0,
        visibleText: text.slice(0, count) + cursor,
      };
    }
    case 'fade':
    default: {
      return {
        alpha: clamp(p / 0.8),
        scale: 1,
        translateY: 0,
        visibleText: text,
      };
    }
  }
}

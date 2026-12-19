/**
 * Hood Media Studio — Rich Text & Headline Formatting Engine
 * Parses, serializes, and manages word highlighting tags (*word*, {1|word})
 * with native support for RTL Arabic, Latin scripts, and CJK ideographs.
 */

/**
 * Checks if a string contains any CJK ideographs or symbols.
 * @param {string} str
 * @returns {boolean}
 */
export function isCJK(str) {
  return /[\u4e00-\u9fff\u3400-\u4dbf\u3000-\u303f\uff00-\uffef]/.test(str);
}

/**
 * Parses headline text into rich tokens with optional cursor position offsets.
 * @param {string} t - Headline string
 * @param {boolean} [pos=false] - Whether to include [word, format, startPos, endPos]
 * @returns {Array} Array of tokens [word, format, ?startPos, ?endPos]
 */
export function parseH(t, pos) {
  if (!t || typeof t !== 'string') return [];
  const A = [];
  const re = /\{([1-6])\|([^}]*)\}|\*([^*]*)\*|([^{*]+)|[{*]/g;
  let m;

  while ((m = re.exec(t))) {
    let k = null;
    let s;
    let o = m.index;

    if (m[1]) {
      k = +m[1];
      s = m[2];
      o += 3; // length of '{n|'
    } else if (m[3] !== undefined) {
      k = 'h';
      s = m[3];
      o += 1; // length of '*'
    } else if (m[4] !== undefined) {
      s = m[4];
    } else {
      continue;
    }

    const r = /\S+/g;
    let q;
    while ((q = r.exec(s))) {
      const word = q[0];
      const start = o + q.index;
      const end = start + word.length;
      A.push(pos ? [word, k, start, end] : [word, k]);
    }
  }

  return A;
}

/**
 * Checks if a string consists entirely of punctuation marks.
 * @param {string} str
 * @returns {boolean}
 */
export function isPunctuation(str) {
  return typeof str === 'string' && /^[?!.,:;؟،!…]+$/.test(str.trim());
}

/**
 * Splits a token into [wordPart, punctPart] if it ends with punctuation marks.
 * @param {Array} token
 * @returns {Array<Array>}
 */
export function splitTokenPunctuation(token) {
  const [word, format, start, end] = token;
  const match = typeof word === 'string' ? word.match(/^(.+?)([?!.,:;؟،!…]+)$/) : null;
  if (!match) return [token];
  const wordPart = match[1];
  const punctPart = match[2];
  if (start !== undefined && end !== undefined) {
    const wordEnd = start + wordPart.length;
    return [
      [wordPart, format, start, wordEnd],
      [punctPart, format, wordEnd, end]
    ];
  }
  return [
    [wordPart, format],
    [punctPart, format]
  ];
}

/**
 * Serializes parsed tokens back to formatted rich-text string.
 * Respects CJK natural spacing and attaches punctuation marks without spurious spaces.
 * @param {Array<[string, string|number|null]>} A
 * @returns {string}
 */
export function serH(A) {
  if (!A || !Array.isArray(A) || A.length === 0) return '';
  const o = [];
  let i = 0;

  while (i < A.length) {
    let j = i;
    const isCurPunct = isPunctuation(A[i][0]);
    // Do not group a punctuation token with a subsequent normal word token
    while (
      j < A.length &&
      A[j][1] === A[i][1] &&
      (isCurPunct ? isPunctuation(A[j][0]) : !isPunctuation(A[j][0]))
    ) {
      j++;
    }
    const slice = A.slice(i, j);

    let s = '';
    for (let m = 0; m < slice.length; m++) {
      const w = slice[m][0];
      if (m === 0) {
        s = w;
      } else {
        const prev = slice[m - 1][0];
        const needSpace = !isPunctuation(w) && (!isCJK(prev) || !isCJK(w));
        s += (needSpace ? ' ' : '') + w;
      }
    }

    const k = A[i][1];
    const chunkStr = k == null ? s : k === 'h' ? '*' + s + '*' : '{' + k + '|' + s + '}';
    o.push({ str: chunkStr, isPunct: isPunctuation(s) && k == null });
    i = j;
  }

  let result = '';
  for (let idx = 0; idx < o.length; idx++) {
    const item = o[idx];
    if (idx === 0) {
      result = item.str;
    } else {
      const attachDirect = item.isPunct;
      result += (attachDirect ? '' : ' ') + item.str;
    }
  }

  return result;
}

/**
 * Expands rich-text tokens for fine-grained line wrapping in CJK scripts.
 * Keeps non-CJK words as single units while allowing CJK characters to break line-by-line.
 * @param {Array<[string, string|number|null]>} tokens
 * @returns {Array<[string, string|number|null]>}
 */
export function expandTokensForWrapping(tokens) {
  if (!tokens || !Array.isArray(tokens)) return [];
  const result = [];

  for (const [w, f] of tokens) {
    if (!isCJK(w)) {
      result.push([w, f]);
    } else {
      let curNonCJK = '';
      for (const ch of w) {
        if (isCJK(ch)) {
          if (curNonCJK) {
            result.push([curNonCJK, f]);
            curNonCJK = '';
          }
          result.push([ch, f]);
        } else {
          curNonCJK += ch;
        }
      }
      if (curNonCJK) {
        result.push([curNonCJK, f]);
      }
    }
  }

  return result;
}

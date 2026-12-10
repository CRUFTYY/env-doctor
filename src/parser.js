/**
 * Parse `.env` and `.env.example` content into structured entries,
 * duplicate key reports, and comment directive metadata (`@type`, `@required`, `@optional`, `@minLength`).
 */

const DIRECTIVE_RE = /@(required|optional|type=([^\s]+)|minLength=(\d+))/g;

/**
 * Unescape double-quoted dotenv values.
 * @param {string} raw
 * @returns {string}
 */
function unescapeDoubleQuoted(raw) {
  let out = '';
  for (let i = 0; i < raw.length; i += 1) {
    const ch = raw[i];
    if (ch === '\\' && i + 1 < raw.length) {
      const next = raw[i + 1];
      if (next === 'n') {
        out += '\n';
        i += 1;
        continue;
      }
      if (next === 'r') {
        out += '\r';
        i += 1;
        continue;
      }
      if (next === 't') {
        out += '\t';
        i += 1;
        continue;
      }
      if (next === '"' || next === '\\' || next === '$') {
        out += next;
        i += 1;
        continue;
      }
    }
    out += ch;
  }
  return out;
}

/**
 * Extract directive annotations from a comment string.
 * @param {string} commentText
 * @param {object} target
 */
function parseDirectives(commentText, target) {
  DIRECTIVE_RE.lastIndex = 0;
  let match;
  while ((match = DIRECTIVE_RE.exec(commentText)) !== null) {
    if (match[1] === 'required') {
      target.required = true;
    } else if (match[1] === 'optional') {
      target.required = false;
    } else if (match[2] !== undefined) {
      target.type = match[2];
    } else if (match[3] !== undefined) {
      target.minLength = Number(match[3]);
    }
  }
}

/**
 * Parse a raw value segment (single-quoted, double-quoted, or unquoted)
 * and extract any trailing inline comment.
 * @param {string} rawRest
 * @returns {{ value: string, quote: 'single'|'double'|'none', inlineComment: string }}
 */
function parseValueAndComment(rawRest) {
  const trimmed = rawRest.trimStart();
  if (trimmed.length === 0) {
    return { value: '', quote: 'none', inlineComment: '' };
  }

  const first = trimmed[0];
  if (first === "'" || first === '"') {
    const quoteChar = first;
    let i = 1;
    let escaped = false;
    while (i < trimmed.length) {
      const ch = trimmed[i];
      if (quoteChar === '"' && ch === '\\' && !escaped) {
        escaped = true;
        i += 1;
        continue;
      }
      if (ch === quoteChar && !escaped) {
        const inner = trimmed.slice(1, i);
        const after = trimmed.slice(i + 1).trim();
        const inlineComment = after.startsWith('#') ? after.slice(1).trim() : '';
        return {
          value: quoteChar === '"' ? unescapeDoubleQuoted(inner) : inner,
          quote: quoteChar === '"' ? 'double' : 'single',
          inlineComment,
        };
      }
      escaped = false;
      i += 1;
    }
    // Unclosed quote: treat rest as literal value
    return {
      value: trimmed.slice(1),
      quote: quoteChar === '"' ? 'double' : 'single',
      inlineComment: '',
    };
  }

  // Unquoted: inline comment starts at '#' preceded by whitespace or at index 0
  let commentIdx = -1;
  for (let i = 0; i < trimmed.length; i += 1) {
    if (trimmed[i] === '#' && (i === 0 || /\s/.test(trimmed[i - 1]))) {
      commentIdx = i;
      break;
    }
  }

  if (commentIdx === -1) {
    return { value: trimmed.trimEnd(), quote: 'none', inlineComment: '' };
  }

  return {
    value: trimmed.slice(0, commentIdx).trimEnd(),
    quote: 'none',
    inlineComment: trimmed.slice(commentIdx + 1).trim(),
  };
}

/**
 * Parse `.env` or `.env.example` text into entries and metadata.
 * @param {string} content
 * @returns {{
 *   entries: Array<{ key: string, value: string, line: number, quote: string, required: boolean|null, type: string|null, minLength: number|null, comments: string[] }>,
 *   map: Map<string, object>,
 *   duplicates: Array<{ key: string, lines: number[] }>,
 *   invalidLines: Array<{ line: number, raw: string }>
 * }}
 */
export function parseEnv(content) {
  const normalized = String(content ?? '').replace(/^\uFEFF/, '');
  const lines = normalized.split(/\r?\n/);

  const entries = [];
  const map = new Map();
  const seenLines = new Map();
  const invalidLines = [];

  let pendingComments = [];
  let pendingMeta = { required: null, type: null, minLength: null };

  for (let idx = 0; idx < lines.length; idx += 1) {
    const lineNum = idx + 1;
    const rawLine = lines[idx];
    const trimmed = rawLine.trim();

    if (trimmed === '') {
      pendingComments = [];
      pendingMeta = { required: null, type: null, minLength: null };
      continue;
    }

    if (trimmed.startsWith('#')) {
      const text = trimmed.slice(1).trim();
      pendingComments.push(text);
      parseDirectives(text, pendingMeta);
      continue;
    }

    const body = trimmed.startsWith('export ') ? trimmed.slice(7).trimStart() : trimmed;
    const eqIndex = body.indexOf('=');
    if (eqIndex <= 0) {
      invalidLines.push({ line: lineNum, raw: rawLine });
      pendingComments = [];
      pendingMeta = { required: null, type: null, minLength: null };
      continue;
    }

    const key = body.slice(0, eqIndex).trim();
    if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(key)) {
      invalidLines.push({ line: lineNum, raw: rawLine });
      pendingComments = [];
      pendingMeta = { required: null, type: null, minLength: null };
      continue;
    }

    const rawRest = body.slice(eqIndex + 1);
    const { value, quote, inlineComment } = parseValueAndComment(rawRest);

    const meta = { ...pendingMeta };
    if (inlineComment) {
      parseDirectives(inlineComment, meta);
    }

    const entry = {
      key,
      value,
      line: lineNum,
      quote,
      required: meta.required,
      type: meta.type,
      minLength: meta.minLength,
      comments: inlineComment ? [...pendingComments, inlineComment] : [...pendingComments],
    };

    entries.push(entry);
    map.set(key, entry);

    const existing = seenLines.get(key) ?? [];
    existing.push(lineNum);
    seenLines.set(key, existing);

    pendingComments = [];
    pendingMeta = { required: null, type: null, minLength: null };
  }

  const duplicates = [];
  for (const [key, keyLines] of seenLines.entries()) {
    if (keyLines.length > 1) {
      duplicates.push({ key, lines: keyLines });
    }
  }

  return { entries, map, duplicates, invalidLines };
}

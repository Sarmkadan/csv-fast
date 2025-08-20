// =============================================================================
// Author: Vladyslav Zaiets | https://sarmkadan.com
// CTO & Software Architect
// =============================================================================

'use strict';

const { stripBOM, castAuto, castToType } = require('./utils');
const { buildSchema } = require('./types');

// Tokenizer states
const S_START = 0;   // beginning of a field
const S_FIELD = 1;   // inside an unquoted field
const S_QUOTED = 2;  // inside a quoted field
const S_QEND = 3;    // just saw a closing quote

const CR = 13;
const LF = 10;

class CsvParseError extends Error {
  constructor(message, line, column) {
    super(message);
    this.name = 'CsvParseError';
    this.line = line;
    this.column = column;
  }
}

class CsvParser {
  constructor(options = {}) {
    this.delimiter = options.delimiter !== undefined ? String(options.delimiter) : ',';
    this.quote = options.quote !== undefined ? String(options.quote) : '"';
    this.escape = options.escape !== undefined ? String(options.escape) : this.quote;
    this.comment = options.comment ? String(options.comment) : null;
    this.header = options.header !== false;
    this.columns = options.columns || null;
    this.skipEmptyLines = options.skipEmptyLines !== false;
    this.trim = options.trim === true;
    this.cast = options.cast !== false;
    this.castNumbers = options.castNumbers !== false;
    this.castBooleans = options.castBooleans !== false;
    this.relax = options.relax === true;
    this.maxRows = typeof options.maxRows === 'number' ? options.maxRows : Infinity;
    this.schema = buildSchema(options.schema || null);

    this._dc = this.delimiter.charCodeAt(0);
    this._dl = this.delimiter.length;
    this._qc = this.quote ? this.quote.charCodeAt(0) : -1;
    this._ec = this.escape ? this.escape.charCodeAt(0) : -1;
    this._multiDelim = this._dl > 1;
  }

  parse(input) {
    if (Buffer.isBuffer(input)) input = input.toString('utf8');
    if (typeof input !== 'string') throw new TypeError('Input must be a string or Buffer');

    input = stripBOM(input);

    const rawRows = this._tokenize(input);
    return this._processRows(rawRows);
  }

  _processRows(rawRows) {
    let headers = null;
    const rows = [];
    let rowIndex = 0;
    let isFirstRow = true;

    if (Array.isArray(this.columns)) {
      headers = this.columns;
    }

    for (const rawRow of rawRows) {
      if (rawRow.length === 0) continue;
      if (this.skipEmptyLines && rawRow.length === 1 && rawRow[0] === '') continue;
      if (this.comment && rawRow[0].startsWith(this.comment)) continue;

      if (this.header && isFirstRow && !Array.isArray(this.columns)) {
        isFirstRow = false;
        headers = this.trim
          ? rawRow.map(h => h.trim())
          : rawRow.slice();

        if (typeof this.columns === 'function') {
          headers = this.columns(headers);
        }
        continue;
      }

      isFirstRow = false;

      if (rowIndex >= this.maxRows) break;

      rows.push(this._buildRow(rawRow, headers, rowIndex));
      rowIndex++;
    }

    return { data: rows, headers, rowCount: rowIndex };
  }

  _buildRow(rawRow, headers, rowIndex) {
    const fields = this.trim ? rawRow.map(f => f.trim()) : rawRow;

    if (headers) {
      const obj = Object.create(null);
      for (let i = 0; i < headers.length; i++) {
        const key = headers[i];
        const val = i < fields.length ? fields[i] : undefined;
        obj[key] = this._castField(val, key, i);
      }
      // Preserve any extra fields not covered by headers
      for (let i = headers.length; i < fields.length; i++) {
        obj[`_extra_${i}`] = this._castField(fields[i], null, i);
      }
      return obj;
    }

    return fields.map((val, i) => this._castField(val, null, i));
  }

  _castField(val, colName, colIndex) {
    if (val === undefined) return undefined;
    if (!this.cast) return val;

    if (this.schema) {
      const type = this.schema.getType(colName, colIndex);
      if (type !== 'auto') return castToType(val, type);
    }

    return castAuto(val, {
      castNumbers: this.castNumbers,
      castBooleans: this.castBooleans,
    });
  }

  _tokenize(input) {
    const rows = [];
    let currentRow = [];
    let fieldChars = [];
    let state = S_START;
    let line = 1;
    let col = 0;

    const delim = this.delimiter;
    const dc = this._dc;
    const dl = this._dl;
    const qc = this._qc;
    const ec = this._ec;
    const multiDelim = this._multiDelim;
    const diffEscape = ec !== qc && ec !== -1;

    const len = input.length;
    let i = 0;

    const pushField = () => {
      currentRow.push(fieldChars.length > 0 ? fieldChars.join('') : '');
      fieldChars = [];
    };

    const pushRow = () => {
      currentRow.push(fieldChars.join(''));
      fieldChars = [];
      rows.push(currentRow);
      currentRow = [];
    };

    while (i < len) {
      const ch = input[i];
      const code = input.charCodeAt(i);
      col++;

      switch (state) {
        case S_START: {
          if (qc !== -1 && code === qc) {
            state = S_QUOTED;
            i++;
            continue;
          }
          if (!multiDelim && code === dc) {
            currentRow.push('');
            i++;
            continue;
          }
          if (multiDelim && input.startsWith(delim, i)) {
            currentRow.push('');
            i += dl;
            continue;
          }
          if (code === CR) {
            currentRow.push('');
            rows.push(currentRow);
            currentRow = [];
            if (i + 1 < len && input.charCodeAt(i + 1) === LF) i++;
            i++;
            line++;
            col = 0;
            continue;
          }
          if (code === LF) {
            currentRow.push('');
            rows.push(currentRow);
            currentRow = [];
            i++;
            line++;
            col = 0;
            continue;
          }
          state = S_FIELD;
          fieldChars.push(ch);
          i++;
          break;
        }

        case S_FIELD: {
          if (!multiDelim && code === dc) {
            pushField();
            state = S_START;
            i++;
            continue;
          }
          if (multiDelim && input.startsWith(delim, i)) {
            pushField();
            state = S_START;
            i += dl;
            continue;
          }
          if (code === CR) {
            pushRow();
            state = S_START;
            if (i + 1 < len && input.charCodeAt(i + 1) === LF) i++;
            i++;
            line++;
            col = 0;
            continue;
          }
          if (code === LF) {
            pushRow();
            state = S_START;
            i++;
            line++;
            col = 0;
            continue;
          }
          fieldChars.push(ch);
          i++;
          break;
        }

        case S_QUOTED: {
          // Backslash-style escape (only when escape != quote)
          if (diffEscape && code === ec) {
            if (i + 1 < len) {
              fieldChars.push(input[i + 1]);
              i += 2;
              continue;
            }
          }
          if (qc !== -1 && code === qc) {
            state = S_QEND;
            i++;
            continue;
          }
          if (code === CR) line++;
          if (code === LF) line++;
          fieldChars.push(ch);
          i++;
          break;
        }

        case S_QEND: {
          // Double-quote escape: "" → "
          if (qc !== -1 && code === qc) {
            fieldChars.push(this.quote);
            state = S_QUOTED;
            i++;
            continue;
          }
          if (!multiDelim && code === dc) {
            pushField();
            state = S_START;
            i++;
            continue;
          }
          if (multiDelim && input.startsWith(delim, i)) {
            pushField();
            state = S_START;
            i += dl;
            continue;
          }
          if (code === CR) {
            pushRow();
            state = S_START;
            if (i + 1 < len && input.charCodeAt(i + 1) === LF) i++;
            i++;
            line++;
            col = 0;
            continue;
          }
          if (code === LF) {
            pushRow();
            state = S_START;
            i++;
            line++;
            col = 0;
            continue;
          }
          if (this.relax) {
            // Treat char after closing quote as part of the field
            fieldChars.push(ch);
            state = S_QUOTED;
            i++;
            continue;
          }
          throw new CsvParseError(
            `Unexpected character '${ch}' after closing quote`,
            line,
            col
          );
        }
      }
    }

    // Flush remaining data
    if (state === S_QUOTED && !this.relax) {
      throw new CsvParseError('Unterminated quoted field at end of input', line, col);
    }

    if (fieldChars.length > 0 || state === S_FIELD || state === S_QEND) {
      currentRow.push(fieldChars.join(''));
    }
    if (currentRow.length > 0) {
      rows.push(currentRow);
    }

    return rows;
  }
}

function parse(input, options) {
  return new CsvParser(options).parse(input);
}

module.exports = { CsvParser, CsvParseError, parse };

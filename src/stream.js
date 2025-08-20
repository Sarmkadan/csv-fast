// =============================================================================
// Author: Vladyslav Zaiets | https://sarmkadan.com
// CTO & Software Architect
// =============================================================================

'use strict';

const { Transform } = require('stream');
const { CsvParser } = require('./parser');
const { CsvWriter } = require('./writer');

// Tracks quote depth across chunks to find safe row boundaries
function findSafeChunkEnd(str, quoteChar) {
  if (!quoteChar) {
    const idx = str.lastIndexOf('\n');
    return idx === -1 ? -1 : idx + 1;
  }

  const qc = quoteChar.charCodeAt(0);
  let inQuote = false;
  let lastSafeEnd = -1;

  for (let i = 0; i < str.length; i++) {
    const code = str.charCodeAt(i);

    if (code === qc) {
      // Check for doubled quote (escaped)
      if (inQuote && i + 1 < str.length && str.charCodeAt(i + 1) === qc) {
        i++; // skip second quote
        continue;
      }
      inQuote = !inQuote;
      continue;
    }

    if (!inQuote && code === 10) { // LF
      lastSafeEnd = i + 1;
    }
  }

  return lastSafeEnd;
}

class CsvParseStream extends Transform {
  constructor(options = {}) {
    super({ readableObjectMode: true });
    this._parser = new CsvParser(options);
    this._buffer = '';
    this._headers = null;
    this._headerEmitted = false;
    this._rowIndex = 0;
    this._maxRows = typeof options.maxRows === 'number' ? options.maxRows : Infinity;
    this._emitHeaders = options.emitHeaders === true;
  }

  _transform(chunk, encoding, callback) {
    try {
      this._buffer += typeof chunk === 'string' ? chunk : chunk.toString('utf8');

      // Strip BOM from the very first chunk
      if (this._rowIndex === 0 && !this._headerEmitted && this._buffer.charCodeAt(0) === 0xfeff) {
        this._buffer = this._buffer.slice(1);
      }

      const safeEnd = findSafeChunkEnd(this._buffer, this._parser.quote);
      if (safeEnd === -1) {
        // No complete row yet — wait for more data
        return callback();
      }

      const toProcess = this._buffer.slice(0, safeEnd);
      this._buffer = this._buffer.slice(safeEnd);

      this._processBlock(toProcess);
      callback();
    } catch (err) {
      callback(err);
    }
  }

  _flush(callback) {
    try {
      if (this._buffer.length > 0) {
        this._processBlock(this._buffer);
        this._buffer = '';
      }
      callback();
    } catch (err) {
      callback(err);
    }
  }

  _processBlock(text) {
    const result = this._parser.parse(text);

    // Capture headers from first parse if we haven't yet
    if (result.headers && !this._headers) {
      this._headers = result.headers;
      if (this._emitHeaders) {
        this.emit('headers', this._headers);
      }
    } else if (result.headers && !this._headerEmitted) {
      this._headers = result.headers;
      this._headerEmitted = true;
      if (this._emitHeaders) {
        this.emit('headers', this._headers);
      }
    }

    // After first block the parser would re-read the header row from subsequent
    // blocks unless we disable header detection — so we clone the parser with
    // header: false and supply the captured columns for subsequent blocks
    if (!this._headerEmitted && this._headers) {
      this._headerEmitted = true;
      // Reconfigure to treat subsequent blocks as data-only
      this._parser = new CsvParser({
        ...this._getParserOptions(),
        header: false,
        columns: null,
      });
    }

    for (const row of result.data) {
      if (this._rowIndex >= this._maxRows) return;

      // Re-apply header mapping for subsequent blocks parsed without header mode
      if (this._headers && !Array.isArray(row)) {
        this.push(row);
      } else if (this._headers && Array.isArray(row)) {
        const obj = Object.create(null);
        for (let i = 0; i < this._headers.length; i++) {
          obj[this._headers[i]] = row[i] !== undefined ? row[i] : undefined;
        }
        this.push(obj);
      } else {
        this.push(row);
      }

      this._rowIndex++;
    }
  }

  _getParserOptions() {
    const p = this._parser;
    return {
      delimiter: p.delimiter,
      quote: p.quote,
      escape: p.escape,
      comment: p.comment,
      header: p.header,
      columns: p.columns,
      skipEmptyLines: p.skipEmptyLines,
      trim: p.trim,
      cast: p.cast,
      castNumbers: p.castNumbers,
      castBooleans: p.castBooleans,
      relax: p.relax,
      schema: p.schema,
    };
  }
}

class CsvStringifyStream extends Transform {
  constructor(options = {}) {
    super({ writableObjectMode: true });
    this._writer = new CsvWriter(options);
    this._firstRow = true;
    this._columns = options.columns || null;
    this._writeHeader = options.header !== false;
    this._bom = options.bom === true;
    this._lineEnding = options.lineEnding || options.newline || '\n';
  }

  _transform(row, encoding, callback) {
    try {
      let line = '';

      if (this._bom && this._firstRow) {
        line += '﻿';
      }

      const isObject = row !== null && typeof row === 'object' && !Array.isArray(row);

      if (this._firstRow && isObject && !this._columns) {
        this._columns = Object.keys(row);
        if (this._writeHeader) {
          line += this._writer._serializeRow(this._columns) + this._lineEnding;
        }
      }

      if (isObject && this._columns) {
        const fields = this._columns.map(c => this._writer._coerce(row[c]));
        line += this._writer._serializeRow(fields) + this._lineEnding;
      } else if (Array.isArray(row)) {
        if (this._firstRow && this._writeHeader && this._columns) {
          line += this._writer._serializeRow(this._columns) + this._lineEnding;
        }
        line += this._writer._serializeRow(row.map(f => this._writer._coerce(f))) + this._lineEnding;
      } else {
        line += this._writer._serializeRow([this._writer._coerce(row)]) + this._lineEnding;
      }

      this._firstRow = false;
      this.push(line);
      callback();
    } catch (err) {
      callback(err);
    }
  }

  _flush(callback) {
    callback();
  }
}

function createParser(options) {
  return new CsvParseStream(options);
}

function createStringifier(options) {
  return new CsvStringifyStream(options);
}

module.exports = {
  CsvParseStream,
  CsvStringifyStream,
  createParser,
  createStringifier,
};

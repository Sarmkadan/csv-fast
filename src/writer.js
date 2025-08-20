// =============================================================================
// Author: Vladyslav Zaiets | https://sarmkadan.com
// CTO & Software Architect
// =============================================================================

'use strict';

const { escapeField } = require('./utils');

class CsvWriter {
  constructor(options = {}) {
    this.delimiter = options.delimiter !== undefined ? String(options.delimiter) : ',';
    this.quote = options.quote !== undefined ? String(options.quote) : '"';
    this.lineEnding = options.lineEnding || options.newline || '\n';
    this.header = options.header !== false;
    this.columns = options.columns || null;
    this.alwaysQuote = options.alwaysQuote === true;
    this.quoteNumbers = options.quoteNumbers === true;
    this.quoteEmpty = options.quoteEmpty === true;
    this.nullValue = options.nullValue !== undefined ? String(options.nullValue) : '';
    this.bom = options.bom === true;
  }

  stringify(data) {
    if (!Array.isArray(data)) throw new TypeError('Data must be an array');
    if (data.length === 0) return '';

    const lines = [];
    const firstRow = data[0];
    const isObjects = firstRow !== null && typeof firstRow === 'object' && !Array.isArray(firstRow);

    let columns = this.columns;

    if (isObjects && !columns) {
      columns = Object.keys(firstRow);
    }

    if (this.header && columns) {
      lines.push(this._serializeRow(columns));
    }

    for (const row of data) {
      if (isObjects && columns) {
        const fields = columns.map(col => this._coerce(row[col]));
        lines.push(this._serializeRow(fields));
      } else if (Array.isArray(row)) {
        lines.push(this._serializeRow(row.map(f => this._coerce(f))));
      } else {
        lines.push(this._serializeRow([this._coerce(row)]));
      }
    }

    const body = lines.join(this.lineEnding);
    return this.bom ? '﻿' + body : body;
  }

  _coerce(val) {
    if (val === null || val === undefined) return this.nullValue;
    if (val instanceof Date) return val.toISOString();
    if (typeof val === 'boolean') return val ? 'true' : 'false';
    if (typeof val === 'number') return String(val);
    if (typeof val === 'object') return JSON.stringify(val);
    return String(val);
  }

  _serializeRow(fields) {
    return fields
      .map(field => {
        const str = typeof field === 'string' ? field : this._coerce(field);
        if (str === '' && !this.quoteEmpty) return str;
        return escapeField(str, this.delimiter, this.quote, this.alwaysQuote);
      })
      .join(this.delimiter);
  }

  // Returns a line-by-line generator for memory-efficient writing
  *generate(data) {
    if (!Array.isArray(data)) throw new TypeError('Data must be an array');
    if (data.length === 0) return;

    const firstRow = data[0];
    const isObjects = firstRow !== null && typeof firstRow === 'object' && !Array.isArray(firstRow);
    let columns = this.columns;

    if (isObjects && !columns) {
      columns = Object.keys(firstRow);
    }

    if (this.header && columns) {
      yield this._serializeRow(columns) + this.lineEnding;
    }

    for (const row of data) {
      let fields;
      if (isObjects && columns) {
        fields = columns.map(col => this._coerce(row[col]));
      } else if (Array.isArray(row)) {
        fields = row.map(f => this._coerce(f));
      } else {
        fields = [this._coerce(row)];
      }
      yield this._serializeRow(fields) + this.lineEnding;
    }
  }
}

function stringify(data, options) {
  return new CsvWriter(options).stringify(data);
}

module.exports = { CsvWriter, stringify };

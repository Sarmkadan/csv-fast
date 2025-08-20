// =============================================================================
// Author: Vladyslav Zaiets | https://sarmkadan.com
// CTO & Software Architect
// =============================================================================

'use strict';

const fs = require('fs');
const path = require('path');

const { CsvParser, CsvParseError, parse: _parse } = require('./src/parser');
const { CsvWriter, stringify: _stringify } = require('./src/writer');
const { CsvParseStream, CsvStringifyStream, createParser, createStringifier } = require('./src/stream');
const { ColumnSchema, buildSchema, VALID_TYPES } = require('./src/types');
const utils = require('./src/utils');

// ---------------------------------------------------------------------------
// Synchronous API
// ---------------------------------------------------------------------------

/**
 * Parse a CSV string or Buffer into an array of objects (or arrays).
 *
 * @param {string|Buffer} input - CSV content
 * @param {object} [options]
 * @param {string}  [options.delimiter=',']       - Field delimiter
 * @param {string}  [options.quote='"']           - Quote character
 * @param {string}  [options.escape='"']          - Escape character (default: same as quote)
 * @param {string}  [options.comment]             - Comment line prefix (e.g. '#')
 * @param {boolean} [options.header=true]         - First row is a header
 * @param {string[]} [options.columns]            - Explicit column names (skips header row)
 * @param {boolean} [options.skipEmptyLines=true] - Ignore empty lines
 * @param {boolean} [options.trim=false]          - Trim whitespace from fields
 * @param {boolean} [options.cast=true]           - Auto-cast values (numbers, booleans, null)
 * @param {boolean} [options.castNumbers=true]    - Cast numeric strings to numbers
 * @param {boolean} [options.castBooleans=true]   - Cast true/false strings to booleans
 * @param {boolean} [options.relax=false]         - Relax strict quote validation
 * @param {number}  [options.maxRows]             - Maximum number of data rows to return
 * @param {object|ColumnSchema} [options.schema]  - Per-column type definitions
 * @returns {{ data: object[]|Array[], headers: string[]|null, rowCount: number }}
 */
function parse(input, options) {
  return _parse(input, options);
}

/**
 * Serialize an array of objects or arrays to a CSV string.
 *
 * @param {object[]|Array[]} data - Rows to serialize
 * @param {object} [options]
 * @param {string}  [options.delimiter=',']     - Field delimiter
 * @param {string}  [options.quote='"']         - Quote character
 * @param {string}  [options.lineEnding='\n']   - Line ending ('\n' or '\r\n')
 * @param {boolean} [options.header=true]       - Emit header row (for object arrays)
 * @param {string[]} [options.columns]          - Column order / subset
 * @param {boolean} [options.alwaysQuote=false] - Quote every field
 * @param {string}  [options.nullValue='']      - Representation for null/undefined
 * @param {boolean} [options.bom=false]         - Prepend UTF-8 BOM
 * @returns {string}
 */
function stringify(data, options) {
  return _stringify(data, options);
}

// ---------------------------------------------------------------------------
// File API
// ---------------------------------------------------------------------------

/**
 * Parse a CSV file synchronously.
 *
 * @param {string} filePath
 * @param {object} [options] - Same as parse()
 * @returns {{ data, headers, rowCount }}
 */
function parseFile(filePath, options) {
  const content = fs.readFileSync(filePath, 'utf8');
  return parse(content, options);
}

/**
 * Write data to a CSV file synchronously.
 *
 * @param {string} filePath
 * @param {object[]|Array[]} data
 * @param {object} [options] - Same as stringify()
 */
function writeFile(filePath, data, options) {
  const content = stringify(data, options);
  fs.writeFileSync(filePath, content, 'utf8');
}

// ---------------------------------------------------------------------------
// Streaming API
// ---------------------------------------------------------------------------

/**
 * Create a streaming CSV parser (Transform stream).
 * Readable side emits parsed row objects.
 *
 * @param {object} [options] - Same parse options, plus:
 * @param {boolean} [options.emitHeaders=false] - Emit 'headers' event with column names
 * @returns {CsvParseStream}
 *
 * @example
 * fs.createReadStream('data.csv')
 *   .pipe(csv.createParser())
 *   .on('data', row => console.log(row))
 *   .on('end', () => console.log('done'))
 */
function createParseStream(options) {
  return createParser(options);
}

/**
 * Create a streaming CSV stringifier (Transform stream).
 * Writable side accepts row objects or arrays; readable side emits CSV strings.
 *
 * @param {object} [options] - Same stringify options
 * @returns {CsvStringifyStream}
 */
function createStringifyStream(options) {
  return createStringifier(options);
}

/**
 * Parse a large CSV file as a stream (Promise-based, loads all rows).
 * For truly large files prefer the pipe API to process row-by-row.
 *
 * @param {string} filePath
 * @param {object} [options]
 * @returns {Promise<{ data, headers, rowCount }>}
 */
function parseFileStream(filePath, options) {
  return new Promise((resolve, reject) => {
    const rows = [];
    let headers = null;
    let rowCount = 0;

    const parser = createParser({ ...options, emitHeaders: true });

    parser.on('headers', h => { headers = h; });
    parser.on('data', row => {
      rows.push(row);
      rowCount++;
    });
    parser.on('end', () => resolve({ data: rows, headers, rowCount }));
    parser.on('error', reject);

    fs.createReadStream(filePath).pipe(parser);
  });
}

/**
 * Write data to a CSV file using a stream (memory-efficient for large datasets).
 *
 * @param {string} filePath
 * @param {object[]|Array[]} data
 * @param {object} [options]
 * @returns {Promise<void>}
 */
function writeFileStream(filePath, data, options) {
  return new Promise((resolve, reject) => {
    const stringifier = createStringifier(options);
    const out = fs.createWriteStream(filePath, { encoding: 'utf8' });

    stringifier.on('error', reject);
    out.on('error', reject);
    out.on('finish', resolve);

    stringifier.pipe(out);

    for (const row of data) {
      stringifier.write(row);
    }
    stringifier.end();
  });
}

// ---------------------------------------------------------------------------
// Utility helpers
// ---------------------------------------------------------------------------

/**
 * Infer column types from a sample of parsed rows.
 * Returns a schema object suitable for passing as options.schema.
 *
 * @param {object[]|Array[]} rows  - Sample rows (10–100 recommended)
 * @param {string[]} [headers]     - Column names (required for object rows)
 * @returns {object}               - { colName: 'string'|'number'|'boolean'|'date' }
 */
function inferSchema(rows, headers) {
  if (!rows || rows.length === 0) return {};

  const isArrayRows = Array.isArray(rows[0]);
  const cols = headers || (isArrayRows ? null : Object.keys(rows[0]));
  if (!cols) return {};

  const schema = {};

  for (const col of cols) {
    const values = rows
      .map(r => (isArrayRows ? r[cols.indexOf(col)] : r[col]))
      .filter(v => v !== null && v !== undefined && v !== '');

    if (values.length === 0) {
      schema[col] = 'string';
      continue;
    }

    const allBoolean = values.every(v => utils.isBoolean(String(v)));
    if (allBoolean) { schema[col] = 'boolean'; continue; }

    const allNumber = values.every(v => utils.isNumeric(String(v)));
    if (allNumber) { schema[col] = 'number'; continue; }

    const allDate = values.every(v => {
      const d = new Date(String(v));
      return !Number.isNaN(d.getTime());
    });
    if (allDate) { schema[col] = 'date'; continue; }

    schema[col] = 'string';
  }

  return schema;
}

/**
 * Convert the delimiter short-hand to its actual character.
 * Accepts 'tab', 'pipe', 'semicolon', 'colon', 'space' or a literal character.
 *
 * @param {string} name
 * @returns {string}
 */
function resolveDelimiter(name) {
  const map = {
    tab: '\t',
    pipe: '|',
    semicolon: ';',
    colon: ':',
    space: ' ',
    comma: ',',
  };
  return map[name.toLowerCase()] || name;
}

/**
 * Quick TSV (tab-separated) parse helper.
 *
 * @param {string|Buffer} input
 * @param {object} [options]
 * @returns {{ data, headers, rowCount }}
 */
function parseTSV(input, options) {
  return parse(input, { ...options, delimiter: '\t' });
}

/**
 * Quick TSV stringify helper.
 *
 * @param {object[]|Array[]} data
 * @param {object} [options]
 * @returns {string}
 */
function stringifyTSV(data, options) {
  return stringify(data, { ...options, delimiter: '\t' });
}

/**
 * Count rows in a CSV string without fully parsing it.
 * Significantly faster than parse() for row-count-only use cases.
 *
 * @param {string|Buffer} input
 * @param {object} [options]
 * @param {boolean} [options.header=true]
 * @param {string}  [options.quote='"']
 * @returns {number}
 */
function countRows(input, options = {}) {
  if (Buffer.isBuffer(input)) input = input.toString('utf8');
  input = utils.stripBOM(input);

  const quote = options.quote !== undefined ? options.quote : '"';
  const qc = quote ? quote.charCodeAt(0) : -1;
  const hasHeader = options.header !== false;

  let count = 0;
  let inQuote = false;
  let lastCharWasCR = false;

  for (let i = 0; i < input.length; i++) {
    const code = input.charCodeAt(i);

    if (qc !== -1 && code === qc) {
      if (inQuote && i + 1 < input.length && input.charCodeAt(i + 1) === qc) {
        i++; // doubled quote
        continue;
      }
      inQuote = !inQuote;
      continue;
    }

    if (!inQuote) {
      if (code === 10) { // LF
        if (!lastCharWasCR) count++;
        lastCharWasCR = false;
        continue;
      }
      if (code === 13) { // CR
        count++;
        lastCharWasCR = true;
        continue;
      }
    }

    lastCharWasCR = false;
  }

  // Last line without trailing newline
  if (input.length > 0 && input.charCodeAt(input.length - 1) !== 10 && input.charCodeAt(input.length - 1) !== 13) {
    count++;
  }

  return hasHeader ? Math.max(0, count - 1) : count;
}

// ---------------------------------------------------------------------------
// Exports
// ---------------------------------------------------------------------------

module.exports = {
  // Synchronous
  parse,
  stringify,

  // File helpers
  parseFile,
  writeFile,

  // Async file helpers (streaming internally)
  parseFileStream,
  writeFileStream,

  // Streaming (Transform streams)
  createParseStream,
  createStringifyStream,
  createParser: createParseStream,
  createStringifier: createStringifyStream,

  // TSV shortcuts
  parseTSV,
  stringifyTSV,

  // Utilities
  inferSchema,
  resolveDelimiter,
  countRows,

  // Classes (advanced use)
  CsvParser,
  CsvWriter,
  CsvParseStream,
  CsvStringifyStream,
  ColumnSchema,

  // Constants / helpers
  VALID_TYPES,
  CsvParseError,
};

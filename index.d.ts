// =============================================================================
// Author: Vladyslav Zaiets | https://sarmkadan.com
// CTO & Software Architect
// =============================================================================

/// <reference types="node" />

import { Transform } from 'stream';

// ---------------------------------------------------------------------------
// Type definitions
// ---------------------------------------------------------------------------

export type ColumnType = 'string' | 'number' | 'integer' | 'boolean' | 'date' | 'null' | 'auto';

export type SchemaDefinition = Record<string | number, ColumnType>;

export declare class ColumnSchema {
  constructor(definitions?: SchemaDefinition);
  set(name: string | number, type: ColumnType): this;
  setDefault(type: ColumnType): this;
  getType(columnName: string | undefined, columnIndex: number | undefined): ColumnType;
}

export declare class CsvParseError extends Error {
  name: 'CsvParseError';
  line: number;
  column: number;
}

// ---------------------------------------------------------------------------
// Parse options
// ---------------------------------------------------------------------------

export interface ParseOptions {
  /** Field delimiter. Default: ',' */
  delimiter?: string;
  /** Quote character. Default: '"' */
  quote?: string;
  /** Escape character. Default: same as quote */
  escape?: string;
  /** Comment line prefix (e.g. '#'). Lines starting with this are skipped. */
  comment?: string;
  /** First row is treated as a header row. Default: true */
  header?: boolean;
  /** Provide explicit column names (skips header detection). */
  columns?: string[] | ((headers: string[]) => string[]);
  /** Skip lines that are empty or contain only whitespace. Default: true */
  skipEmptyLines?: boolean;
  /** Trim leading/trailing whitespace from each field. Default: false */
  trim?: boolean;
  /** Auto-cast field values (numbers, booleans, null). Default: true */
  cast?: boolean;
  /** Cast numeric strings to numbers. Default: true */
  castNumbers?: boolean;
  /** Cast true/false/yes/no strings to booleans. Default: true */
  castBooleans?: boolean;
  /** Allow characters after a closing quote (relaxed RFC 4180). Default: false */
  relax?: boolean;
  /** Stop after this many data rows. */
  maxRows?: number;
  /** Per-column type schema for explicit casting. */
  schema?: SchemaDefinition | ColumnSchema;
}

export interface ParseResult<T = Record<string, unknown>> {
  data: T[];
  headers: string[] | null;
  rowCount: number;
}

// ---------------------------------------------------------------------------
// Stringify options
// ---------------------------------------------------------------------------

export interface StringifyOptions {
  /** Field delimiter. Default: ',' */
  delimiter?: string;
  /** Quote character. Default: '"' */
  quote?: string;
  /** Line ending. Default: '\n' */
  lineEnding?: '\n' | '\r\n';
  /** Emit a header row from object keys. Default: true */
  header?: boolean;
  /** Explicit column list / ordering for object arrays. */
  columns?: string[];
  /** Quote every field, even if not required. Default: false */
  alwaysQuote?: boolean;
  /** Representation for null/undefined. Default: '' */
  nullValue?: string;
  /** Prepend a UTF-8 BOM character. Default: false */
  bom?: boolean;
}

// ---------------------------------------------------------------------------
// Stream options
// ---------------------------------------------------------------------------

export interface ParseStreamOptions extends ParseOptions {
  /** Emit a 'headers' event when the header row is parsed. Default: false */
  emitHeaders?: boolean;
}

export interface StringifyStreamOptions extends StringifyOptions {}

// ---------------------------------------------------------------------------
// Classes
// ---------------------------------------------------------------------------

export declare class CsvParser {
  constructor(options?: ParseOptions);
  parse(input: string | Buffer): ParseResult;
}

export declare class CsvWriter {
  constructor(options?: StringifyOptions);
  stringify(data: object[] | unknown[][]): string;
  generate(data: object[] | unknown[][]): Generator<string>;
}

export declare class CsvParseStream extends Transform {
  constructor(options?: ParseStreamOptions);
  on(event: 'headers', listener: (headers: string[]) => void): this;
  on(event: 'data', listener: (row: Record<string, unknown>) => void): this;
  on(event: 'end', listener: () => void): this;
  on(event: 'error', listener: (err: Error) => void): this;
  on(event: string, listener: (...args: unknown[]) => void): this;
}

export declare class CsvStringifyStream extends Transform {
  constructor(options?: StringifyStreamOptions);
}

// ---------------------------------------------------------------------------
// Synchronous functions
// ---------------------------------------------------------------------------

/**
 * Parse a CSV string or Buffer into an array of rows.
 */
export declare function parse<T = Record<string, unknown>>(
  input: string | Buffer,
  options?: ParseOptions
): ParseResult<T>;

/**
 * Serialize an array of objects or arrays to a CSV string.
 */
export declare function stringify(
  data: object[] | unknown[][],
  options?: StringifyOptions
): string;

// ---------------------------------------------------------------------------
// File helpers
// ---------------------------------------------------------------------------

export declare function parseFile<T = Record<string, unknown>>(
  filePath: string,
  options?: ParseOptions
): ParseResult<T>;

export declare function writeFile(
  filePath: string,
  data: object[] | unknown[][],
  options?: StringifyOptions
): void;

export declare function parseFileStream<T = Record<string, unknown>>(
  filePath: string,
  options?: ParseOptions
): Promise<ParseResult<T>>;

export declare function writeFileStream(
  filePath: string,
  data: object[] | unknown[][],
  options?: StringifyOptions
): Promise<void>;

// ---------------------------------------------------------------------------
// Streaming factories
// ---------------------------------------------------------------------------

export declare function createParseStream(options?: ParseStreamOptions): CsvParseStream;
export declare function createStringifyStream(options?: StringifyStreamOptions): CsvStringifyStream;

/** Alias for createParseStream */
export declare function createParser(options?: ParseStreamOptions): CsvParseStream;
/** Alias for createStringifyStream */
export declare function createStringifier(options?: StringifyStreamOptions): CsvStringifyStream;

// ---------------------------------------------------------------------------
// Utilities
// ---------------------------------------------------------------------------

export declare function parseTSV<T = Record<string, unknown>>(
  input: string | Buffer,
  options?: Omit<ParseOptions, 'delimiter'>
): ParseResult<T>;

export declare function stringifyTSV(
  data: object[] | unknown[][],
  options?: Omit<StringifyOptions, 'delimiter'>
): string;

export declare function inferSchema(
  rows: object[] | unknown[][],
  headers?: string[]
): SchemaDefinition;

export declare function resolveDelimiter(
  name: 'tab' | 'pipe' | 'semicolon' | 'colon' | 'space' | 'comma' | string
): string;

export declare function countRows(
  input: string | Buffer,
  options?: { header?: boolean; quote?: string }
): number;

export declare const VALID_TYPES: ColumnType[];

// =============================================================================
// Author: Vladyslav Zaiets | https://sarmkadan.com
// CTO & Software Architect
// =============================================================================

'use strict';

// '1'/'0' intentionally excluded — numeric strings are cast as numbers, not booleans
const TRUE_VALUES = new Set(['true', 'yes', 'on']);
const FALSE_VALUES = new Set(['false', 'no', 'off']);
const NULL_VALUES = new Set(['', 'null', 'nil', 'n/a', 'na', 'none']);

function stripBOM(str) {
  return str.charCodeAt(0) === 0xfeff ? str.slice(1) : str;
}

function detectLineEnding(str) {
  const crIdx = str.indexOf('\r');
  if (crIdx === -1) return '\n';
  if (str[crIdx + 1] === '\n') return '\r\n';
  return '\r';
}

function isNumeric(str) {
  if (str.length === 0) return false;
  const n = Number(str);
  return !Number.isNaN(n);
}

function isBoolean(str) {
  const lower = str.toLowerCase();
  return TRUE_VALUES.has(lower) || FALSE_VALUES.has(lower);
}

function toBoolean(str) {
  return TRUE_VALUES.has(str.toLowerCase());
}

function isNullLike(str, customNullValues) {
  if (customNullValues) {
    return customNullValues.has(str) || customNullValues.has(str.toLowerCase());
  }
  return NULL_VALUES.has(str.toLowerCase());
}

function castAuto(str, options) {
  const nullVals = options && options.nullValues ? options.nullValues : null;

  if (str === '' || isNullLike(str, nullVals)) return null;

  // Numbers take priority so that '1'/'0' are not misread as booleans
  if (options && options.castNumbers !== false && isNumeric(str)) {
    return Number(str);
  }

  if (options && options.castBooleans !== false && isBoolean(str)) {
    return toBoolean(str);
  }

  return str;
}

function castToType(str, type) {
  switch (type) {
    case 'string':
      return str;
    case 'number': {
      const n = Number(str);
      return Number.isNaN(n) ? str : n;
    }
    case 'integer': {
      const n = parseInt(str, 10);
      return Number.isNaN(n) ? str : n;
    }
    case 'boolean':
      return isBoolean(str) ? toBoolean(str) : str;
    case 'date': {
      const d = new Date(str);
      return Number.isNaN(d.getTime()) ? str : d;
    }
    case 'null':
      return str === '' ? null : str;
    default:
      return str;
  }
}

const SPECIAL_REGEX_CHARS = /[.*+?^${}()|[\]\\]/g;

function escapeRegex(str) {
  return str.replace(SPECIAL_REGEX_CHARS, '\\$&');
}

function needsQuoting(str, delimiter) {
  if (str.includes(delimiter)) return true;
  if (str.includes('"')) return true;
  if (str.includes('\n') || str.includes('\r')) return true;
  return false;
}

function escapeField(str, delimiter, quote, alwaysQuote) {
  const needs = alwaysQuote || needsQuoting(str, delimiter);
  if (!needs) return str;
  const escaped = str.replace(new RegExp(escapeRegex(quote), 'g'), quote + quote);
  return quote + escaped + quote;
}

module.exports = {
  stripBOM,
  detectLineEnding,
  isNumeric,
  isBoolean,
  toBoolean,
  isNullLike,
  castAuto,
  castToType,
  needsQuoting,
  escapeField,
  escapeRegex,
  TRUE_VALUES,
  FALSE_VALUES,
  NULL_VALUES,
};

// =============================================================================
// Author: Vladyslav Zaiets | https://sarmkadan.com
// CTO & Software Architect
// =============================================================================

'use strict';

const VALID_TYPES = ['string', 'number', 'integer', 'boolean', 'date', 'null', 'auto'];
const VALID_TYPES_SET = new Set(VALID_TYPES);

class ColumnSchema {
  constructor(definitions) {
    this._byName = Object.create(null);
    this._byIndex = Object.create(null);
    this._default = 'auto';

    if (definitions && typeof definitions === 'object') {
      for (const [key, type] of Object.entries(definitions)) {
        this._validateType(type, key);
        if (typeof key === 'number' || /^\d+$/.test(key)) {
          this._byIndex[parseInt(key, 10)] = type;
        } else {
          this._byName[key] = type;
        }
      }
    }
  }

  _validateType(type, key) {
    if (!VALID_TYPES_SET.has(type)) {
      throw new TypeError(
        `Invalid column type '${type}' for '${key}'. Valid types: ${VALID_TYPES.join(', ')}`
      );
    }
  }

  set(name, type) {
    this._validateType(type, name);
    if (typeof name === 'number') {
      this._byIndex[name] = type;
    } else {
      this._byName[name] = type;
    }
    return this;
  }

  setDefault(type) {
    this._validateType(type, 'default');
    this._default = type;
    return this;
  }

  getType(columnName, columnIndex) {
    if (columnName !== undefined && this._byName[columnName] !== undefined) {
      return this._byName[columnName];
    }
    if (columnIndex !== undefined && this._byIndex[columnIndex] !== undefined) {
      return this._byIndex[columnIndex];
    }
    return this._default;
  }
}

function buildSchema(definitions) {
  if (!definitions) return null;
  if (definitions instanceof ColumnSchema) return definitions;
  if (typeof definitions === 'object') return new ColumnSchema(definitions);
  return null;
}

module.exports = { ColumnSchema, buildSchema, VALID_TYPES, VALID_TYPES_SET };

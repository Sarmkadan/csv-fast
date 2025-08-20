# @sarmkadan/csv-fast

High-performance CSV parser and writer — streaming, typed columns, large files, custom delimiters.

- Zero dependencies
- RFC 4180 compliant
- Streaming support (Node.js Transform streams)
- Auto type casting (numbers, booleans, null, dates)
- Per-column schemas
- Custom delimiters (TSV, pipe-delimited, semicolon, etc.)
- TypeScript definitions included
- Node.js ≥ 14

## Installation

```bash
npm install @sarmkadan/csv-fast
```

## Quick Start

```js
const csv = require('@sarmkadan/csv-fast');

// Parse a CSV string
const { data, headers } = csv.parse(`name,age,active
Alice,30,true
Bob,25,false`);

console.log(data);
// [
//   { name: 'Alice', age: 30, active: true },
//   { name: 'Bob',   age: 25, active: false }
// ]

// Serialize back to CSV
const out = csv.stringify(data);
console.log(out);
// name,age,active
// Alice,30,true
// Bob,25,false
```

## API Reference

### `parse(input, [options])` → `{ data, headers, rowCount }`

Parses a CSV string or Buffer synchronously.

```js
const { data, headers, rowCount } = csv.parse(input, {
  delimiter: ',',       // field separator (default ',')
  quote: '"',           // quote character (default '"')
  escape: '"',          // escape character (default same as quote)
  comment: '#',         // skip lines starting with this prefix
  header: true,         // first row = headers (default true)
  columns: ['a','b'],   // explicit column names (skips header row)
  skipEmptyLines: true, // skip blank lines (default true)
  trim: false,          // trim whitespace (default false)
  cast: true,           // auto-cast values (default true)
  castNumbers: true,    // cast numeric strings (default true)
  castBooleans: true,   // cast true/false strings (default true)
  relax: false,         // relax strict quote validation
  maxRows: 1000,        // limit number of rows returned
  schema: {             // per-column type overrides
    age: 'number',
    dob: 'date',
    flag: 'boolean',
  },
});
```

### `stringify(data, [options])` → `string`

Serializes an array of objects or arrays to CSV.

```js
const csv_string = csv.stringify(rows, {
  delimiter: ',',       // field separator (default ',')
  quote: '"',           // quote character (default '"')
  lineEnding: '\n',     // '\n' or '\r\n' (default '\n')
  header: true,         // emit header row for object arrays (default true)
  columns: ['id','name'], // column subset / ordering
  alwaysQuote: false,   // quote every field (default false)
  nullValue: '',        // null/undefined representation (default '')
  bom: false,           // prepend UTF-8 BOM (default false)
});
```

### `parseFile(filePath, [options])` → `{ data, headers, rowCount }`

Reads and parses a CSV file synchronously.

```js
const { data } = csv.parseFile('./products.csv');
```

### `writeFile(filePath, data, [options])`

Writes an array to a CSV file synchronously.

```js
csv.writeFile('./output.csv', data, { lineEnding: '\r\n' });
```

### `parseFileStream(filePath, [options])` → `Promise<{ data, headers, rowCount }>`

Streams and parses a file asynchronously (memory-efficient).

```js
const { data } = await csv.parseFileStream('./large.csv', { cast: false });
```

### `writeFileStream(filePath, data, [options])` → `Promise<void>`

Writes to a file using a stream.

```js
await csv.writeFileStream('./output.csv', bigArray);
```

### Streaming with Pipes

```js
const { createReadStream, createWriteStream } = require('fs');

// Parse a large file row by row
createReadStream('./million-rows.csv')
  .pipe(csv.createParseStream({ cast: false }))
  .on('data', row => process.stdout.write(JSON.stringify(row) + '\n'))
  .on('end', () => console.log('Done'));
```

```js
// Transform CSV on the fly
const parser     = csv.createParseStream();
const stringifier = csv.createStringifyStream({ delimiter: '\t' });

createReadStream('./input.csv')
  .pipe(parser)
  .pipe(stringifier)
  .pipe(createWriteStream('./output.tsv'));
```

### `parseTSV(input, [options])` / `stringifyTSV(data, [options])`

Convenience wrappers that set `delimiter: '\t'`.

```js
const { data } = csv.parseTSV('name\tage\nAlice\t30');
```

### `inferSchema(rows, [headers])` → `SchemaDefinition`

Inspect a sample of rows and guess column types.

```js
const { data, headers } = csv.parse(sample, { cast: false });
const schema = csv.inferSchema(data, headers);
// { id: 'number', name: 'string', active: 'boolean', dob: 'date' }

const fullResult = csv.parse(fullFile, { cast: true, schema });
```

### `countRows(input, [options])` → `number`

Count data rows without fully parsing. Much faster than `parse()` when you only need the count.

```js
const n = csv.countRows(bigCsvString);
console.log(`${n} data rows`);
```

### `resolveDelimiter(name)` → `string`

Convert a named delimiter to its character.

```js
csv.resolveDelimiter('tab');       // '\t'
csv.resolveDelimiter('pipe');      // '|'
csv.resolveDelimiter('semicolon'); // ';'
```

### `ColumnSchema`

Fine-grained per-column type configuration.

```js
const { ColumnSchema } = require('@sarmkadan/csv-fast');

const schema = new ColumnSchema({ name: 'string', price: 'number' })
  .set('created_at', 'date')
  .setDefault('string');

const { data } = csv.parse(input, { schema });
```

## Examples

### Parse with explicit schema

```js
const { data } = csv.parse(csvString, {
  schema: {
    id:         'integer',
    price:      'number',
    in_stock:   'boolean',
    created_at: 'date',
    notes:      'string',
  },
});
```

### Pipe a large CSV into a database

```js
const { createReadStream } = require('fs');

createReadStream('./transactions.csv')
  .pipe(csv.createParseStream({ cast: true }))
  .on('data', async row => {
    await db.insert(row); // your DB write here
  })
  .on('end', () => console.log('Import complete'));
```

### Export from a query to CSV

```js
const rows = await db.query('SELECT * FROM users');
csv.writeFile('./users.csv', rows, {
  lineEnding: '\r\n',
  bom: true, // Windows Excel compatibility
});
```

### Parse semicolon-delimited European CSV

```js
const { data } = csv.parse(content, { delimiter: ';', cast: false });
```

### Handle quoted fields with embedded newlines

```js
const input = `id,notes\n1,"Line one\nLine two"\n2,normal`;
const { data } = csv.parse(input);
// data[0].notes === 'Line one\nLine two'
```

### Using emitHeaders in a stream

```js
const parser = csv.createParseStream({ emitHeaders: true });
parser.on('headers', headers => console.log('Columns:', headers));
parser.on('data', row => console.log(row));

fs.createReadStream('./file.csv').pipe(parser);
```

## License

MIT © [Vladyslav Zaiets](https://sarmkadan.com)

# @ladamczyk/qoq-oxfmt — Agent Context

oxfmt configuration template for QoQ projects.

## Usage

Reference it in `oxfmt.config.ts`:

```ts
import config from '@ladamczyk/qoq-oxfmt';

export default config;
```

With `"type": "commonjs"` in `package.json`, `import` syntax fails to load there:

```ts
const config = require('@ladamczyk/qoq-oxfmt');

module.exports = config;
```

## Config

```json
{
  "trailingComma": "es5",
  "printWidth": 100,
  "singleQuote": true,
  "sortPackageJson": false,
  "sortImports": false
}
```

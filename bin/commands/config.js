'use strict';
const config = require('../../lib/config');

module.exports = ({ cmd, out, cwdOf }) => {
  cmd('config show', 'Print the effective (defaults-merged) config as JSON', (args, flags) => {
    const loaded = config.load(cwdOf(flags));
    if (!loaded) throw new Error('not initialized — run /sir:init');
    out({ root: loaded.root, config: loaded.config });
  });
  cmd('config get', 'Print one dotted key, e.g. checks.test', (args, flags) => {
    const loaded = config.load(cwdOf(flags));
    if (!loaded) throw new Error('not initialized — run /sir:init');
    const v = config.get(loaded.config, args[0] || '');
    out(v === undefined ? { error: `no key ${args[0]}` } : { key: args[0], value: v });
    return v === undefined ? 1 : 0;
  });
  cmd('config validate', 'Validate .sir/config.yaml against the schema', (args, flags) => {
    const loaded = config.load(cwdOf(flags), { strict: false });
    if (!loaded) throw new Error('not initialized — run /sir:init');
    out({ file: loaded.file, ok: loaded.errors.length === 0, errors: loaded.errors });
    return loaded.errors.length ? 1 : 0;
  });
};

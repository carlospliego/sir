'use strict';
// Glob → RegExp. `**` spans directories, `*` and `?` stay within one segment, `{a,b}` alternates.
const cache = new Map();

function toRegExp(glob) {
  if (cache.has(glob)) return cache.get(glob);
  let re = '';
  for (let i = 0; i < glob.length; i++) {
    const c = glob[i];
    if (c === '*') {
      if (glob[i + 1] === '*') {
        const slash = glob[i + 2] === '/';
        re += slash ? '(?:.*/)?' : '.*';
        i += slash ? 2 : 1;
      } else re += '[^/]*';
    } else if (c === '?') re += '[^/]';
    else if (c === '{') {
      const end = glob.indexOf('}', i);
      if (end < 0) { re += '\\{'; continue; }
      re += '(?:' + glob.slice(i + 1, end).split(',').map(escape).join('|') + ')';
      i = end;
    } else re += escape(c);
  }
  const rx = new RegExp(`^${re}$`);
  cache.set(glob, rx);
  return rx;
}

function escape(s) { return s.replace(/[.+^${}()|[\]\\]/g, '\\$&'); }

// Match a repo-relative POSIX path. A pattern without "/" matches the basename at any depth.
function match(glob, relPath) {
  const p = relPath.replace(/\\/g, '/').replace(/^\.\//, '');
  if (!glob.includes('/')) return toRegExp(glob).test(p.split('/').pop()) || toRegExp(glob).test(p);
  return toRegExp(glob.replace(/^\.\//, '')).test(p);
}

module.exports = { toRegExp, match };

'use strict';
// Split a list into pages of `pageSize`; the last page may be shorter. Never modifies `items`.
function* pages(items, pageSize) {
  if (!Number.isInteger(pageSize) || pageSize < 1) throw new RangeError(`pages: pageSize must be an integer >= 1, got ${pageSize}`);
  for (let i = 0; i < items.length; i += pageSize) yield items.slice(i, i + pageSize);
}

module.exports = { pages };

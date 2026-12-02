/**
 * The plugin's locale namespace.
 *
 * Kept in its own module, free of JSON imports, so plain Node can import the
 * modules that need it (the browser bundle and the tests load locale files
 * differently).
 */
export const NS = 'zoteroReader';

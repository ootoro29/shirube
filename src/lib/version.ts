import pkg from '../../package.json';

/** Application Semantic Version (MAJOR.MINOR.PATCH) */
export const SHIRUBE_APP_VERSION: string = pkg.version;

/**
 * Document & export folder schema version.
 * Increment whenever breaking structural changes are made to ShirubeDocument or deck.md format.
 */
export const SHIRUBE_SCHEMA_VERSION = 1;

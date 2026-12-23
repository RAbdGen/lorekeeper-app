export type DataErrorCode =
  | 'not_found'
  | 'invalid_input'
  | 'srd_read_only'
  | 'spell_in_use'
  /** A custom origin still used by a character (or the parent of another custom origin). */
  | 'origin_in_use'
  /** A custom class still used by a character, a spell or a subclass. */
  | 'class_in_use'
  | 'no_slot_available'
  /** A class resource (Ki, Rage, Lay on Hands…) has less left than asked. */
  | 'no_resource_available'
  | 'schema_too_new'
  | 'migration_failed';

export class DataError extends Error {
  readonly code: DataErrorCode;

  constructor(code: DataErrorCode, message: string) {
    super(message);
    this.name = 'DataError';
    this.code = code;
  }
}

export function invalid(message: string): DataError {
  return new DataError('invalid_input', message);
}

export function notFound(what: string, id: number | string): DataError {
  return new DataError('not_found', `${what} not found: ${id}`);
}

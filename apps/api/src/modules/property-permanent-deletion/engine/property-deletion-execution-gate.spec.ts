import { assertPropertyDeletionExecutionReleased } from './property-deletion-execution-gate';
import { PropertyDeletionBlocked } from './property-deletion-engine.types';

describe('E2 immutable execution barrier', () => {
  it('always denies; capability/environment cannot release E3', () => {
    const previous = process.env.PROPERTY_PERMANENT_DELETE_ENABLED;
    process.env.PROPERTY_PERMANENT_DELETE_ENABLED = 'true';
    try {
      expect(assertPropertyDeletionExecutionReleased).toThrow(
        PropertyDeletionBlocked,
      );
    } finally {
      if (previous === undefined)
        delete process.env.PROPERTY_PERMANENT_DELETE_ENABLED;
      else process.env.PROPERTY_PERMANENT_DELETE_ENABLED = previous;
    }
  });
});

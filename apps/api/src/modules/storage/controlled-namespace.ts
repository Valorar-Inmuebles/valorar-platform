/** Legacy producers may not overwrite or clean up the controlled upload namespace. */
export function assertLegacyStorageKey(key: string): void {
  if (key.startsWith('owned-v1/'))
    throw new Error('CONTROLLED_STORAGE_NAMESPACE');
}

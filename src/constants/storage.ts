import AsyncStorage from '@react-native-async-storage/async-storage';

export const STORAGE_KEY = 'penguin_pad_configs';
/** New chain-model storage key. */
export const FX_CHAIN_STORAGE_KEY = 'penguin_fx_chain';
/** @deprecated Legacy flat FX key — read-only for migration. */
export const FX_STORAGE_KEY = 'penguin_master_fx';
const LEGACY_STORAGE_KEY = 'sp404_pad_configs';

export async function migratePadConfigsStorage(): Promise<void> {
  const current = await AsyncStorage.getItem(STORAGE_KEY);
  if (current) return;

  const legacy = await AsyncStorage.getItem(LEGACY_STORAGE_KEY);
  if (!legacy) return;

  await AsyncStorage.setItem(STORAGE_KEY, legacy);
  await AsyncStorage.removeItem(LEGACY_STORAGE_KEY);
}

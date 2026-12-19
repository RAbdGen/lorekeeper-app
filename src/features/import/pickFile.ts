import * as DocumentPicker from 'expo-document-picker';
import { File } from 'expo-file-system';
import { EncodingType, readAsStringAsync } from 'expo-file-system/legacy';

import { decodeBase64 } from './base64';

import { importMimeTypes } from './sources';

/** A sheet is a few hundred KB; anything much bigger is not one. */
export const MAX_IMPORT_BYTES = 12 * 1024 * 1024;

export interface PickedFile {
  uri: string;
  name: string;
  size: number | null;
}

export class FileReadError extends Error {
  code: 'tooLarge' | 'readFailed' | 'pickFailed';
  /** Size in MB, for `tooLarge`. */
  mb: number;
  constructor(code: FileReadError['code'], message: string, mb = 0) {
    super(message);
    this.name = 'FileReadError';
    this.code = code;
    this.mb = mb;
  }
}

/**
 * Opens the system file picker. We keep the provider's `content://` URI
 * (`copyToCacheDirectory: false`): Expo Go only lets an app read its own scoped
 * directories, and the picker's cache copy (`cache/DocumentPicker/…`) is outside
 * them ("Missing 'READ' permission" / "isn't readable"), whereas expo-file-system
 * grants READ on `content://` URIs (FileSystemLegacyModule.permissionsForUri).
 * The URI is read right away, while the picker's read grant is still valid.
 * Returns null when the user cancels.
 */
export async function pickImportFile(types: string[] = importMimeTypes()): Promise<PickedFile | null> {
  let result: DocumentPicker.DocumentPickerResult;
  try {
    result = await DocumentPicker.getDocumentAsync({
      type: types,
      copyToCacheDirectory: false,
      multiple: false,
    });
  } catch (e) {
    throw new FileReadError('pickFailed', e instanceof Error ? e.message : String(e));
  }
  if (result.canceled || result.assets.length === 0) return null;
  const asset = result.assets[0];
  return { uri: asset.uri, name: asset.name, size: asset.size ?? null };
}

/** Reads the whole picked file. Refuses a file that is too big before reading it. */
export async function readFileBytes(
  file: Pick<PickedFile, 'uri' | 'size'>,
  maxBytes = MAX_IMPORT_BYTES,
): Promise<Uint8Array> {
  if (file.size !== null && file.size > maxBytes) {
    throw new FileReadError('tooLarge', 'File too large', Math.round(file.size / 1024 / 1024));
  }
  try {
    const bytes = await readWithFallback(file.uri);
    if (bytes.length > maxBytes) {
      throw new FileReadError('tooLarge', 'File too large', Math.round(bytes.length / 1024 / 1024));
    }
    return bytes;
  } catch (e) {
    if (e instanceof FileReadError) throw e;
    throw new FileReadError('readFailed', e instanceof Error ? e.message : String(e));
  }
}

/**
 * Reads a picked file. `content://` URIs go through the legacy API first (it
 * opens them with the ContentResolver and grants READ on them); other URIs try
 * the new `File` API first. Each falls back to the other, and both errors are
 * reported if neither can read the file.
 */
async function readWithFallback(uri: string): Promise<Uint8Array> {
  const viaFile = async () => new Uint8Array(await new File(uri).arrayBuffer());
  const viaLegacy = async () => decodeBase64(await readAsStringAsync(uri, { encoding: EncodingType.Base64 }));
  const [first, second] = uri.startsWith('content://') ? [viaLegacy, viaFile] : [viaFile, viaLegacy];
  try {
    return await first();
  } catch (firstError) {
    try {
      return await second();
    } catch (secondError) {
      const msg = (e: unknown) => (e instanceof Error ? e.message : String(e));
      throw new Error(`${msg(firstError)} | fallback: ${msg(secondError)}`);
    }
  }
}

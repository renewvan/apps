import { File, Paths } from 'expo-file-system'
import * as MediaLibrary from 'expo-media-library'
import { frigateClipPath, frigateEventPath } from '@renewvan/core/camera'

/** Deletes a Detection (its clip and snapshot) from Frigate through the hub; Frigate answers 200. */
export async function deleteDetection(origin: string, id: string): Promise<void> {
  const res = await fetch(`${origin}${frigateEventPath(id)}`, {
    method: 'DELETE',
    credentials: 'include',
  })
  // A 404 means it is already gone, which is what was asked for.
  if (!res.ok && res.status !== 404) throw new Error(`Frigate answered ${res.status}`)
}

export type SaveResult = 'saved' | 'denied'

/**
 * Downloads a Detection's clip with the hub session and saves it to the phone's video library.
 * The temporary copy in the cache is removed either way.
 */
export async function saveDetectionClip(
  origin: string,
  headers: Record<string, string>,
  id: string,
): Promise<SaveResult> {
  const permission = await MediaLibrary.requestPermissionsAsync(true, ['video'])
  if (permission.status !== 'granted') return 'denied'
  const target = new File(Paths.cache, `renewvan-detection-${id.replace(/[^\w.-]/g, '_')}.mp4`)
  try {
    const file = await File.downloadFileAsync(`${origin}${frigateClipPath(id)}`, target, {
      headers,
      idempotent: true,
    })
    await MediaLibrary.Asset.create(file.uri)
    return 'saved'
  } finally {
    if (target.exists) target.delete()
  }
}

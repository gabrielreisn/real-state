import { useEffect, useRef, useState, type DragEvent } from 'react';
import { Button, Card, Flex, Stack, Text } from '@sanity/ui';
import { UploadIcon } from '@sanity/icons/Upload';
import { getPublishedId, insert, setIfMissing, useClient, useDocumentOperation, useFormValue, type ArrayOfObjectsInputProps } from 'sanity';
import { coverFromGallery, type Cover, type GalleryPhoto } from '../lib/gallery-cover';
import { captureVideoPoster } from '../lib/video-poster';
import { STUDIO_API_VERSION } from '../lib/property-code';
import { generatedDescription } from './AutoImageDescriptionInput';

const VIDEO_TYPES = ['video/mp4', 'video/webm'];
const ACCEPT = `image/*,${VIDEO_TYPES.join(',')}`;
/** Files uploading at once: fast enough for a few dozen photos without flooding the connection. */
const PARALLEL = 3;

type GalleryItem = Record<string, unknown> & { _key: string; _type: string };

const newKey = () => crypto.randomUUID().replace(/-/g, '').slice(0, 12);
const isVideo = (file: File) => VIDEO_TYPES.includes(file.type);
const isAccepted = (file: File) => file.type.startsWith('image/') || isVideo(file);

/**
 * Adds a "send many at once" area above Sanity's own gallery list. Files keep the order they were
 * picked in, get the same automatic description a single photo would, and videos get their cover
 * frame here too (from the local file, before it's even uploaded). Also keeps the listing's cover
 * on the first gallery photo until an editor picks another cover.
 */
export function GalleryInput(props: ArrayOfObjectsInputProps) {
  const { onChange, readOnly, renderDefault } = props;
  const client = useClient({ apiVersion: STUDIO_API_VERSION });
  const title = useFormValue(['title']) as string | undefined;
  const type = useFormValue(['type']) as string | undefined;
  const code = useFormValue(['code']) as string | undefined;
  const fileInput = useRef<HTMLInputElement>(null);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [errors, setErrors] = useState<string[]>([]);
  const [dragging, setDragging] = useState(false);
  const documentId = (useFormValue(['_id']) as string | undefined) ?? '';
  const documentType = (useFormValue(['_type']) as string | undefined) ?? 'property';
  const cover = useFormValue(['coverImage']) as Cover | undefined;
  const { patch } = useDocumentOperation(getPublishedId(documentId), documentType);

  // Keep the cover on the first gallery photo unless an editor chose another cover.
  const nextCover = readOnly ? null : coverFromGallery(props.value as GalleryPhoto[] | undefined, cover);
  const nextCoverRef = nextCover?.asset._ref;
  useEffect(() => {
    if (nextCover) patch.execute([{ set: { coverImage: nextCover } }]);
    // Re-run only when the photo to copy changes, not on every render's new object.
  }, [nextCoverRef]);

  const uploadOne = async (file: File): Promise<GalleryItem> => {
    if (!isVideo(file)) {
      const asset = await client.assets.upload('image', file, { filename: file.name });
      return {
        _type: 'image',
        _key: newKey(),
        asset: { _type: 'reference', _ref: asset._id },
        alt: generatedDescription({ title, type, code }),
        watermark: false,
      };
    }
    const asset = await client.assets.upload('file', file, { filename: file.name, contentType: file.type });
    const item: GalleryItem = { _type: 'galleryVideo', _key: newKey(), asset: { _type: 'reference', _ref: asset._id }, alt: 'Vídeo do imóvel' };
    // Without a cover here, the video's own form makes one the next time it's opened.
    const url = URL.createObjectURL(file);
    try {
      const frame = await captureVideoPoster(url, new AbortController().signal);
      const poster = await client.assets.upload('image', frame, { filename: `${asset._id}-poster.jpg`, contentType: 'image/jpeg' });
      return { ...item, poster: { _type: 'image', asset: { _type: 'reference', _ref: poster._id } }, posterFor: asset._id };
    } catch {
      return item;
    } finally {
      URL.revokeObjectURL(url);
    }
  };

  const upload = async (picked: File[]) => {
    const files = picked.filter(isAccepted);
    const skipped = picked.filter((file) => !isAccepted(file)).map((file) => `${file.name}: formato não aceito (use fotos, MP4 ou WebM).`);
    setErrors(skipped);
    if (files.length === 0) return;
    setProgress({ done: 0, total: files.length });

    // Items are added to the gallery in picking order, as soon as every earlier file is done.
    const results: (GalleryItem | null | undefined)[] = Array(files.length).fill(undefined);
    let flushed = 0;
    let next = 0;
    let done = 0;
    const flush = () => {
      const ready: GalleryItem[] = [];
      while (flushed < files.length && results[flushed] !== undefined) {
        const item = results[flushed];
        if (item) ready.push(item);
        flushed += 1;
      }
      if (ready.length) onChange([setIfMissing([]), insert(ready, 'after', [-1])]);
    };
    const worker = async () => {
      while (next < files.length) {
        const index = next++;
        const file = files[index];
        try {
          results[index] = await uploadOne(file);
        } catch (error) {
          console.warn('Gallery upload failed', file.name, error);
          results[index] = null;
          setErrors((current) => [...current, `${file.name}: não foi possível enviar.`]);
        }
        done += 1;
        setProgress({ done, total: files.length });
        flush();
      }
    };
    await Promise.all(Array.from({ length: Math.min(PARALLEL, files.length) }, worker));
    setProgress(null);
  };

  const onDrop = (event: DragEvent) => {
    event.preventDefault();
    setDragging(false);
    if (readOnly || progress) return;
    void upload(Array.from(event.dataTransfer.files));
  };

  const busy = progress !== null;

  return (
    <Stack gap={3}>
      {readOnly ? null : (
        <Card
          padding={4}
          radius={2}
          border
          tone={dragging ? 'primary' : 'default'}
          style={{ borderStyle: 'dashed' }}
          onDragOver={(event) => {
            event.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={onDrop}
        >
          <Flex align="center" justify="space-between" gap={3} wrap="wrap">
            <Text size={1} muted>
              {busy ? `Enviando ${progress.done} de ${progress.total}…` : 'Arraste várias fotos e vídeos para cá, ou escolha os arquivos.'}
            </Text>
            <Button
              icon={UploadIcon}
              text="Enviar fotos e vídeos"
              mode="ghost"
              tone="primary"
              fontSize={1}
              loading={busy}
              disabled={busy}
              onClick={() => fileInput.current?.click()}
            />
          </Flex>
          <input
            ref={fileInput}
            type="file"
            accept={ACCEPT}
            multiple
            hidden
            onChange={(event) => {
              const picked = Array.from(event.currentTarget.files ?? []);
              event.currentTarget.value = '';
              void upload(picked);
            }}
          />
        </Card>
      )}
      {errors.length ? (
        <Card padding={3} radius={2} tone="caution" border>
          <Stack gap={2}>
            {errors.map((error) => (
              <Text key={error} size={1}>
                {error}
              </Text>
            ))}
          </Stack>
        </Card>
      ) : null}
      {renderDefault(props)}
    </Stack>
  );
}

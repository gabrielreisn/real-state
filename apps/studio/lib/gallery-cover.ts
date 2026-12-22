type ImageRef = { asset?: { _ref?: string } };
export type GalleryPhoto = ImageRef & { _type?: string; alt?: string; watermark?: boolean; hotspot?: unknown; crop?: unknown };
export type Cover = ImageRef & { galleryAsset?: string };

/**
 * The cover follows the first gallery photo while it's empty or still the photo copied from the
 * gallery. Once an editor puts another image there, it stays. Returns the cover to save, or null.
 */
export function coverFromGallery(gallery: GalleryPhoto[] | undefined, cover: Cover | undefined) {
  const first = gallery?.find((item) => item._type === 'image' && item.asset?._ref);
  const firstRef = first?.asset?._ref;
  if (!first || !firstRef) return null;
  const coverRef = cover?.asset?._ref;
  const following = !coverRef || coverRef === cover?.galleryAsset;
  if (!following || coverRef === firstRef) return null;
  return {
    _type: 'image',
    asset: { _type: 'reference', _ref: firstRef },
    ...(first.hotspot ? { hotspot: first.hotspot } : {}),
    ...(first.crop ? { crop: first.crop } : {}),
    alt: first.alt,
    watermark: first.watermark ?? false,
    galleryAsset: firstRef,
  };
}

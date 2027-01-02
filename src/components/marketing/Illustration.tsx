import type { StaticImageData } from "next/image";

/** A Blender render from `assets/blender`. Decorative: the text beside it says the same thing. */
export function Illustration({ image, className }: { image: StaticImageData; className?: string }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element -- the image optimizer is switched off in next.config.ts
    <img
      src={image.src}
      width={image.width}
      height={image.height}
      alt=""
      loading="lazy"
      decoding="async"
      className={className}
    />
  );
}

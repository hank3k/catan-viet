"use client";
import { MEME_AVATARS, memeAvatarImage } from "@/lib/avatarImages";

/** Ảnh đại diện: meme (id "meme-*") hiện ảnh, avatar emoji cũ hiện như cũ. */
export default function Avatar({
  avatar, className = "h-9 w-9", label,
}: {
  avatar: string;
  className?: string;
  label?: string;
}) {
  const image = memeAvatarImage(avatar);
  const memeLabel = MEME_AVATARS.find((a) => a.id === avatar)?.label;
  if (image) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={image}
        alt={label ?? memeLabel ?? "Ảnh đại diện"}
        title={memeLabel}
        className={`${className} shrink-0 rounded-full object-cover ring-2 ring-white/60`}
      />
    );
  }
  return (
    <span
      className={`${className} inline-flex shrink-0 items-center justify-center text-2xl leading-none`}
      role="img"
      aria-label={label ?? "Ảnh đại diện"}
    >
      {avatar}
    </span>
  );
}

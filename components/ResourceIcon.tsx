"use client";
import { RESOURCE_LABEL, type Resource } from "@/lib/game";
import { RESOURCE_IMAGE } from "@/lib/resourceImages";

/** Ảnh tài nguyên 3D bo góc, dùng nhất quán khắp giao diện. */
export default function ResourceIcon({
  resource,
  className = "h-8 w-8",
}: {
  resource: Resource;
  className?: string;
}) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={RESOURCE_IMAGE[resource]}
      alt={RESOURCE_LABEL[resource]}
      title={RESOURCE_LABEL[resource]}
      draggable={false}
      className={`shrink-0 select-none rounded-lg object-cover shadow-md ring-1 ring-white/40 ${className}`}
    />
  );
}

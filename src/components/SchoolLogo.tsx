import Image from "next/image";

type SchoolLogoProps = {
  size?: number;
  priority?: boolean;
  className?: string;
  imageClassName?: string;
};

export default function SchoolLogo({
  size = 40,
  priority = false,
  className,
  imageClassName,
}: SchoolLogoProps) {
  return (
    <span
      className={`relative block shrink-0 overflow-hidden rounded-[9px] border border-[#C8A878] bg-[#4A2C20] shadow-sm ${className || ""}`}
      style={{ width: size, height: size }}
    >
      <Image
        src="/school-logo.png"
        alt="Rising Foundation Academy logo"
        fill
        priority={priority}
        sizes={`${size}px`}
        className={`rounded-[8px] object-cover ${imageClassName || ""}`}
      />
    </span>
  );
}
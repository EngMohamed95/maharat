import Image from "next/image";
export function BrandLogo({
  variant = "full",
  theme = "light",
}: {
  variant?: "full" | "icon";
  theme?: "light" | "dark";
}) {
  const icon = variant === "icon";
  return (
    <Image
      src={"/maharat-" + (icon ? "icon" : "logo") + (theme === "dark" ? "-dark" : "") + ".svg"}
      loading="eager"
      unoptimized
      width={icon ? 40 : 134}
      height={icon ? 40 : 46}
      alt="مهارات | Maharat"
      className={icon ? "brand-icon" : "brand-full"}
    />
  );
}

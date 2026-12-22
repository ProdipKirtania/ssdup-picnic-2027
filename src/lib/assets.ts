import fs from "fs";
import path from "path";

export function getOrganizerLogoSrc(): string {
  const officialPath = path.join(process.cwd(), "public", "logo.png");
  if (fs.existsSync(officialPath)) {
    return "/logo.png";
  }
  return "/logo-placeholder.svg";
}

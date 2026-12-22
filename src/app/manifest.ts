import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "সার্বজনীন আনন্দ ভ্রমণ ২০২৭ — চেক-ইন ও পরিচালনা",
    short_name: "আনন্দ ভ্রমণ চেক-ইন",
    description:
      "ইভেন্ট-ডে অফলাইন চেক-ইন, বাস উপস্থিতি ও খাবার টোকেন যাচাই অ্যাপ",
    start_url: "/admin/checkin",
    display: "standalone",
    background_color: "#FFF8E9",
    theme_color: "#286B50",
    orientation: "portrait",
    icons: [
      {
        src: "/icon.png",
        sizes: "512x512",
        type: "image/png",
      },
      {
        src: "/images/organizer-logo.jpg",
        sizes: "512x512",
        type: "image/jpeg",
      },
    ],
  };
}

import JSZip from "jszip";

export interface ExportPack {
  id: string;
  label: string;
  sizes: number[];
}

export const EXPORT_PACKS: ExportPack[] = [
  {
    id: "ios",
    label: "iOS",
    sizes: [1024, 180, 167, 152, 120, 80, 60, 40],
  },
  {
    id: "android",
    label: "Android",
    sizes: [512, 192, 144, 96, 72, 48],
  },
  {
    id: "favicon",
    label: "Favicon",
    sizes: [512, 192, 180, 32, 16],
  },
  {
    id: "all",
    label: "All Platforms",
    sizes: [...new Set([1024, 512, 192, 180, 167, 152, 144, 120, 96, 80, 72, 60, 48, 40, 32, 16])],
  },
];

/**
 * Export an image as a platform-specific icon pack ZIP
 */
export async function exportPack(
  imageUrl: string,
  packId: string,
  appName?: string
): Promise<void> {
  const pack = EXPORT_PACKS.find((p) => p.id === packId);
  if (!pack) return;

  const zip = new JSZip();
  const img = await loadImage(imageUrl);

  for (const size of pack.sizes) {
    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext("2d");
    if (!ctx) continue;

    ctx.drawImage(img, 0, 0, size, size);

    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, "image/png")
    );
    if (blob) {
      const prefix = appName ? appName.toLowerCase().replace(/\s+/g, "-") : "icon";
      zip.file(`${prefix}-${size}x${size}.png`, blob);
    }
  }

  const content = await zip.generateAsync({ type: "blob" });
  const url = URL.createObjectURL(content);
  const a = document.createElement("a");
  a.href = url;
  const prefix = appName || "aso-kitchen";
  a.download = `${prefix}-${pack.id}-${Date.now()}.zip`;
  a.click();
  URL.revokeObjectURL(url);
}

/**
 * Download multiple images as a zip file
 */
export async function downloadAllAsZip(
  images: { imageUrl: string; index: number }[]
): Promise<void> {
  const zip = new JSZip();

  await Promise.all(
    images.map(async ({ imageUrl, index }) => {
      try {
        const response = await fetch(imageUrl);
        const blob = await response.blob();
        zip.file(`aso-kitchen-${index + 1}.png`, blob);
      } catch {
        // Skip failed downloads
      }
    })
  );

  const content = await zip.generateAsync({ type: "blob" });
  const url = URL.createObjectURL(content);
  const a = document.createElement("a");
  a.href = url;
  a.download = `aso-kitchen-batch-${Date.now()}.zip`;
  a.click();
  URL.revokeObjectURL(url);
}

/**
 * Export an image at multiple standard app icon sizes as a zip
 */
export async function exportAllSizes(
  imageUrl: string,
  appName?: string
): Promise<void> {
  const sizes = [1024, 512, 180, 120, 60];
  const zip = new JSZip();

  // Load the source image
  const img = await loadImage(imageUrl);

  for (const size of sizes) {
    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext("2d");
    if (!ctx) continue;

    ctx.drawImage(img, 0, 0, size, size);

    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, "image/png")
    );
    if (blob) {
      const prefix = appName ? appName.toLowerCase().replace(/\s+/g, "-") : "icon";
      zip.file(`${prefix}-${size}x${size}.png`, blob);
    }
  }

  const content = await zip.generateAsync({ type: "blob" });
  const url = URL.createObjectURL(content);
  const a = document.createElement("a");
  a.href = url;
  a.download = `${appName || "aso-kitchen"}-all-sizes-${Date.now()}.zip`;
  a.click();
  URL.revokeObjectURL(url);
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("Failed to load image"));
    img.src = src;
  });
}

import {
  S3Client,
  PutObjectCommand,
  DeleteObjectCommand,
} from "@aws-sdk/client-s3";

const s3 = new S3Client({
  region: "auto",
  endpoint: process.env.R2_ENDPOINT!,
  credentials: {
    accessKeyId: process.env.R2_ACCESS_KEY_ID!,
    secretAccessKey: process.env.R2_SECRET_ACCESS_KEY!,
  },
});

const BUCKET = process.env.R2_BUCKET_NAME || "aso-kitchen";
const PUBLIC_URL = process.env.R2_PUBLIC_URL || "";

/**
 * Generate an R2 object key for a generation result.
 */
function generateKey(
  userId: string,
  generationId: string,
  index: number,
  extension: string = "png"
): string {
  return `generations/${userId}/${generationId}/${index}.${extension}`;
}

/**
 * Upload an image from a URL to R2. Fetches the image, then puts it in R2.
 * Returns the public R2 URL.
 */
export async function uploadImageFromUrl(
  imageUrl: string,
  userId: string,
  generationId: string,
  index: number
): Promise<string> {
  // Fetch the image
  const response = await fetch(imageUrl);
  if (!response.ok) {
    throw new Error(`Failed to fetch image from ${imageUrl}: ${response.status}`);
  }

  const buffer = Buffer.from(await response.arrayBuffer());
  const contentType = response.headers.get("content-type") || "image/png";
  const extension = contentType.includes("png") ? "png" : "jpg";
  const key = generateKey(userId, generationId, index, extension);

  await s3.send(
    new PutObjectCommand({
      Bucket: BUCKET,
      Key: key,
      Body: buffer,
      ContentType: contentType,
      CacheControl: "public, max-age=31536000, immutable",
    })
  );

  return `${PUBLIC_URL}/${key}`;
}

/**
 * Delete an image from R2.
 */
export async function deleteImage(key: string): Promise<void> {
  await s3.send(
    new DeleteObjectCommand({
      Bucket: BUCKET,
      Key: key,
    })
  );
}

/**
 * Upload a raw buffer to R2.
 */
export async function uploadBuffer(
  buffer: Buffer,
  key: string,
  contentType: string = "image/png"
): Promise<string> {
  await s3.send(
    new PutObjectCommand({
      Bucket: BUCKET,
      Key: key,
      Body: buffer,
      ContentType: contentType,
      CacheControl: "public, max-age=31536000, immutable",
    })
  );

  return `${PUBLIC_URL}/${key}`;
}

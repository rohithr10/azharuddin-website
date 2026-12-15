import 'server-only';

/**
 * Object storage for uploaded media.
 *
 * The site ships working without any cloud account: bytes are kept in MongoDB,
 * which needs no extra service and survives a read-only filesystem. Setting the
 * AWS_S3_* variables switches new uploads to S3 instead, and both kinds are
 * served through the same /api/media/<id> URL — so an asset can move between
 * them without a single stored reference changing.
 *
 * Nothing here ever returns a bucket URL to the browser. The bucket stays
 * private and the app streams objects itself, which keeps existing URLs valid
 * and avoids signing every image on a public page.
 */

export type StorageProvider = 'db' | 's3';

export type StoredObject = {
  storage: StorageProvider;
  bucket: string;
  objectKey: string;
  /** Only set when the bytes are kept in the database. */
  data?: Buffer;
};

const BUCKET = process.env.AWS_S3_BUCKET_NAME?.trim() ?? '';
const REGION = process.env.AWS_REGION?.trim() ?? '';
const ACCESS_KEY = process.env.AWS_ACCESS_KEY_ID?.trim() ?? '';
const SECRET_KEY = process.env.AWS_SECRET_ACCESS_KEY?.trim() ?? '';

/**
 * S3 is used only when a bucket and region are configured. Credentials are
 * deliberately optional: on AWS the SDK's default chain picks up the instance
 * or task IAM role, which is preferred over static keys.
 */
export function isS3Configured(): boolean {
  return Boolean(BUCKET && REGION);
}

export function storageProvider(): StorageProvider {
  return isS3Configured() ? 's3' : 'db';
}

export function storageBucket(): string {
  return BUCKET;
}

/** A description of the active configuration, for the health endpoint. */
export function storageStatus() {
  return {
    provider: storageProvider(),
    bucket: BUCKET || null,
    region: REGION || null,
    credentials: ACCESS_KEY && SECRET_KEY ? 'static keys' : 'default chain (IAM role)',
  };
}

/**
 * Object keys are built by this module, never taken from user input, but the
 * guard stays so a future caller cannot reach outside the prefix.
 */
export function assertSafeKey(key: string): void {
  if (
    !key ||
    key.length > 512 ||
    key.startsWith('/') ||
    key.includes('..') ||
    key.includes('//') ||
    !/^[\w./-]+$/.test(key)
  ) {
    throw new Error('Refusing to use an unsafe object key.');
  }
}

/* ------------------------------------------------------------------ *
 * S3 client — imported lazily so the SDK is never loaded, and never
 * required, when the site runs on database storage.
 * ------------------------------------------------------------------ */

type S3Module = typeof import('@aws-sdk/client-s3');

let clientPromise: Promise<{ mod: S3Module; client: InstanceType<S3Module['S3Client']> }> | null =
  null;

async function s3() {
  if (!isS3Configured()) {
    throw new Error('S3 is not configured. Set AWS_S3_BUCKET_NAME and AWS_REGION.');
  }

  clientPromise ??= (async () => {
    const mod = await import('@aws-sdk/client-s3');
    const client = new mod.S3Client({
      region: REGION,
      // Without explicit keys the SDK falls back to its default provider
      // chain, which is how an IAM role is picked up.
      ...(ACCESS_KEY && SECRET_KEY
        ? { credentials: { accessKeyId: ACCESS_KEY, secretAccessKey: SECRET_KEY } }
        : {}),
    });
    return { mod, client };
  })();

  return clientPromise;
}

export async function putObject(
  key: string,
  body: Buffer,
  contentType: string
): Promise<{ bucket: string; objectKey: string }> {
  assertSafeKey(key);
  const { mod, client } = await s3();

  await client.send(
    new mod.PutObjectCommand({
      Bucket: BUCKET,
      Key: key,
      Body: body,
      ContentType: contentType,
      CacheControl: 'public, max-age=31536000, immutable',
    })
  );

  return { bucket: BUCKET, objectKey: key };
}

export async function getObject(key: string, bucket = BUCKET): Promise<Buffer> {
  assertSafeKey(key);
  const { mod, client } = await s3();

  const result = await client.send(new mod.GetObjectCommand({ Bucket: bucket, Key: key }));
  const body = result.Body as { transformToByteArray?: () => Promise<Uint8Array> } | undefined;

  if (!body?.transformToByteArray) {
    throw new Error('The object could not be read from S3.');
  }

  return Buffer.from(await body.transformToByteArray());
}

/** Deleting a missing object is not an error — the end state is what matters. */
export async function deleteObject(key?: string | null, bucket = BUCKET): Promise<void> {
  if (!key) return;
  assertSafeKey(key);

  try {
    const { mod, client } = await s3();
    await client.send(new mod.DeleteObjectCommand({ Bucket: bucket, Key: key }));
  } catch (error) {
    console.error('Could not delete object from S3:', key, error);
  }
}

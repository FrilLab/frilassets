/**
 * Outside the Workers runtime, the local R2 stand-in cannot tell the length of a stream.
 * This wrapper reads uploads into memory first. Only `next dev` and the unit tests use it.
 */
export const bufferedBucket = (bucket: R2Bucket) =>
  ({
    head: (key: string) => bucket.head(key),
    get: (key: string, options?: R2GetOptions) => bucket.get(key, options),
    list: (options?: R2ListOptions) => bucket.list(options),
    delete: (keys: string | string[]) => bucket.delete(keys),
    put: async (key: string, value: ReadableStream | string, options?: R2PutOptions) =>
      bucket.put(key, typeof value === "string" ? value : await new Response(value).arrayBuffer(), options),
  }) as unknown as R2Bucket;

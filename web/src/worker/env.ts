export interface Env {
  ASSETS: Fetcher;
  DB: D1Database;
  PRIVATE_BUCKET: R2Bucket;
  PUBLIC_BUCKET: R2Bucket;
  ENVIRONMENT: string;
  /** Total bytes allowed across both buckets. */
  MAX_STORAGE_BYTES: string;
  CF_ACCESS_TEAM_DOMAIN?: string;
  CF_ACCESS_AUD?: string;
  ADMIN_EMAILS?: string;
  /** local-dev only: public JWK that replaces the Cloudflare Access key set. */
  LOCAL_ACCESS_JWK?: string;
}

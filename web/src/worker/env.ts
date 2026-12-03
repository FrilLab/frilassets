export interface Env {
  ASSETS: Fetcher;
  DB: D1Database;
  PRIVATE_BUCKET: R2Bucket;
  PUBLIC_BUCKET: R2Bucket;
  ENVIRONMENT: string;
  ENABLE_LOCAL_DRAFT_PREVIEW?: string;
  MAX_STORAGE_BYTES?: string;
  CF_ACCESS_TEAM_DOMAIN?: string;
  CF_ACCESS_AUD?: string;
  ADMIN_EMAILS?: string;
  /** Non-production only: JSON-encoded RSA public JWK for testing/local Access JWT verification */
  LOCAL_ACCESS_JWK?: string;
}

export interface AuthContext {
  email: string;
  subject: string;
  issuer: string;
}

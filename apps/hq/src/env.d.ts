/**
 * Secrets of hq. They are not declared as bindings, so a deploy does not fail while one is still
 * missing; the code treats each as optional.
 */
declare namespace Cloudflare {
  interface Env {
    CATATKERJA_OPS_SECRET?: string
    CATATSALDO_OPS_SECRET?: string
    /** Without it every story is answered with 503: none is taken unchecked. */
    TURNSTILE_SECRET_KEY?: string
    GITHUB_TOKEN?: string
    /** Reads Cloudflare use; without both, that source is off. */
    CLOUDFLARE_ANALYTICS_TOKEN?: string
    CLOUDFLARE_ACCOUNT_ID?: string
    TELEGRAM_BOT_TOKEN?: string
    TELEGRAM_CHAT_ID?: string
    /** Service account JSON for push messages; without it the phones get none. */
    FCM_SERVICE_ACCOUNT?: string
    /** Service account JSON that reads Play; without it nothing is asked of Google. */
    PLAY_SERVICE_ACCOUNT?: string
    /** Not a secret: the Cloud Storage bucket with the monthly reports, `pubsite_prod_rev_…`. */
    PLAY_REPORTS_BUCKET?: string
  }
}

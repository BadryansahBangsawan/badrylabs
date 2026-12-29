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
    TELEGRAM_BOT_TOKEN?: string
    TELEGRAM_CHAT_ID?: string
  }
}

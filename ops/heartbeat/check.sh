#!/bin/sh
# Runs on bbserver, outside Cloudflare: reports when hq has not run its jobs for 15 minutes.
# Needs HQ_URL, TELEGRAM_BOT_TOKEN and TELEGRAM_CHAT_ID; systemd sets STATE_DIRECTORY.
set -eu

: "${HQ_URL:?}" "${TELEGRAM_BOT_TOKEN:?}" "${TELEGRAM_CHAT_ID:?}" "${STATE_DIRECTORY:?}"
api="${TELEGRAM_API:-https://api.telegram.org}"
limit=900
reported="$STATE_DIRECTORY/reported"
since="$STATE_DIRECTORY/unreachable-since"

# The token goes in through stdin, so it never shows in the process list.
tell() {
  printf 'url = "%s/bot%s/sendMessage"\n' "$api" "$TELEGRAM_BOT_TOKEN" |
    curl -fsS --max-time 10 -o /dev/null -K - \
      --data-urlencode "chat_id=$TELEGRAM_CHAT_ID" --data-urlencode "text=$1"
}

problem=''
if reply=$(curl -fsS --max-time 10 "$HQ_URL/api/heartbeat"); then
  rm -f "$since"
  age=$(printf '%s' "$reply" | sed -n 's/.*"ageSeconds":\([0-9][0-9]*\).*/\1/p')
  if [ -z "$age" ]; then
    problem='hq belum pernah menjalankan jadwalnya.'
  elif [ "$age" -gt "$limit" ]; then
    problem="hq tidak berjalan sejak $((age / 60)) menit lalu."
  fi
else
  # One failed request can be the network here; only a lasting one is reported.
  [ -f "$since" ] || date +%s >"$since"
  [ $(($(date +%s) - $(cat "$since"))) -gt "$limit" ] || exit 0
  problem='hq tidak bisa dihubungi, jadwalnya tidak berjalan atau tidak terlihat.'
fi

if [ -n "$problem" ]; then
  [ -f "$reported" ] && exit 0
  tell "🔴 $problem"
  touch "$reported"
elif [ -f "$reported" ]; then
  tell '🟢 hq berjalan lagi.'
  rm -f "$reported"
fi

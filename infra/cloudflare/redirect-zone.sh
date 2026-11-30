#!/usr/bin/env bash
# 024-blog (research R10) — a zone whose hosts only redirect to a Trefle host.
#
# Trefle serves a client domain on its www. host (Cloudflare for SaaS,
# add-client-domain.sh); the root cannot be proxied that way, and registrar
# forwarding often drops the path (GoDaddy does: tested 2026-11-27). So the
# root — and any alias domain — goes into a zone of OUR account with one
# Single Redirect rule: every request on the zone's root and www. host → 301
# → <target> + same path + same query. The target host itself is never
# redirected (it may live in this very zone, e.g. www.chtiguevara.org).
#
# Usage: infra/cloudflare/redirect-zone.sh <zone> <https://target-host> [--dry-run]
#   infra/cloudflare/redirect-zone.sh chtiguevara.org https://www.chtiguevara.org
#   infra/cloudflare/redirect-zone.sh chti-guevara.org https://www.chtiguevara.org
#
# The zone must already exist in the account (dashboard → Add a site, Free
# plan, then the registrar's nameservers changed to Cloudflare's). The script:
#   - adds a proxied placeholder A record (192.0.2.1) for each redirected host
#     that has no A/AAAA/CNAME yet (a rule only runs on proxied hosts); it
#     never touches MX, TXT or any other record (mail keeps working);
#   - replaces the zone's Single Redirect phase with that one rule (these
#     zones hold nothing else). Idempotent.
# Needs CLOUDFLARE_REDIRECT_TOKEN: for these zones, Zone → Read, DNS → Edit,
# Single Redirect (« Dynamic URL Redirects ») → Edit. Nothing else.
set -euo pipefail
source "$(dirname "$0")/lib.sh"

zone="${1:-}"
target="${2:-}"
dry=0
[[ "${3:-}" == "--dry-run" ]] && dry=1
if [[ ! "$zone" =~ ^[a-z0-9.-]+\.[a-z]{2,}$ || ! "$target" =~ ^https://[a-z0-9.-]+\.[a-z]{2,}$ ]]; then
  echo "Usage: $0 <zone> <https://target-host> [--dry-run]   (lower case, target without path)" >&2
  exit 1
fi
need CLOUDFLARE_REDIRECT_TOKEN
CLOUDFLARE_API_TOKEN="$CLOUDFLARE_REDIRECT_TOKEN"
target_host="${target#https://}"

zone_id="$(cf GET "/zones?name=$zone" | jq -r '.[0].id // empty')"
if [[ -z "$zone_id" ]]; then
  echo "Zone $zone is not in the account (or the token can't see it): add it in the dashboard first." >&2
  exit 1
fi

hosts=()
for h in "$zone" "www.$zone"; do
  [[ "$h" == "$target_host" ]] || hosts+=("$h")
done
[[ ${#hosts[@]} -gt 0 ]] || { echo "Nothing to redirect: $target_host is the zone's only host." >&2; exit 1; }

# --- DNS: a proxied record for each redirected host ---------------------------
for h in "${hosts[@]}"; do
  existing="$(cf GET "/zones/$zone_id/dns_records?name=$h" | jq -c '[.[] | select(.type == "A" or .type == "AAAA" or .type == "CNAME")]')"
  if [[ "$(jq 'length' <<<"$existing")" -eq 0 ]]; then
    body="$(jq -cn --arg n "$h" '{type: "A", name: $n, content: "192.0.2.1", proxied: true, ttl: 1, comment: "redirect-zone.sh placeholder: the host only redirects"}')"
    if [[ $dry -eq 1 ]]; then echo "would create DNS: $body"; else cf POST "/zones/$zone_id/dns_records" "$body" >/dev/null; echo "DNS: $h → placeholder A, proxied."; fi
  elif [[ "$(jq '[.[] | select(.proxied != true)] | length' <<<"$existing")" -gt 0 ]]; then
    echo "WARNING: $h has a record that is not proxied: the redirect will not run until it is (left as it is)." >&2
  else
    echo "DNS: $h already proxied."
  fi
done

# --- The redirect rule ----------------------------------------------------------
host_set="$(printf '"%s" ' "${hosts[@]}")"
rule="$(jq -cn --arg hosts "${host_set% }" --arg target "$target" --arg zone "$zone" '{
  description: ("024-blog: " + $zone + " → " + $target + " (redirect-zone.sh)"),
  expression: ("http.host in {" + $hosts + "}"),
  action: "redirect",
  action_parameters: { from_value: {
    status_code: 301,
    target_url: { expression: ("concat(\"" + $target + "\", http.request.uri.path)") },
    preserve_query_string: true
  } }
}')"
body="$(jq -cn --argjson rule "$rule" '{rules: [$rule]}')"
if [[ $dry -eq 1 ]]; then
  echo "would set the redirect phase of $zone: $body"
  exit 0
fi
cf PUT "/zones/$zone_id/rulesets/phases/http_request_dynamic_redirect/entrypoint" "$body" >/dev/null
echo "Redirect: ${hosts[*]} → $target (301, path and query kept)."
echo "Check (after DNS has moved): curl -sI \"https://$zone/2012/05/07/x/?p=1\" | grep -i '^location'"

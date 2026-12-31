#!/usr/bin/env python3
"""
configure_www_redirect.py — Automate Cloudflare DNS CNAME (www -> quickutils.top)
and a 301 Permanent Redirect Rule (https://www.quickutils.top/* -> https://quickutils.top/*)
via the Cloudflare v4 API.

Idempotent: safe to run repeatedly in CI/CD.
Requires CLOUDFLARE_API_TOKEN with Zone:DNS:Edit and Zone:Dynamic Redirects:Edit.
"""

import argparse
import json
import os
import sys
import urllib.error
import urllib.request

CF_API_BASE = "https://api.cloudflare.com/client/v4"
ZONE_NAME = "quickutils.top"
WWW_HOST = "www.quickutils.top"
RULE_DESCRIPTION = "Redirect www.quickutils.top to apex quickutils.top"


def cf_request(method, endpoint, token, payload=None):
    """Execute a Cloudflare v4 API request using stdlib urllib."""
    url = f"{CF_API_BASE}{endpoint}"
    headers = {
        "Authorization": f"Bearer {token}",
        "Content-Type": "application/json",
    }
    data = json.dumps(payload).encode("utf-8") if payload is not None else None
    req = urllib.request.Request(url, data=data, headers=headers, method=method)
    try:
        with urllib.request.urlopen(req, timeout=20) as resp:
            return json.loads(resp.read().decode("utf-8")), resp.status
    except urllib.error.HTTPError as e:
        raw = e.read().decode("utf-8", errors="replace")
        try:
            body = json.loads(raw)
        except Exception:
            body = {"success": False, "errors": [{"message": raw or str(e)}]}
        return body, e.code


def get_zone_id(token, zone_name=ZONE_NAME):
    res, code = cf_request("GET", f"/zones?name={zone_name}", token)
    if code == 200 and res.get("success") and res.get("result"):
        return res["result"][0]["id"]
    raise RuntimeError(f"Failed to resolve Cloudflare zone '{zone_name}' (HTTP {code}): {res}")


def ensure_www_cname(zone_id, token, dry_run=False):
    """Ensure a proxied CNAME record exists for www.quickutils.top -> quickutils.top."""
    res, code = cf_request("GET", f"/zones/{zone_id}/dns_records?name={WWW_HOST}", token)
    if code != 200 or not res.get("success"):
        raise RuntimeError(f"Failed to list DNS records for {WWW_HOST} (HTTP {code}): {res}")

    records = res.get("result", [])
    cname_payload = {
        "type": "CNAME",
        "name": "www",
        "content": ZONE_NAME,
        "ttl": 1,
        "proxied": True,
    }

    existing_cname = None
    for rec in records:
        if rec.get("type") == "CNAME":
            existing_cname = rec
        elif rec.get("type") in ("A", "AAAA"):
            print(f"Removing conflicting {rec['type']} record {rec['id']} for {WWW_HOST}...")
            if not dry_run:
                del_res, del_code = cf_request(
                    "DELETE", f"/zones/{zone_id}/dns_records/{rec['id']}", token
                )
                if del_code != 200 or not del_res.get("success"):
                    raise RuntimeError(f"Failed to delete conflicting DNS record: {del_res}")

    if existing_cname:
        if existing_cname.get("content") == ZONE_NAME and existing_cname.get("proxied") is True:
            print(f"✅ Proxied CNAME {WWW_HOST} -> {ZONE_NAME} already configured.")
            return "unchanged"
        print(f"Updating existing CNAME {existing_cname['id']} -> {ZONE_NAME} (proxied=True)...")
        if dry_run:
            return "dry-run-update"
        upd_res, upd_code = cf_request(
            "PUT", f"/zones/{zone_id}/dns_records/{existing_cname['id']}", token, cname_payload
        )
        if upd_code != 200 or not upd_res.get("success"):
            raise RuntimeError(f"Failed to update CNAME record (HTTP {upd_code}): {upd_res}")
        print(f"✅ Updated proxied CNAME {WWW_HOST} -> {ZONE_NAME}.")
        return "updated"

    print(f"Creating proxied CNAME {WWW_HOST} -> {ZONE_NAME}...")
    if dry_run:
        return "dry-run-create"
    crt_res, crt_code = cf_request("POST", f"/zones/{zone_id}/dns_records", token, cname_payload)
    if crt_code not in (200, 201) or not crt_res.get("success"):
        raise RuntimeError(f"Failed to create CNAME record (HTTP {crt_code}): {crt_res}")
    print(f"✅ Created proxied CNAME {WWW_HOST} -> {ZONE_NAME}.")
    return "created"


def build_redirect_rule():
    return {
        "action": "redirect",
        "description": RULE_DESCRIPTION,
        "enabled": True,
        "expression": f'(http.host eq "{WWW_HOST}")',
        "action_parameters": {
            "from_value": {
                "status_code": 301,
                "target_url": {
                    "expression": f'concat("https://{ZONE_NAME}", http.request.uri.path)'
                },
                "preserve_query_string": True,
            }
        },
    }


def ensure_www_redirect_rule(zone_id, token, dry_run=False):
    """Upsert a 301 Dynamic Redirect Rule from www.quickutils.top/* -> https://quickutils.top/*."""
    endpoint = f"/zones/{zone_id}/rulesets/phases/http_request_dynamic_redirect/entrypoint"
    res, code = cf_request("GET", endpoint, token)

    existing_rules = []
    if code == 200 and res.get("success") and res.get("result"):
        existing_rules = res["result"].get("rules", []) or []
    elif code == 404:
        existing_rules = []
    else:
        raise RuntimeError(
            f"Failed to read redirect ruleset (HTTP {code}). "
            f"Ensure CLOUDFLARE_API_TOKEN has 'Zone -> Single Redirect -> Edit' permission. Details: {res}"
        )

    new_rule = build_redirect_rule()
    updated_rules = []
    replaced = False
    for r in existing_rules:
        if r.get("description") == RULE_DESCRIPTION or WWW_HOST in (r.get("expression") or ""):
            updated_rules.append(new_rule)
            replaced = True
        else:
            # Strip read-only metadata fields before PUT
            cleaned = {
                k: v for k, v in r.items()
                if k in ("action", "action_parameters", "description", "enabled", "expression", "ref")
            }
            updated_rules.append(cleaned)

    if not replaced:
        updated_rules.append(new_rule)

    payload = {
        "name": "QuickUtils Redirect Rules",
        "description": "Zone-level HTTP redirect rules",
        "rules": updated_rules,
    }

    action_label = "update" if replaced else "create"
    if dry_run:
        print(f"[DRY-RUN] Would {action_label} 301 redirect rule for {WWW_HOST} -> https://{ZONE_NAME}")
        return f"dry-run-{action_label}"

    put_res, put_code = cf_request("PUT", endpoint, token, payload)
    if put_code not in (200, 201) or not put_res.get("success"):
        raise RuntimeError(
            f"Failed to {action_label} redirect ruleset (HTTP {put_code}). "
            f"Ensure CLOUDFLARE_API_TOKEN has 'Zone -> Single Redirect -> Edit' permission. Details: {put_res}"
        )

    print(f"✅ Configured 301 Redirect Rule: https://{WWW_HOST}/* -> https://{ZONE_NAME}/* (query string preserved).")
    return action_label


def main(argv=None):
    parser = argparse.ArgumentParser(description="Configure Cloudflare www -> apex CNAME & 301 Redirect Rule.")
    parser.add_argument("--dry-run", action="store_true", help="Preview changes without modifying Cloudflare.")
    args = parser.parse_args(argv)

    token = os.environ.get("CLOUDFLARE_API_TOKEN")
    if not token:
        print("❌ CLOUDFLARE_API_TOKEN environment variable is required.", file=sys.stderr)
        return 1

    zone_id = get_zone_id(token)
    print(f"Resolved zone '{ZONE_NAME}' -> {zone_id}")
    ensure_www_cname(zone_id, token, dry_run=args.dry_run)
    ensure_www_redirect_rule(zone_id, token, dry_run=args.dry_run)
    return 0


if __name__ == "__main__":  # pragma: no cover
    sys.exit(main())

"""Unit tests for scripts/configure_www_redirect.py."""

import pytest
from unittest.mock import patch
from scripts import configure_www_redirect as mod


def test_get_zone_id_success():
    with patch.object(mod, "cf_request", return_value=({"success": True, "result": [{"id": "zone-123"}]}, 200)):
        assert mod.get_zone_id("tok") == "zone-123"


def test_get_zone_id_failure():
    with patch.object(mod, "cf_request", return_value=({"success": False}, 403)):
        with pytest.raises(RuntimeError):
            mod.get_zone_id("tok")


def test_ensure_www_cname_creates_when_missing():
    calls = [
        ({"success": True, "result": []}, 200),
        ({"success": True, "result": {"id": "rec-1"}}, 200),
    ]
    with patch.object(mod, "cf_request", side_effect=calls):
        assert mod.ensure_www_cname("z1", "tok") == "created"


def test_ensure_www_cname_unchanged_when_already_proxied():
    calls = [
        ({"success": True, "result": [{"id": "rec-1", "type": "CNAME", "content": "quickutils.top", "proxied": True}]}, 200),
    ]
    with patch.object(mod, "cf_request", side_effect=calls):
        assert mod.ensure_www_cname("z1", "tok") == "unchanged"


def test_ensure_www_cname_updates_and_removes_conflicting_a():
    calls = [
        ({"success": True, "result": [
            {"id": "rec-a", "type": "A", "content": "1.2.3.4", "proxied": False},
            {"id": "rec-c", "type": "CNAME", "content": "old.example.com", "proxied": False},
        ]}, 200),
        ({"success": True, "result": {}}, 200),  # DELETE A
        ({"success": True, "result": {}}, 200),  # PUT CNAME
    ]
    with patch.object(mod, "cf_request", side_effect=calls):
        assert mod.ensure_www_cname("z1", "tok") == "updated"


def test_ensure_www_cname_dry_run():
    with patch.object(mod, "cf_request", return_value=({"success": True, "result": []}, 200)):
        assert mod.ensure_www_cname("z1", "tok", dry_run=True) == "dry-run-create"


def test_ensure_www_redirect_rule_creates_on_404():
    calls = [
        ({"success": False}, 404),
        ({"success": True, "result": {"id": "rs-1"}}, 200),
    ]
    with patch.object(mod, "cf_request", side_effect=calls):
        assert mod.ensure_www_redirect_rule("z1", "tok") == "create"


def test_ensure_www_redirect_rule_updates_existing():
    existing = {
        "success": True,
        "result": {
            "rules": [
                {"action": "redirect", "description": "Other rule", "enabled": True, "expression": "(http.host eq \"other.quickutils.top\")"},
                {"action": "redirect", "description": mod.RULE_DESCRIPTION, "enabled": True, "expression": '(http.host eq "www.quickutils.top")'},
            ]
        },
    }
    calls = [
        (existing, 200),
        ({"success": True, "result": {"id": "rs-1"}}, 200),
    ]
    with patch.object(mod, "cf_request", side_effect=calls):
        assert mod.ensure_www_redirect_rule("z1", "tok") == "update"


def test_ensure_www_redirect_rule_dry_run():
    with patch.object(mod, "cf_request", return_value=({"success": False}, 404)):
        assert mod.ensure_www_redirect_rule("z1", "tok", dry_run=True) == "dry-run-create"


def test_main_requires_token(monkeypatch):
    monkeypatch.delenv("CLOUDFLARE_API_TOKEN", raising=False)
    assert mod.main([]) == 1


def test_main_runs_end_to_end(monkeypatch):
    monkeypatch.setenv("CLOUDFLARE_API_TOKEN", "test-tok")
    with patch.object(mod, "get_zone_id", return_value="z1"), \
         patch.object(mod, "ensure_www_cname", return_value="created"), \
         patch.object(mod, "ensure_www_redirect_rule", return_value="create"):
        assert mod.main([]) == 0

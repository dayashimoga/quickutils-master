terraform {
  cloud {
    organization = "quickutils"
    workspaces {
      name = "quickutils_wn"
    }
  }
}

resource "cloudflare_pages_project" "quickutils_projects" {
  for_each          = local.projects
  account_id        = var.cloudflare_account_id
  name              = each.value.repo_name
  production_branch = "main"

  lifecycle {
    ignore_changes = [source]
  }

  # source {
  #   type = "github"
  #   config {
  #     owner                         = var.github_username
  #     repo_name                     = "quickutils-master"
  #     production_branch             = "main"
  #     pr_comments_enabled           = true
  #     deployments_enabled           = false
  #     production_deployment_enabled = false
  #     preview_deployment_setting    = "none"
  #     preview_branch_includes       = []
  #     preview_branch_excludes       = []
  #   }
  # }

  build_config {
    build_command       = lookup(each.value, "build_command", "export PYTHONPATH=$PYTHONPATH:. && pip install -r requirements.txt && python scripts/fetch_data.py && python scripts/build_directory.py && python scripts/generate_sitemap.py")
    destination_dir     = lookup(each.value, "destination_dir", "dist")
    root_dir            = lookup(each.value, "root_dir", "")
  }

  deployment_configs {
    production {
      environment_variables = {
        GH_USERNAME          = var.github_username
        GA_MEASUREMENT_ID    = var.ga_measurement_id
        ADSENSE_PUBLISHER_ID = var.adsense_publisher_id
        AMAZON_AFFILIATE_TAG = var.amazon_affiliate_tag
        ENABLE_ADSENSE       = "true"
        ENABLE_AMAZON        = "true"
        ENABLE_PINTEREST     = "true"
        PYTHON_VERSION       = "3.11"
        SRC_DIR              = lookup(each.value, "src_dir", "src")
        DATA_DIR             = lookup(each.value, "data_dir", "data")
        DIST_DIR             = lookup(each.value, "dist_dir", "dist")
        PROJECT_TYPE         = lookup(each.value, "project_type", each.key)
        SITE_URL             = "https://${each.value.custom_domain}"
      }
    }
    preview {
      environment_variables = {
        GH_USERNAME          = var.github_username
        GA_MEASUREMENT_ID    = var.ga_measurement_id
        ADSENSE_PUBLISHER_ID = var.adsense_publisher_id
        AMAZON_AFFILIATE_TAG = var.amazon_affiliate_tag
        ENABLE_ADSENSE       = "true"
        ENABLE_AMAZON        = "true"
        ENABLE_PINTEREST     = "true"
        PYTHON_VERSION       = "3.11"
        SRC_DIR              = lookup(each.value, "src_dir", "src")
        DATA_DIR             = lookup(each.value, "data_dir", "data")
        DIST_DIR             = lookup(each.value, "dist_dir", "dist")
        PROJECT_TYPE         = lookup(each.value, "project_type", each.key)
        SITE_URL             = "https://${each.value.custom_domain}"
      }
    }
  }
}

data "cloudflare_zone" "quickutils_top" {
  name = "quickutils.top"
}

resource "cloudflare_record" "quickutils_cnames" {
  for_each = local.projects
  zone_id  = data.cloudflare_zone.quickutils_top.id
  name     = each.value.custom_domain == "quickutils.top" ? "@" : split(".", each.value.custom_domain)[0]
  content         = cloudflare_pages_project.quickutils_projects[each.key].subdomain
  type            = "CNAME"
  proxied         = true
  # Handle existing records by allowing overwrite
  allow_overwrite = true
}

resource "cloudflare_pages_domain" "quickutils_domains" {
  for_each     = local.projects
  account_id   = var.cloudflare_account_id
  project_name = cloudflare_pages_project.quickutils_projects[each.key].name
  domain       = each.value.custom_domain
  depends_on   = [cloudflare_record.quickutils_cnames]
}

# --- Email Routing for contact@quickutils.top ---

# 1. Add destination email (requires verification click by user)
resource "cloudflare_email_routing_address" "admin_email" {
  account_id = var.cloudflare_account_id
  email      = var.email_destination
}

# 2. Add routing rule
resource "cloudflare_email_routing_rule" "contact_forwarding" {
  zone_id = data.cloudflare_zone.quickutils_top.id
  name    = "contact-email-forwarding"
  enabled = true

  matcher {
    type  = "literal"
    field = "to"
    value = "contact@quickutils.top"
  }

  action {
    type  = "forward"
    value = [cloudflare_email_routing_address.admin_email.email]
  }
}

# --- WWW to Apex 301 Permanent Redirect (www.quickutils.top -> quickutils.top) ---

resource "cloudflare_record" "www_redirect_cname" {
  zone_id         = data.cloudflare_zone.quickutils_top.id
  name            = "www"
  content         = "quickutils.top"
  type            = "CNAME"
  proxied         = true
  allow_overwrite = true
}

resource "cloudflare_ruleset" "www_to_apex_redirect" {
  zone_id     = data.cloudflare_zone.quickutils_top.id
  name        = "QuickUtils Redirect Rules"
  description = "Zone-level HTTP redirect rules"
  kind        = "zone"
  phase       = "http_request_dynamic_redirect"

  rules {
    action      = "redirect"
    description = "Redirect www.quickutils.top to apex quickutils.top"
    enabled     = true
    expression  = "(http.host eq \"www.quickutils.top\")"

    action_parameters {
      from_value {
        status_code           = 301
        preserve_query_string = true
        target_url {
          expression = "concat(\"https://quickutils.top\", http.request.uri.path)"
        }
      }
    }
  }
}

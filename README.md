# Sevalla MCP Server

[![CI](https://github.com/jacob-hartmann/sevalla-mcp/actions/workflows/ci.yml/badge.svg)](https://github.com/jacob-hartmann/sevalla-mcp/actions/workflows/ci.yml)
[![Coverage Status](https://coveralls.io/repos/github/jacob-hartmann/sevalla-mcp/badge.svg?branch=main)](https://coveralls.io/github/jacob-hartmann/sevalla-mcp?branch=main)
[![CodeQL](https://github.com/jacob-hartmann/sevalla-mcp/actions/workflows/codeql.yml/badge.svg)](https://github.com/jacob-hartmann/sevalla-mcp/actions/workflows/codeql.yml)
[![OpenSSF Scorecard](https://api.securityscorecards.dev/projects/github.com/jacob-hartmann/sevalla-mcp/badge)](https://securityscorecards.dev/viewer/?uri=github.com/jacob-hartmann/sevalla-mcp)
[![npm version](https://img.shields.io/npm/v/sevalla-mcp)](https://www.npmjs.com/package/sevalla-mcp)
[![npm downloads](https://img.shields.io/npm/dm/sevalla-mcp)](https://www.npmjs.com/package/sevalla-mcp)
[![License](https://img.shields.io/github/license/jacob-hartmann/sevalla-mcp)](LICENSE)
[![Node](https://img.shields.io/badge/node-%3E%3D22-339933?logo=node.js&logoColor=white)](https://nodejs.org/)

A [Model Context Protocol (MCP)](https://modelcontextprotocol.io/) server for the [Sevalla](https://sevalla.com) cloud hosting platform.

> **Note:** This is a community-supported MCP server, not an official Sevalla product. An official MCP server provided and maintained by Sevalla is available at [sevalla-hosting/mcp](https://github.com/sevalla-hosting/mcp).

Manage your applications, databases, static sites, deployments, pipelines, and more -- all from your AI assistant.

## Quick Start

### Prerequisites

- Node.js v22 or higher
- A Sevalla account with API access
- A Sevalla API key

### Step 1: Get a Sevalla API Key

1. Log in to your [Sevalla](https://sevalla.com) account
2. Navigate to your API key settings
3. Create or copy your API key

### Step 2: Configure Your MCP Client

Choose the setup that matches your MCP client:

#### Claude Desktop (Recommended)

Add to your `claude_desktop_config.json`:

**macOS:** `~/Library/Application Support/Claude/claude_desktop_config.json`
**Windows:** `%APPDATA%\Claude\claude_desktop_config.json`

```json
{
  "mcpServers": {
    "sevalla": {
      "command": "npx",
      "args": ["-y", "sevalla-mcp"],
      "env": {
        "SEVALLA_API_KEY": "your-api-key"
      }
    }
  }
}
```

#### Claude Code (CLI)

Add to your Claude Code MCP settings (`~/.claude/mcp.json` or project-level):

```json
{
  "mcpServers": {
    "sevalla": {
      "command": "npx",
      "args": ["-y", "sevalla-mcp"],
      "env": {
        "SEVALLA_API_KEY": "your-api-key"
      }
    }
  }
}
```

#### Cursor

In Cursor settings, add an MCP server:

```json
{
  "mcpServers": {
    "sevalla": {
      "command": "npx",
      "args": ["-y", "sevalla-mcp"],
      "env": {
        "SEVALLA_API_KEY": "your-api-key"
      }
    }
  }
}
```

## Configuration Reference

### Environment Variables

| Variable               | Required | Default                      | Description                                                         |
| ---------------------- | -------- | ---------------------------- | ------------------------------------------------------------------- |
| `SEVALLA_API_KEY`      | Yes      | -                            | Your Sevalla API key                                                |
| `SEVALLA_TOOLSETS`     | No       | all groups                   | Comma-separated tool groups to load. An unknown name stops startup. |
| `SEVALLA_READ_ONLY`    | No       | `false`                      | Set to `true` to offer only tools that change nothing               |
| `SEVALLA_API_BASE_URL` | No       | `https://api.sevalla.com/v3` | API base URL                                                        |
| `MCP_TRANSPORT`        | No       | `stdio`                      | Transport mode: `stdio` or `http`                                   |
| `MCP_SERVER_HOST`      | No       | `127.0.0.1`                  | Host to bind the HTTP server to                                     |
| `MCP_SERVER_PORT`      | No       | `3000`                       | Port for the HTTP server                                            |

### Choosing tool groups

With every group on, the tool list is large (261 tools, about 395 KB), which uses a lot of a model's context. Load only what you need:

```text
SEVALLA_TOOLSETS=account,applications,deployments,env-vars,logs-metrics
```

That selection is 75 tools, about 128 KB. Groups are `account`, `applications`, `deployments`, `processes`, `env-vars`, `domains`, `networking`, `logs-metrics`, `databases`, `database-backups`, `static-sites`, `pipelines`, `load-balancers`, `object-storage`, `projects`, `docker-registries`, `webhooks`, `api-keys`, `usage`, `resources`.

### HTTP mode

HTTP mode serves stateless Streamable HTTP at `/mcp`. The endpoint has no authentication of its own: anyone who can reach it acts with your API key. Keep it on the default loopback address, or put your own authentication in front of it. Browser requests are accepted only from pages on this machine. The server prints a warning when bound to any other address.

## Features

- 261 tools, one per operation of the Sevalla v3 API
- MCP 2026-07-28, with 2025-era clients still supported
- Structured results with output schemas, and tool annotations
- Resources with ID completion, and guided prompts
- stdio (default) and Streamable HTTP transports

Three API operations have no tool: the interactive process terminal (a WebSocket; use `sevalla.processes.exec`) and the two device-code sign-in endpoints (the server uses an API key).

Some tools create billed services, delete data, rotate credentials or run commands in production containers. Review calls before approving them.

## Tools

<details>
<summary><code>account</code> (3 tools)</summary>

| Tool                    | What it does       | Read-only |
| ----------------------- | ------------------ | --------- |
| `sevalla.validate`      | Validate API key   | Yes       |
| `sevalla.company.users` | List company users | Yes       |
| `sevalla.git.providers` | List Git providers | Yes       |

</details>

<details>
<summary><code>applications</code> (18 tools)</summary>

| Tool                                              | What it does               | Read-only |
| ------------------------------------------------- | -------------------------- | --------- |
| `sevalla.applications.list`                       | List applications          | Yes       |
| `sevalla.applications.get`                        | Get application            | Yes       |
| `sevalla.applications.create`                     | Create application         | No        |
| `sevalla.applications.update`                     | Update application         | No        |
| `sevalla.applications.delete`                     | Delete application         | No        |
| `sevalla.applications.activate`                   | Activate application       | No        |
| `sevalla.applications.suspend`                    | Suspend application        | No        |
| `sevalla.applications.clone`                      | Clone application          | No        |
| `sevalla.applications.maintenance-mode.get`       | Get maintenance mode       | Yes       |
| `sevalla.applications.maintenance-mode.update`    | Set maintenance mode       | No        |
| `sevalla.applications.deployment-hook.get`        | Get deployment hook        | Yes       |
| `sevalla.applications.deployment-hook.enable`     | Enable deployment hook     | No        |
| `sevalla.applications.deployment-hook.regenerate` | Regenerate deployment hook | No        |
| `sevalla.applications.deployment-hook.disable`    | Disable deployment hook    | No        |
| `sevalla.applications.repository.get`             | Get application repository | Yes       |
| `sevalla.applications.repository.tree`            | List repository files      | Yes       |
| `sevalla.applications.repository.read-file`       | Read repository file       | Yes       |
| `sevalla.applications.repository.search`          | Search repository code     | Yes       |

</details>

<details>
<summary><code>deployments</code> (9 tools)</summary>

| Tool                                    | What it does               | Read-only |
| --------------------------------------- | -------------------------- | --------- |
| `sevalla.deployments.list`              | List deployments           | Yes       |
| `sevalla.deployments.get`               | Get deployment             | Yes       |
| `sevalla.deployments.start`             | Start deployment           | No        |
| `sevalla.deployments.cancel`            | Cancel deployment          | No        |
| `sevalla.deployments.rollback`          | Roll back deployment       | No        |
| `sevalla.applications.logs.deployment`  | Get deployment logs        | Yes       |
| `sevalla.deployments.build-metrics`     | Get build metrics          | Yes       |
| `sevalla.applications.dockerfiles.list` | List generated Dockerfiles | Yes       |
| `sevalla.applications.dockerfiles.get`  | Get generated Dockerfile   | Yes       |

</details>

<details>
<summary><code>processes</code> (10 tools)</summary>

| Tool                             | What it does             | Read-only |
| -------------------------------- | ------------------------ | --------- |
| `sevalla.processes.list`         | List processes           | Yes       |
| `sevalla.processes.get`          | Get process              | Yes       |
| `sevalla.processes.create`       | Create process           | No        |
| `sevalla.processes.update`       | Update process           | No        |
| `sevalla.processes.delete`       | Delete process           | No        |
| `sevalla.processes.trigger-cron` | Run cron job now         | No        |
| `sevalla.processes.runs`         | List cron runs           | Yes       |
| `sevalla.processes.exec`         | Run command in container | No        |
| `sevalla.processes.disk.set`     | Attach or resize disk    | No        |
| `sevalla.processes.disk.delete`  | Detach disk              | No        |

</details>

<details>
<summary><code>env-vars</code> (12 tools)</summary>

| Tool                                   | What it does                | Read-only |
| -------------------------------------- | --------------------------- | --------- |
| `sevalla.applications.env-vars.list`   | List environment variables  | Yes       |
| `sevalla.applications.env-vars.create` | Create environment variable | No        |
| `sevalla.applications.env-vars.update` | Update environment variable | No        |
| `sevalla.applications.env-vars.delete` | Delete environment variable | No        |
| `sevalla.static-sites.env-vars.list`   | List static site variables  | Yes       |
| `sevalla.static-sites.env-vars.create` | Create static site variable | No        |
| `sevalla.static-sites.env-vars.update` | Update static site variable | No        |
| `sevalla.static-sites.env-vars.delete` | Delete static site variable | No        |
| `sevalla.global-env-vars.list`         | List global variables       | Yes       |
| `sevalla.global-env-vars.create`       | Create global variable      | No        |
| `sevalla.global-env-vars.update`       | Update global variable      | No        |
| `sevalla.global-env-vars.delete`       | Delete global variable      | No        |

</details>

<details>
<summary><code>domains</code> (16 tools)</summary>

| Tool                                          | What it does                | Read-only |
| --------------------------------------------- | --------------------------- | --------- |
| `sevalla.applications.domains.list`           | List application domains    | Yes       |
| `sevalla.applications.domains.get`            | Get application domain      | Yes       |
| `sevalla.applications.domains.add`            | Add application domain      | No        |
| `sevalla.applications.domains.update`         | Rename system domain        | No        |
| `sevalla.applications.domains.delete`         | Delete application domain   | No        |
| `sevalla.applications.domains.refresh-status` | Check domain status         | No        |
| `sevalla.applications.domains.set-primary`    | Set primary domain          | No        |
| `sevalla.applications.domains.toggle`         | Toggle system domain        | No        |
| `sevalla.static-sites.domains.list`           | List static site domains    | Yes       |
| `sevalla.static-sites.domains.get`            | Get static site domain      | Yes       |
| `sevalla.static-sites.domains.add`            | Add static site domain      | No        |
| `sevalla.static-sites.domains.update`         | Rename static system domain | No        |
| `sevalla.static-sites.domains.delete`         | Delete static site domain   | No        |
| `sevalla.static-sites.domains.refresh-status` | Check static domain status  | No        |
| `sevalla.static-sites.domains.set-primary`    | Set primary static domain   | No        |
| `sevalla.static-sites.domains.toggle`         | Toggle static system domain | No        |

</details>

<details>
<summary><code>networking</code> (20 tools)</summary>

| Tool                                               | What it does                  | Read-only |
| -------------------------------------------------- | ----------------------------- | --------- |
| `sevalla.networking.toggle-cdn`                    | Toggle CDN                    | No        |
| `sevalla.networking.toggle-edge-cache`             | Toggle edge cache             | No        |
| `sevalla.networking.purge-cache`                   | Purge application cache       | No        |
| `sevalla.networking.egress-ips`                    | Get egress IPs                | Yes       |
| `sevalla.applications.ip-restriction.get`          | Get application IP rules      | Yes       |
| `sevalla.applications.ip-restriction.update`       | Set application IP rules      | No        |
| `sevalla.databases.ip-restriction.get`             | Get database IP rules         | Yes       |
| `sevalla.databases.ip-restriction.update`          | Set database IP rules         | No        |
| `sevalla.networking.tcp-proxies.list`              | List TCP proxies              | Yes       |
| `sevalla.networking.tcp-proxies.create`            | Create TCP proxy              | No        |
| `sevalla.networking.tcp-proxies.delete`            | Delete TCP proxy              | No        |
| `sevalla.networking.private-ports.list`            | List private ports            | Yes       |
| `sevalla.networking.private-ports.create`          | Create private port           | No        |
| `sevalla.networking.private-ports.delete`          | Delete private port           | No        |
| `sevalla.applications.internal-connections.list`   | List application connections  | Yes       |
| `sevalla.networking.create-internal-connection`    | Connect application privately | No        |
| `sevalla.applications.internal-connections.delete` | Delete application connection | No        |
| `sevalla.databases.internal-connections.list`      | List database connections     | Yes       |
| `sevalla.databases.internal-connections.create`    | Connect database privately    | No        |
| `sevalla.databases.internal-connections.delete`    | Delete database connection    | No        |

</details>

<details>
<summary><code>logs-metrics</code> (33 tools)</summary>

| Tool                                               | What it does                        | Read-only |
| -------------------------------------------------- | ----------------------------------- | --------- |
| `sevalla.applications.logs.runtime`                | Get runtime logs                    | Yes       |
| `sevalla.applications.logs.access`                 | Get access logs                     | Yes       |
| `sevalla.static-sites.logs.access`                 | Get static site access logs         | Yes       |
| `sevalla.applications.metrics.requests-per-minute` | Application: requests per minute    | Yes       |
| `sevalla.applications.metrics.response-time`       | Application: response time          | Yes       |
| `sevalla.applications.metrics.response-time-avg`   | Application: average response time  | Yes       |
| `sevalla.applications.metrics.status-codes`        | Application: status codes over time | Yes       |
| `sevalla.applications.metrics.top-status-codes`    | Application: top status codes       | Yes       |
| `sevalla.applications.metrics.top-countries`       | Application: top countries          | Yes       |
| `sevalla.applications.metrics.slowest-requests`    | Application: slowest requests       | Yes       |
| `sevalla.applications.metrics.top-pages`           | Application: top pages              | Yes       |
| `sevalla.static-sites.metrics.requests-per-minute` | Static site: requests per minute    | Yes       |
| `sevalla.static-sites.metrics.response-time`       | Static site: response time          | Yes       |
| `sevalla.static-sites.metrics.response-time-avg`   | Static site: average response time  | Yes       |
| `sevalla.static-sites.metrics.status-codes`        | Static site: status codes over time | Yes       |
| `sevalla.static-sites.metrics.top-status-codes`    | Static site: top status codes       | Yes       |
| `sevalla.static-sites.metrics.top-countries`       | Static site: top countries          | Yes       |
| `sevalla.static-sites.metrics.slowest-requests`    | Static site: slowest requests       | Yes       |
| `sevalla.static-sites.metrics.top-pages`           | Static site: top pages              | Yes       |
| `sevalla.processes.metrics.cpu-usage`              | Process: cpu usage                  | Yes       |
| `sevalla.processes.metrics.cpu-limit`              | Process: cpu limit                  | Yes       |
| `sevalla.processes.metrics.memory-usage`           | Process: memory usage               | Yes       |
| `sevalla.processes.metrics.memory-limit`           | Process: memory limit               | Yes       |
| `sevalla.processes.metrics.instance-count`         | Process: instance count             | Yes       |
| `sevalla.processes.metrics.exit-codes`             | Process: exit codes                 | Yes       |
| `sevalla.databases.metrics.cpu-usage`              | Database: cpu usage                 | Yes       |
| `sevalla.databases.metrics.cpu-limit`              | Database: cpu limit                 | Yes       |
| `sevalla.databases.metrics.memory-usage`           | Database: memory usage              | Yes       |
| `sevalla.databases.metrics.memory-limit`           | Database: memory limit              | Yes       |
| `sevalla.databases.metrics.storage-usage`          | Database: storage usage             | Yes       |
| `sevalla.databases.metrics.storage-limit`          | Database: storage limit             | Yes       |
| `sevalla.databases.metrics.used-storage`           | Database: used storage now          | Yes       |
| `sevalla.databases.metrics.all-storage`            | Database: allocated storage         | Yes       |

</details>

<details>
<summary><code>databases</code> (16 tools)</summary>

| Tool                                               | What it does            | Read-only |
| -------------------------------------------------- | ----------------------- | --------- |
| `sevalla.databases.list`                           | List databases          | Yes       |
| `sevalla.databases.get`                            | Get database            | Yes       |
| `sevalla.databases.create`                         | Create database         | No        |
| `sevalla.databases.update`                         | Update database         | No        |
| `sevalla.databases.delete`                         | Delete database         | No        |
| `sevalla.databases.activate`                       | Activate database       | No        |
| `sevalla.databases.suspend`                        | Suspend database        | No        |
| `sevalla.databases.restart`                        | Restart database        | No        |
| `sevalla.databases.reset-password`                 | Reset database password | No        |
| `sevalla.databases.external-connection.toggle`     | Toggle external access  | No        |
| `sevalla.databases.tls.enable`                     | Enable database TLS     | No        |
| `sevalla.databases.tls.ca-replacement.create`      | Start CA replacement    | No        |
| `sevalla.databases.tls.ca-replacement.switch`      | Switch to new CA        | No        |
| `sevalla.databases.tls.ca-replacement.switch-back` | Switch back to old CA   | No        |
| `sevalla.databases.tls.ca-replacement.finish`      | Finish CA replacement   | No        |
| `sevalla.databases.tls.ca-replacement.cancel`      | Cancel CA replacement   | No        |

</details>

<details>
<summary><code>database-backups</code> (13 tools)</summary>

| Tool                                              | What it does            | Read-only |
| ------------------------------------------------- | ----------------------- | --------- |
| `sevalla.databases.backups.list`                  | List database backups   | Yes       |
| `sevalla.databases.backups.create`                | Create database backup  | No        |
| `sevalla.databases.backups.delete`                | Delete database backup  | No        |
| `sevalla.databases.backups.restore`               | Restore database backup | No        |
| `sevalla.databases.backup-targets.list`           | List backup targets     | Yes       |
| `sevalla.databases.backup-targets.create`         | Add backup target       | No        |
| `sevalla.databases.backup-targets.update`         | Update backup target    | No        |
| `sevalla.databases.backup-targets.delete`         | Remove backup target    | No        |
| `sevalla.databases.external-backups.list`         | List external backups   | Yes       |
| `sevalla.databases.external-backups.create`       | Create external backup  | No        |
| `sevalla.databases.external-backups.delete`       | Delete external backup  | No        |
| `sevalla.databases.external-backups.restore`      | Restore external backup | No        |
| `sevalla.databases.external-backups.download-url` | Get backup download URL | Yes       |

</details>

<details>
<summary><code>static-sites</code> (17 tools)</summary>

| Tool                                             | What it does                 | Read-only |
| ------------------------------------------------ | ---------------------------- | --------- |
| `sevalla.static-sites.list`                      | List static sites            | Yes       |
| `sevalla.static-sites.get`                       | Get static site              | Yes       |
| `sevalla.static-sites.create`                    | Create static site           | No        |
| `sevalla.static-sites.update`                    | Update static site           | No        |
| `sevalla.static-sites.delete`                    | Delete static site           | No        |
| `sevalla.static-sites.deploy`                    | Deploy static site           | No        |
| `sevalla.static-sites.deployments.list`          | List static site deployments | Yes       |
| `sevalla.static-sites.get-deployment`            | Get static site deployment   | Yes       |
| `sevalla.static-sites.deployments.cancel`        | Cancel static deployment     | No        |
| `sevalla.static-sites.deployments.logs`          | Get static build logs        | Yes       |
| `sevalla.static-sites.deployments.build-metrics` | Get static build metrics     | Yes       |
| `sevalla.static-sites.purge-cache`               | Purge static site cache      | No        |
| `sevalla.static-sites.toggle-pretty-url`         | Toggle pretty URLs           | No        |
| `sevalla.static-sites.repository.get`            | Get static site repository   | Yes       |
| `sevalla.static-sites.repository.tree`           | List static site files       | Yes       |
| `sevalla.static-sites.repository.read-file`      | Read static site file        | Yes       |
| `sevalla.static-sites.repository.search`         | Search static site code      | Yes       |

</details>

<details>
<summary><code>pipelines</code> (14 tools)</summary>

| Tool                                          | What it does                  | Read-only |
| --------------------------------------------- | ----------------------------- | --------- |
| `sevalla.pipelines.list`                      | List pipelines                | Yes       |
| `sevalla.pipelines.get`                       | Get pipeline                  | Yes       |
| `sevalla.pipelines.create`                    | Create pipeline               | No        |
| `sevalla.pipelines.update`                    | Update pipeline               | No        |
| `sevalla.pipelines.delete`                    | Delete pipeline               | No        |
| `sevalla.pipelines.promote`                   | Promote application           | No        |
| `sevalla.pipelines.stages.create`             | Add pipeline stage            | No        |
| `sevalla.pipelines.stages.delete`             | Delete pipeline stage         | No        |
| `sevalla.pipelines.stages.add-application`    | Add application to stage      | No        |
| `sevalla.pipelines.stages.remove-application` | Remove application from stage | No        |
| `sevalla.pipelines.enable-preview`            | Enable preview apps           | No        |
| `sevalla.pipelines.disable-preview`           | Disable preview apps          | No        |
| `sevalla.pipelines.preview.update`            | Update preview settings       | No        |
| `sevalla.pipelines.preview.create-app`        | Create preview app            | No        |

</details>

<details>
<summary><code>load-balancers</code> (21 tools)</summary>

| Tool                                            | What it does                  | Read-only |
| ----------------------------------------------- | ----------------------------- | --------- |
| `sevalla.load-balancers.list`                   | List load balancers           | Yes       |
| `sevalla.load-balancers.get`                    | Get load balancer             | Yes       |
| `sevalla.load-balancers.create`                 | Create load balancer          | No        |
| `sevalla.load-balancers.update`                 | Update load balancer          | No        |
| `sevalla.load-balancers.delete`                 | Delete load balancer          | No        |
| `sevalla.load-balancers.health`                 | Get destination health        | Yes       |
| `sevalla.load-balancers.health-events`          | List health events            | Yes       |
| `sevalla.load-balancers.destinations.list`      | List destinations             | Yes       |
| `sevalla.load-balancers.destinations.get`       | Get destination               | Yes       |
| `sevalla.load-balancers.destinations.add`       | Add destination               | No        |
| `sevalla.load-balancers.destinations.update`    | Update destination            | No        |
| `sevalla.load-balancers.destinations.remove`    | Remove destination            | No        |
| `sevalla.load-balancers.destinations.toggle`    | Toggle destination            | No        |
| `sevalla.load-balancers.domains.list`           | List load balancer domains    | Yes       |
| `sevalla.load-balancers.domains.get`            | Get load balancer domain      | Yes       |
| `sevalla.load-balancers.domains.add`            | Add load balancer domain      | No        |
| `sevalla.load-balancers.domains.update`         | Rename balancer system domain | No        |
| `sevalla.load-balancers.domains.delete`         | Delete load balancer domain   | No        |
| `sevalla.load-balancers.domains.refresh-status` | Check balancer domain status  | No        |
| `sevalla.load-balancers.domains.set-primary`    | Set primary balancer domain   | No        |
| `sevalla.load-balancers.domains.toggle`         | Toggle balancer system domain | No        |

</details>

<details>
<summary><code>object-storage</code> (15 tools)</summary>

| Tool                                          | What it does              | Read-only |
| --------------------------------------------- | ------------------------- | --------- |
| `sevalla.object-storage.list`                 | List buckets              | Yes       |
| `sevalla.object-storage.get`                  | Get bucket                | Yes       |
| `sevalla.object-storage.create`               | Create bucket             | No        |
| `sevalla.object-storage.update`               | Update bucket             | No        |
| `sevalla.object-storage.delete`               | Delete bucket             | No        |
| `sevalla.object-storage.cdn.enable`           | Enable bucket CDN domain  | No        |
| `sevalla.object-storage.cdn.disable`          | Disable bucket CDN domain | No        |
| `sevalla.object-storage.cdn.purge-cache`      | Purge bucket CDN cache    | No        |
| `sevalla.object-storage.cors-policies.list`   | List CORS policies        | Yes       |
| `sevalla.object-storage.cors-policies.create` | Create CORS policy        | No        |
| `sevalla.object-storage.cors-policies.update` | Update CORS policy        | No        |
| `sevalla.object-storage.cors-policies.delete` | Delete CORS policy        | No        |
| `sevalla.object-storage.objects.list`         | List objects              | Yes       |
| `sevalla.object-storage.objects.delete`       | Delete objects            | No        |
| `sevalla.object-storage.rotate-credentials`   | Rotate bucket credentials | No        |

</details>

<details>
<summary><code>projects</code> (7 tools)</summary>

| Tool                               | What it does                | Read-only |
| ---------------------------------- | --------------------------- | --------- |
| `sevalla.projects.list`            | List projects               | Yes       |
| `sevalla.projects.get`             | Get project                 | Yes       |
| `sevalla.projects.create`          | Create project              | No        |
| `sevalla.projects.update`          | Rename project              | No        |
| `sevalla.projects.delete`          | Delete project              | No        |
| `sevalla.projects.services.add`    | Add service to project      | No        |
| `sevalla.projects.services.remove` | Remove service from project | No        |

</details>

<details>
<summary><code>docker-registries</code> (5 tools)</summary>

| Tool                               | What it does               | Read-only |
| ---------------------------------- | -------------------------- | --------- |
| `sevalla.docker-registries.list`   | List registry credentials  | Yes       |
| `sevalla.docker-registries.get`    | Get registry credential    | Yes       |
| `sevalla.docker-registries.create` | Create registry credential | No        |
| `sevalla.docker-registries.update` | Update registry credential | No        |
| `sevalla.docker-registries.delete` | Delete registry credential | No        |

</details>

<details>
<summary><code>webhooks</code> (9 tools)</summary>

| Tool                                     | What it does            | Read-only |
| ---------------------------------------- | ----------------------- | --------- |
| `sevalla.webhooks.list`                  | List webhooks           | Yes       |
| `sevalla.webhooks.get`                   | Get webhook             | Yes       |
| `sevalla.webhooks.create`                | Create webhook          | No        |
| `sevalla.webhooks.update`                | Update webhook          | No        |
| `sevalla.webhooks.delete`                | Delete webhook          | No        |
| `sevalla.webhooks.toggle`                | Toggle webhook          | No        |
| `sevalla.webhooks.roll-secret`           | Roll webhook secret     | No        |
| `sevalla.webhooks.event-deliveries.list` | List webhook deliveries | Yes       |
| `sevalla.webhooks.event-deliveries.get`  | Get webhook delivery    | Yes       |

</details>

<details>
<summary><code>api-keys</code> (10 tools)</summary>

| Tool                           | What it does             | Read-only |
| ------------------------------ | ------------------------ | --------- |
| `sevalla.api-keys.list`        | List API keys            | Yes       |
| `sevalla.api-keys.get`         | Get API key              | Yes       |
| `sevalla.api-keys.me`          | Get current API key      | Yes       |
| `sevalla.api-keys.create`      | Create API key           | No        |
| `sevalla.api-keys.update`      | Update API key           | No        |
| `sevalla.api-keys.delete`      | Delete API key           | No        |
| `sevalla.api-keys.toggle`      | Toggle API key           | No        |
| `sevalla.api-keys.rotate`      | Rotate API key           | No        |
| `sevalla.api-keys.permissions` | List API key permissions | Yes       |
| `sevalla.api-keys.roles`       | List API key roles       | Yes       |

</details>

<details>
<summary><code>usage</code> (8 tools)</summary>

| Tool                          | What it does         | Read-only |
| ----------------------------- | -------------------- | --------- |
| `sevalla.usage.periods`       | List billing periods | Yes       |
| `sevalla.usage.summary`       | Get usage summary    | Yes       |
| `sevalla.usage.range`         | Get usage for dates  | Yes       |
| `sevalla.usage-alerts.list`   | List usage alerts    | Yes       |
| `sevalla.usage-alerts.get`    | Get usage alert      | Yes       |
| `sevalla.usage-alerts.create` | Create usage alert   | No        |
| `sevalla.usage-alerts.update` | Update usage alert   | No        |
| `sevalla.usage-alerts.delete` | Delete usage alert   | No        |

</details>

<details>
<summary><code>resources</code> (5 tools)</summary>

| Tool                                        | What it does           | Read-only |
| ------------------------------------------- | ---------------------- | --------- |
| `sevalla.resources.clusters`                | List clusters          | Yes       |
| `sevalla.resources.database-resource-types` | List database sizes    | Yes       |
| `sevalla.resources.database-versions`       | List database versions | Yes       |
| `sevalla.resources.disk-resource-types`     | List disk sizes        | Yes       |
| `sevalla.resources.process-resource-types`  | List process sizes     | Yes       |

</details>

## Resources

All are read-only JSON. Lists return the first page. Item URIs complete IDs by name.

| URI                                                         | Group            |
| ----------------------------------------------------------- | ---------------- |
| `sevalla://applications`, `sevalla://applications/{id}`     | `applications`   |
| `sevalla://databases`, `sevalla://databases/{id}`           | `databases`      |
| `sevalla://static-sites`, `sevalla://static-sites/{id}`     | `static-sites`   |
| `sevalla://pipelines`, `sevalla://pipelines/{id}`           | `pipelines`      |
| `sevalla://projects`, `sevalla://projects/{id}`             | `projects`       |
| `sevalla://load-balancers`, `sevalla://load-balancers/{id}` | `load-balancers` |
| `sevalla://object-storage`                                  | `object-storage` |
| `sevalla://users`                                           | `account`        |

## Prompts

A prompt is offered only when all the tools it uses are loaded.

| Prompt               | What it does                                                  |
| -------------------- | ------------------------------------------------------------- |
| `deploy-application` | Deploy and follow the deployment to the end                   |
| `debug-application`  | Find why an application fails or is slow, without changing it |
| `create-database`    | Create a database and connect it to an application            |
| `restore-database`   | Restore a backup with a safety check first                    |
| `setup-api-key`      | Configure and check the API key                               |

## Development

### Setup

```bash
# Clone the repo
git clone https://github.com/jacob-hartmann/sevalla-mcp.git
cd sevalla-mcp

# Use the Node.js version from .nvmrc
# (macOS/Linux nvm): nvm install && nvm use
# (Windows nvm-windows): nvm install 22 && nvm use 22
nvm install
nvm use

# Install dependencies
pnpm install

# Copy .env.example and configure
cp .env.example .env
# Edit .env with your API key
```

### Running Locally

```bash
# Development mode (auto-reload)
pnpm dev

# Production build
pnpm build

# Production run
pnpm start
```

### Debugging

You can use the [MCP Inspector](https://github.com/modelcontextprotocol/inspector) to debug the server:

```bash
# Run from source
pnpm inspect

# Run from built output
pnpm inspect:dist
```

`pnpm inspect` loads `.env` automatically via `dotenv` (see `.env.example`).

## Contributing

Contributions are welcome! Please see [CONTRIBUTING.md](./CONTRIBUTING.md) for guidelines on how to contribute to this project.

## Security

See [SECURITY.md](./SECURITY.md) for security policy and reporting vulnerabilities.

## Support

This is a community project provided "as is" with **no guaranteed support**. See [SUPPORT.md](./SUPPORT.md) for details.

## License

MIT © Jacob Hartmann

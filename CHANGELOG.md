# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project follows [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [2.0.0] - 2026-12-26

### Breaking changes

Tool names are unchanged. Many inputs now use the names and shapes of the Sevalla v3 API, so calls written for 1.x may be rejected.

| 1.x                                                                            | 2.0.0                                                                                           |
| ------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------- |
| `company` input, `SEVALLA_COMPANY_ID`                                          | Removed. The API key selects the company.                                                       |
| `app_id`, `site_id`                                                            | `id`                                                                                            |
| `dest_id`                                                                      | `destination_id`                                                                                |
| `app_id` on one deployment or process                                          | `deployment_id` or `process_id`                                                                 |
| Logs: `lines`                                                                  | `limit`, plus `from`, `to`, `search`, `filters`, `order`. Deployment logs need `deployment_id`. |
| `applications.create`: `repository`, `branch`, `location`                      | `repo_url`, `default_branch`, `cluster_id`, `source`                                            |
| `static-sites.create`: `repository`, `branch`, `publish_directory`, `location` | `repo_url`, `default_branch`, `published_directory`                                             |
| `databases.create`: `location`, `resource_type`                                | `cluster_id`, `resource_type_id`, `db_name`, `db_password`                                      |
| `databases.reset-password`                                                     | Needs `new_password`                                                                            |
| `deployments.start`: `tag`                                                     | `commit_sha` or `docker_image`                                                                  |
| `deployments.rollback`: `deployment_id`                                        | Removed                                                                                         |
| `processes.create`: `name`, `command`, `size`, `pod_count`                     | `display_name`, `type`, `entrypoint`, `resource_type_id`, `scaling_strategy`                    |
| `applications.domains.add`: `hostname`                                         | `domain_name`                                                                                   |
| `docker-registries`: `display_name`, `registry_url`, `password`                | `name`, `registry`, `secret`                                                                    |
| `webhooks`: `url`, `events`                                                    | `endpoint`, `allowed_events`                                                                    |
| `load-balancers.create`: `location`                                            | `type`                                                                                          |
| `load-balancers.destinations.add`: `target_id`                                 | `service_type`, `service_id`                                                                    |
| `pipelines` and `projects`: `name`                                             | `display_name`                                                                                  |
| Results that were arrays                                                       | `{ "items": [...] }`                                                                            |
| Resource `sevalla://company/{id}/users`                                        | `sevalla://users`                                                                               |
| HTTP sessions (`Mcp-Session-Id`)                                               | Stateless. `GET` and `DELETE` on `/mcp` return 405.                                             |
| HTTP requests with any `Origin`                                                | Only pages on this machine                                                                      |

### Added

- 143 tools, so that every operation of the Sevalla v3 API has one except the process terminal and device-code sign-in.
- MCP 2026-07-28 support, while 2025-era clients keep working.
- Output schemas, structured results, titles and annotations on every tool.
- `SEVALLA_TOOLSETS` and `SEVALLA_READ_ONLY` to limit the tools offered.
- Project and load balancer resources, ID completion, and the `debug-application` and `restore-database` prompts.

### Changed

- Moved from `@modelcontextprotocol/sdk` to `@modelcontextprotocol/server` 2.6.0 and `@modelcontextprotocol/node` 2.1.3.
- The client retries rate limits, and gateway or network errors only for requests that are safe to repeat. It times out after 30 seconds.
- The HTTP body limit is 1 MB.

### Fixed

- Empty responses such as 204 are reported as success. They were reported as errors after the change had happened.
- `sevalla.validate` uses `GET`.
- Inputs that did not match the API were corrected.

### Security

- Path parameters are encoded, and `.` and `..` are refused.
- The client does not follow redirects, so the API key is not sent elsewhere.
- HTTP mode checks the `Host` header on loopback binds and rejects foreign browser origins.

## [1.1.0] - 2026-12-26

Dependency release. Tools, resources and prompts are unchanged.

### Changed

- Updated runtime dependencies: `@modelcontextprotocol/sdk` 1.32.3, `express-rate-limit` 8.7.6, `helmet` 9.0.0 and `dotenv` 18.0.10.
- Updated development tooling, including TypeScript 6, Vitest 5, ESLint 10.17 and tsup 9, and the pinned GitHub Actions.

### Security

- Refreshed the lockfile to resolve a critical and two high advisories in `cross-spawn` (GHSA-ghv9-86vm-4v8m, GHSA-m6qr-m48x-3xhh, GHSA-w3gc-668g-rf8f) and a low advisory in `hono` (GHSA-fchq-xxfc-3c5m). `pnpm audit` reports no known vulnerabilities.

## [1.0.1] - 2026-11-26

Dependency-only maintenance release. No changes to tools, resources, prompts, or server instructions.

### Changed

- Updated runtime dependencies within their current major versions: `@modelcontextprotocol/sdk` 1.32.2, `zod` 4.6.7, `express` 5.3, `express-rate-limit` 8.7, `helmet` 8.3, `dotenv` 17.4.
- HTTP transport: the rate limiter now uses express-rate-limit's `limit` option (renamed from `max` in v7). Behavior is unchanged.

### Security

- Resolved all known advisories in production dependencies (`pnpm audit --prod`: 75 → 0). This covers `@modelcontextprotocol/sdk`, `zod`, express's transitive dependencies (`path-to-regexp`, `proxy-addr`, `body-parser`, `qs`), `ip-address`, `hono`, and `fast-uri`.

## [1.0.0] - 2026-03-12

### Added

- Migrated to Sevalla API v3 with expanded tool coverage

### Fixed

- Added missing company ID validation to all company-scoped tools
- Fixed minimatch override to resolve ReDoS vulnerabilities (CVE)
- Achieved 100% test coverage and fixed vulnerable dependencies

## [0.1.0] - 2026-02-22

### Added

- Initial release of the Sevalla MCP server.
- **29 MCP tools** covering applications, deployments, processes, networking, databases, static sites, pipelines, and company management.
- **8 MCP resources** for browsing Sevalla infrastructure.
- **3 MCP prompts** for guided deployment, database creation, and API key setup workflows.
- HTTP (Streamable HTTP) and stdio transport modes.
- Bearer token authentication via `SEVALLA_API_KEY`.

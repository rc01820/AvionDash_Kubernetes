# Datadog — Kubernetes Chaos Detection Guide
## Avion Dash APM · Apache · Python · MySQL · Kubernetes

---

## Overview

This guide configures Datadog to monitor the full Avion Dash three-tier stack
(Apache web, Python/FastAPI app, MySQL/Redis db) running on Kubernetes, and to
detect every chaos injection available in the Avion Dash chaos panel.

**Two setup paths are documented for every monitor:**

- **Manual (UI)** — click-by-click instructions in the Datadog web console.
  Good for one-off monitors, learning the platform, or quick validation.
- **Terraform** — infrastructure-as-code definitions using the official
  `DataDog/datadog` provider. Good for repeatable deployments, GitOps
  workflows, and managing many monitors consistently.

You can mix both approaches — for example, set up the Agent manually but
manage monitors via Terraform.

---

## Tag Strategy

All resources in this guide use a consistent set of Datadog tags. Tags let you
filter dashboards, scope monitors, route alerts, and suppress downtime across
logical groups.

| Tag | Value | Applied To | Purpose |
|-----|-------|-----------|---------|
| `cluster` | `avion-k8s` | All resources | Identify the cluster |
| `env` | `production` | All resources | Environment filter |
| `app` | `avion-dash` | All resources | Application filter |
| `team` | `platform` | All resources | Ownership |
| `tier` | `web` / `app` / `db` | Per-tier monitors | Three-tier scoping |
| `service` | `apache` / `python` / `mysql` / `redis` | Service monitors | Service-level scoping |
| `chaos` | `pod-kill`, `cpu-hog`, etc. | Chaos monitors | Chaos type filter |
| `component` | `etcd`, `coredns`, `apiserver` | K8s component monitors | Component scoping |
| `severity` | `critical` / `high` / `medium` | All monitors | Alert routing |

The Datadog Agent is configured to emit `cluster:avion-k8s`, `env:production`,
`app:avion-dash`, and `team:platform` on every metric, log, and trace it ships,
so all monitors and dashboards automatically inherit these tags.

---

## Part 1 — Datadog Agent Installation

### 1.1 Add the Datadog Helm Repository

```bash
helm repo add datadog https://helm.datadoghq.com
helm repo update
```

### 1.2 Store API Keys as a Kubernetes Secret

```bash
kubectl create namespace datadog

kubectl create secret generic datadog-secret \
  --from-literal api-key=<YOUR_DATADOG_API_KEY> \
  --from-literal app-key=<YOUR_DATADOG_APP_KEY> \
  -n datadog
```

You can find your API key and App key at:
**Datadog → Organization Settings → API Keys / Application Keys**

### 1.3 Create the Helm Values File

Save as `datadog-values.yaml`. Every feature needed to detect Avion Dash chaos
injections is enabled here.

```yaml
datadog:
  apiKeyExistingSecret: datadog-secret
  appKeyExistingSecret: datadog-secret

  # Cluster identity — used as tag: cluster:avion-k8s on all metrics
  clusterName: avion-k8s

  # Global tags applied to every metric, log, and trace
  tags:
    - "cluster:avion-k8s"
    - "env:production"
    - "app:avion-dash"
    - "team:platform"

  # Kubelet integration (required for node-level metrics)
  kubelet:
    tlsVerify: false

  # APM — traces from Python FastAPI, Apache
  apm:
    portEnabled: true

  # Log collection from all containers
  logs:
    enabled: true
    containerCollectAll: true

  # Process agent — detects stress-ng, rogue processes
  processAgent:
    enabled: true
    processCollection: true

  # Network performance monitoring — detects packet drops, DNS failures
  networkMonitoring:
    enabled: true

  # Runtime security — detects abnormal syscalls from chaos tools
  securityAgent:
    runtime:
      enabled: true

  # Cluster-level checks via the Cluster Agent
  clusterChecks:
    enabled: true

  # Enable the kubernetes_state integration (pod phases, node conditions, PVCs)
  kubeStateMetricsEnabled: true

clusterAgent:
  enabled: true
  replicas: 2
  metricsProvider:
    enabled: true

# DaemonSet — one agent on every node including master
agents:
  tolerations:
    - operator: Exists

rbac:
  create: true
```

### 1.4 Install the Agent

```bash
helm install datadog-agent datadog/datadog \
  -f datadog-values.yaml \
  --namespace datadog

# Watch pods come up (one per node + cluster agent)
kubectl get pods -n datadog -w
```

### 1.5 Verify the Agent

```bash
# Agent status
kubectl exec -n datadog \
  $(kubectl get pod -n datadog -l app=datadog -o name | head -1) \
  -- agent status

# Confirm kubernetes_state check is active
kubectl exec -n datadog \
  $(kubectl get pod -n datadog -l app=datadog -o name | head -1) \
  -- agent check kubernetes_state

# Confirm metrics are tagged correctly
# In Datadog → Metrics Explorer, search for:
# kubernetes.cpu.usage.total{cluster:avion-k8s}
```

---

## Part 2 — Terraform Setup

### 2.1 What Terraform Does Here

Terraform is used to manage Datadog monitors, dashboards, and downtime
schedules as code. The benefits over the UI are:

- **Reproducibility** — destroy and recreate your entire monitoring stack
  in one command
- **Version control** — monitor definitions live in Git alongside your
  application code
- **Drift detection** — `terraform plan` shows if someone manually changed
  a monitor in the UI without updating the code
- **Bulk changes** — update thresholds, tags, or notification channels
  across all monitors in a single commit
- **Review workflow** — monitor changes go through pull requests like any
  other code change

### 2.2 Directory Structure

Organise your Terraform code like this:

```
datadog/
├── main.tf               # Provider config and backend
├── variables.tf          # Input variables (API keys, thresholds)
├── terraform.tfvars      # Your actual values (keep out of Git)
├── outputs.tf            # Monitor IDs, dashboard URLs
├── monitors_web.tf       # Apache web tier monitors
├── monitors_app.tf       # Python app tier monitors
├── monitors_db.tf        # MySQL/Redis db tier monitors
├── monitors_k8s.tf       # Kubernetes infra monitors
├── monitors_chaos.tf     # Chaos-specific composite monitors
├── dashboard.tf          # Avion Dash unified dashboard
└── downtime.tf           # Scheduled downtime for chaos windows
```

### 2.3 Provider Configuration — main.tf

```hcl
terraform {
  required_version = ">= 1.5"

  required_providers {
    datadog = {
      source  = "DataDog/datadog"
      version = "~> 3.30"
    }
  }

  # Optional: store state remotely so your team shares it
  # backend "s3" {
  #   bucket = "your-terraform-state"
  #   key    = "datadog/avion-k8s/terraform.tfstate"
  #   region = "us-east-1"
  # }
}

provider "datadog" {
  api_key = var.datadog_api_key
  app_key = var.datadog_app_key
  # api_url = "https://api.datadoghq.eu/" # Uncomment for EU site
}
```

### 2.4 Variables — variables.tf

```hcl
variable "datadog_api_key" {
  description = "Datadog API key"
  type        = string
  sensitive   = true
}

variable "datadog_app_key" {
  description = "Datadog application key"
  type        = string
  sensitive   = true
}

variable "cluster_name" {
  description = "Kubernetes cluster name used as a Datadog tag"
  type        = string
  default     = "avion-k8s"
}

variable "env" {
  description = "Environment tag value"
  type        = string
  default     = "production"
}

variable "slack_channel" {
  description = "Slack channel handle for alerts"
  type        = string
  default     = "@slack-platform-alerts"
}

variable "pagerduty_handle" {
  description = "PagerDuty handle for critical alerts"
  type        = string
  default     = "@pagerduty-critical"
}
```

### 2.5 Values File — terraform.tfvars

```hcl
# DO NOT commit this file to Git — add terraform.tfvars to .gitignore
datadog_api_key  = "your-api-key-here"
datadog_app_key  = "your-app-key-here"
slack_channel    = "@slack-avion-platform"
pagerduty_handle = "@pagerduty-avion-critical"
```

### 2.6 Shared Local Values

Add this locals block to `main.tf` — it defines the common tags used by every
monitor and avoids repeating them:

```hcl
locals {
  common_tags = [
    "cluster:${var.cluster_name}",
    "env:${var.env}",
    "app:avion-dash",
    "team:platform",
  ]

  web_tags   = concat(local.common_tags, ["tier:web",   "service:apache"])
  app_tags   = concat(local.common_tags, ["tier:app",   "service:python"])
  db_tags    = concat(local.common_tags, ["tier:db",    "service:mysql"])
  redis_tags = concat(local.common_tags, ["tier:db",    "service:redis"])
  k8s_tags   = concat(local.common_tags, ["component:kubernetes"])
}
```

### 2.7 Initialise and Apply

```bash
cd datadog/

# Download the Datadog provider
terraform init

# Preview what will be created — no changes made
terraform plan

# Create all monitors, dashboards, and downtime schedules
terraform apply

# Verify
terraform show
```

### 2.8 Useful Terraform Commands

```bash
# Plan without applying
terraform plan -out=tfplan

# Apply a saved plan
terraform apply tfplan

# Import an existing Datadog monitor into Terraform state
terraform import datadog_monitor.apache_pod_kill 12345678

# Destroy all managed resources (use with caution)
terraform destroy

# Target a single resource
terraform apply -target=datadog_monitor.apache_pod_kill

# Show current state
terraform state list
terraform state show datadog_monitor.apache_pod_kill
```

---

## Part 3 — Apache Web Tier Monitors

### Monitor W1 — Apache Pod Kill

**Detects:** Running pods in `avion-web` dropped below threshold — Apache
ingress pods were force-deleted.

#### Manual UI Setup

1. Go to **Monitors → New Monitor → Metric**
2. **Define the metric:**
   - Metric: `kubernetes_state.pod.status_phase`
   - Filter: `phase:running` `namespace:avion-web` `cluster:avion-k8s`
   - Aggregation: `sum` / `last 2 minutes`
3. **Set alert conditions:**
   - Alert threshold: `< 2`
   - Warning threshold: `< 4`
4. **Notify:** Add `@slack-platform-alerts` to the message body
5. **Tags:** `cluster:avion-k8s` `env:production` `app:avion-dash`
   `tier:web` `service:apache` `chaos:apache-kill` `severity:high`
6. Click **Create**

#### Terraform

```hcl
# monitors_web.tf

resource "datadog_monitor" "apache_pod_kill" {
  name    = "[CHAOS][WEB] Apache Ingress Pods Killed — avion-web"
  type    = "metric alert"

  message = <<-EOT
    💥 **Apache Pod Kill Detected**

    Running Apache ingress pods in `avion-web` dropped below {{threshold}}.
    Current count: **{{value}}**

    **Likely cause:** `apache-kill` chaos injection or OOMKill.

    **Triage:**
    ```
    kubectl get pods -n avion-web
    kubectl describe pod -n avion-web <pod-name>
    kubectl get events -n avion-web --sort-by='.lastTimestamp'
    ```

    ${var.slack_channel} ${var.pagerduty_handle}
  EOT

  query = "min(last_2m):sum:kubernetes_state.pod.status_phase{phase:running,namespace:avion-web,cluster:${var.cluster_name}} < 2"

  monitor_thresholds {
    critical = 2
    warning  = 4
  }

  notify_no_data    = true
  no_data_timeframe = 3
  renotify_interval = 10

  tags = concat(local.web_tags, ["chaos:apache-kill", "severity:high"])
}
```

---

### Monitor W2 — Apache CPU Saturation

**Detects:** CPU usage in `avion-web` namespace exceeds 90% — likely
`apache-cpu` chaos (stress-ng) or runaway Apache worker processes.

#### Manual UI Setup

1. **Monitors → New Monitor → Metric**
2. Metric: `kubernetes.cpu.usage.total`
   Filter: `namespace:avion-web` `cluster:avion-k8s`
   Aggregation: `avg by host` / `last 3 minutes`
3. Alert: `> 90` | Warning: `> 75`
4. Tags: `cluster:avion-k8s` `tier:web` `service:apache` `chaos:apache-cpu`

#### Terraform

```hcl
resource "datadog_monitor" "apache_cpu_hog" {
  name    = "[CHAOS][WEB] Apache CPU Saturation — avion-web"
  type    = "metric alert"

  message = <<-EOT
    🔥 **Apache CPU Hog Detected**

    CPU usage in `avion-web` on `{{host.name}}` exceeded {{threshold}}%.
    Current: **{{value}}%**

    **Triage:**
    ```
    kubectl top pods -n avion-web --sort-by=cpu
    kubectl get pods -n avion-web | grep stress
    kubectl delete pod stress-web -n avion-web --grace-period=0 --force
    ```

    ${var.slack_channel}
  EOT

  query = "avg(last_3m):avg:kubernetes.cpu.usage.total{namespace:avion-web,cluster:${var.cluster_name}} by {host} > 90"

  monitor_thresholds {
    critical = 90
    warning  = 75
  }

  tags = concat(local.web_tags, ["chaos:apache-cpu", "severity:medium"])
}
```

---

### Monitor W3 — TLS Certificate Missing

**Detects:** TLS secret deleted from `avion-web` — HTTPS endpoints return 503.

#### Manual UI Setup

1. **Monitors → New Monitor → Log**
2. Search query:
   `source:kubernetes namespace:avion-web "secret" "deleted" cluster:avion-k8s`
3. Alert when count > 0 in last 1 minute
4. Tags: `cluster:avion-k8s` `tier:web` `chaos:tls-expire`

#### Terraform

```hcl
resource "datadog_monitor" "tls_secret_missing" {
  name    = "[CHAOS][WEB] TLS Secret Deleted — avion-web HTTPS Down"
  type    = "log alert"

  message = <<-EOT
    🔒 **TLS Secret Deleted in avion-web**

    The TLS certificate secret has been removed. HTTPS is returning 503.

    **Triage:**
    ```
    kubectl get secrets -n avion-web | grep tls
    # Recreate if missing:
    kubectl create secret tls avion-tls \
      --cert=path/to/cert.pem --key=path/to/key.pem -n avion-web
    ```

    ${var.slack_channel}
  EOT

  query = "logs(\"source:kubernetes namespace:avion-web \\\"tls\\\" \\\"delete\\\" cluster:${var.cluster_name}\").index(\"*\").rollup(\"count\").last(\"2m\") > 0"

  tags = concat(local.web_tags, ["chaos:tls-expire", "severity:high"])
}
```

---

## Part 4 — Python App Tier Monitors

### Monitor A1 — FastAPI CrashLoopBackOff

**Detects:** Containers in `avion-app` in `CrashLoopBackOff` waiting state —
the `python-crash` chaos injection or a bad deployment.

#### Manual UI Setup

1. **Monitors → New Monitor → Metric**
2. Metric: `kubernetes_state.container.status_report.count.waiting`
   Filter: `reason:CrashLoopBackOff` `namespace:avion-app` `cluster:avion-k8s`
   Aggregation: `sum` / `last 2 minutes`
3. Alert: `> 0` | Warning: none
4. Tags: `cluster:avion-k8s` `tier:app` `service:python` `chaos:python-crash`

#### Terraform

```hcl
# monitors_app.tf

resource "datadog_monitor" "fastapi_crashloop" {
  name    = "[CHAOS][APP] FastAPI CrashLoopBackOff — avion-app"
  type    = "metric alert"

  message = <<-EOT
    💀 **FastAPI CrashLoopBackOff Detected**

    Containers in `avion-app` are in CrashLoopBackOff.
    Count: **{{value}}**

    **Likely cause:** `python-crash` chaos injection (bad env var CRASH_ON_INIT).

    **Triage:**
    ```
    kubectl get pods -n avion-app
    kubectl describe pod -n avion-app <pod> | grep -A10 "Last State"
    kubectl logs -n avion-app <pod> --previous
    # Heal:
    kubectl set env deployment/flight-api -n avion-app CRASH_ON_INIT-
    ```

    ${var.slack_channel} ${var.pagerduty_handle}
  EOT

  query = "max(last_2m):sum:kubernetes_state.container.status_report.count.waiting{reason:crashloopbackoff,namespace:avion-app,cluster:${var.cluster_name}} > 0"

  monitor_thresholds {
    critical = 0
  }

  notify_no_data    = false
  renotify_interval = 5

  tags = concat(local.app_tags, ["chaos:python-crash", "severity:critical"])
}
```

---

### Monitor A2 — Python OOMKill

**Detects:** Containers in `avion-app` restart count spikes — Python process
killed by the OOMKiller.

#### Manual UI Setup

1. **Monitors → New Monitor → Metric**
2. Metric: `kubernetes_state.container.restarts`
   Filter: `namespace:avion-app` `cluster:avion-k8s`
   Aggregation: `max by {pod_name}` / `last 5 minutes`
3. Alert: `> 3` | Warning: `> 1`
4. Tags: `cluster:avion-k8s` `tier:app` `chaos:python-oom`

#### Terraform

```hcl
resource "datadog_monitor" "python_oomkill" {
  name    = "[CHAOS][APP] Python OOMKill — avion-app Container Restarts"
  type    = "metric alert"

  message = <<-EOT
    🧠 **Python OOMKill Detected**

    Pod `{{pod_name.name}}` in `avion-app` has restarted {{value}} times.

    **Likely cause:** `python-oom` chaos injection — memory leak process.

    **Triage:**
    ```
    kubectl top pods -n avion-app --sort-by=memory
    kubectl get pods -n avion-app | grep oom
    kubectl delete pod oom-app -n avion-app --grace-period=0 --force
    kubectl describe pod -n avion-app <pod> | grep -i "OOMKilled"
    ```

    ${var.slack_channel}
  EOT

  query = "max(last_5m):max:kubernetes_state.container.restarts{namespace:avion-app,cluster:${var.cluster_name}} by {pod_name} > 3"

  monitor_thresholds {
    critical = 3
    warning  = 1
  }

  tags = concat(local.app_tags, ["chaos:python-oom", "severity:high"])
}
```

---

### Monitor A3 — NetworkPolicy Blocking App→DB

**Detects:** MySQL connection count from `avion-app` drops to zero — the
`netpol-block` chaos injection severed egress.

#### Manual UI Setup

1. **Monitors → New Monitor → Metric**
2. Metric: `mysql.net.connections`
   Filter: `service:python` `cluster:avion-k8s`
   Aggregation: `min` / `last 3 minutes`
3. Alert: `< 1` | Warning: `< 5`
4. Tags: `cluster:avion-k8s` `tier:app` `chaos:netpol-block`

#### Terraform

```hcl
resource "datadog_monitor" "netpol_app_db" {
  name    = "[CHAOS][APP] NetworkPolicy Blocking App→DB Connections"
  type    = "metric alert"

  message = <<-EOT
    🔌 **NetworkPolicy Block Detected**

    MySQL connections from `avion-app` dropped to {{value}}.

    **Likely cause:** `netpol-block` chaos — deny-all egress NetworkPolicy applied.

    **Triage:**
    ```
    kubectl get networkpolicy -n avion-app
    kubectl delete networkpolicy deny-egress -n avion-app
    kubectl exec -n avion-app <pod> -- nc -zv mysql-primary 3306
    ```

    ${var.slack_channel} ${var.pagerduty_handle}
  EOT

  query = "min(last_3m):min:mysql.net.connections{service:python,cluster:${var.cluster_name}} < 1"

  monitor_thresholds {
    critical = 1
    warning  = 5
  }

  tags = concat(local.app_tags, ["chaos:netpol-block", "severity:critical"])
}
```

---

### Monitor A4 — HPA Rapid Scaling

**Detects:** `flight-api` replica count changing more than 3 times in 5
minutes — the `hpa-thrash` chaos injection.

#### Manual UI Setup

1. **Monitors → New Monitor → Metric**
2. Metric: `kubernetes_state.deployment.replicas`
   Filter: `deployment:flight-api` `cluster:avion-k8s`
   Use a **Change Alert** — change > 6 over 5 minutes
3. Alert threshold: `> 6` | Warning: `> 3`
4. Tags: `cluster:avion-k8s` `tier:app` `chaos:hpa-thrash`

#### Terraform

```hcl
resource "datadog_monitor" "hpa_thrash" {
  name    = "[CHAOS][APP] HPA Thrashing — flight-api Replica Churn"
  type    = "metric alert"

  message = <<-EOT
    📈 **HPA Thrashing Detected**

    `flight-api` replicas changed by {{value}} in the last 5 minutes.

    **Likely cause:** `hpa-thrash` chaos — stress-ng driving CPU spike.

    **Triage:**
    ```
    kubectl get hpa -n avion-app
    kubectl describe hpa flight-api -n avion-app
    kubectl top pods -n avion-app --sort-by=cpu
    kubectl delete pod hpa-stress -n avion-app --grace-period=0 --force
    ```

    ${var.slack_channel}
  EOT

  query = "change(max(last_5m),last_5m):max:kubernetes_state.deployment.replicas{deployment:flight-api,cluster:${var.cluster_name}} > 6"

  monitor_thresholds {
    critical = 6
    warning  = 3
  }

  tags = concat(local.app_tags, ["chaos:hpa-thrash", "severity:medium"])
}
```

---

## Part 5 — MySQL / Redis DB Tier Monitors

### Monitor D1 — MySQL Primary Killed

**Detects:** MySQL primary pod deleted — replica promotion in progress.

#### Manual UI Setup

1. **Monitors → New Monitor → Metric**
2. Metric: `kubernetes_state.pod.status_phase`
   Filter: `phase:running` `pod:mysql-primary*` `namespace:avion-db`
   `cluster:avion-k8s`
   Aggregation: `min` / `last 2 minutes`
3. Alert: `< 1`
4. Tags: `cluster:avion-k8s` `tier:db` `service:mysql` `chaos:mysql-kill`

#### Terraform

```hcl
# monitors_db.tf

resource "datadog_monitor" "mysql_primary_down" {
  name    = "[CHAOS][DB] MySQL Primary Pod Killed — avion-db"
  type    = "metric alert"

  message = <<-EOT
    🗄 **MySQL Primary Killed**

    No running MySQL primary pods detected in `avion-db`.
    Running count: **{{value}}**

    **Likely cause:** `mysql-kill` chaos injection.

    **Recovery steps:**
    ```
    kubectl get pods -n avion-db -l role=primary
    # Check if replica was promoted:
    kubectl exec -n avion-db mysql-replica-0 -- mysql -u root -e "SHOW SLAVE STATUS\G"
    # Check replication lag:
    kubectl exec -n avion-db mysql-replica-0 -- mysql -u root \
      -e "SHOW STATUS LIKE 'Seconds_Behind_Master'"
    ```

    ${var.slack_channel} ${var.pagerduty_handle}
  EOT

  query = "min(last_2m):sum:kubernetes_state.pod.status_phase{phase:running,pod:mysql-primary*,namespace:avion-db,cluster:${var.cluster_name}} < 1"

  monitor_thresholds {
    critical = 1
  }

  notify_no_data    = true
  no_data_timeframe = 2

  tags = concat(local.db_tags, ["chaos:mysql-kill", "severity:critical"])
}
```

---

### Monitor D2 — Redis Cache Hit Rate

**Detects:** Redis hit rate drops below 40% — `redis-flush` chaos (FLUSHALL)
caused a cold-start thundering herd.

#### Manual UI Setup

1. **Monitors → New Monitor → Metric**
2. Formula monitor:
   `redis.stats.keyspace_hits / (redis.stats.keyspace_hits + redis.stats.keyspace_misses)`
   Filter: `namespace:avion-db` `cluster:avion-k8s`
   Aggregation: `avg` / `last 5 minutes`
3. Alert: `< 0.4` | Warning: `< 0.7`
4. Tags: `cluster:avion-k8s` `tier:db` `service:redis` `chaos:redis-flush`

#### Terraform

```hcl
resource "datadog_monitor" "redis_cache_miss" {
  name    = "[CHAOS][DB] Redis Cache Hit Rate Critical — avion-db"
  type    = "metric alert"

  message = <<-EOT
    🗑 **Redis Cache Miss Storm**

    Cache hit rate dropped to **{{value}}** (threshold: {{threshold}}).
    MySQL is receiving a read storm from cold-cache requests.

    **Likely cause:** `redis-flush` chaos — FLUSHALL executed.

    **Triage:**
    ```
    kubectl exec -n avion-db $(kubectl get pod -n avion-db \
      -l app=redis-cache -o name | head -1) -- redis-cli INFO stats | grep keyspace
    kubectl top pods -n avion-db --sort-by=cpu
    ```

    ${var.slack_channel}
  EOT

  query = "avg(last_5m):(avg:redis.stats.keyspace_hits{namespace:avion-db,cluster:${var.cluster_name}} / (avg:redis.stats.keyspace_hits{namespace:avion-db,cluster:${var.cluster_name}} + avg:redis.stats.keyspace_misses{namespace:avion-db,cluster:${var.cluster_name}})) < 0.4"

  monitor_thresholds {
    critical = 0.4
    warning  = 0.7
  }

  tags = concat(local.redis_tags, ["chaos:redis-flush", "severity:high"])
}
```

---

### Monitor D3 — MySQL PVC Lost

**Detects:** PVC in `avion-db` leaves Bound phase — MySQL data volume
unbound, pods stuck Pending.

#### Manual UI Setup

1. **Monitors → New Monitor → Metric**
2. Metric: `kubernetes_state.persistentvolumeclaim.status_phase`
   Filter: `phase:lost` `namespace:avion-db` `cluster:avion-k8s`
   Aggregation: `max` / `last 3 minutes`
3. Alert: `> 0`
4. Tags: `cluster:avion-k8s` `tier:db` `chaos:pvc-break`

#### Terraform

```hcl
resource "datadog_monitor" "mysql_pvc_lost" {
  name    = "[CHAOS][DB] MySQL PVC Lost — avion-db Data Volume Unbound"
  type    = "metric alert"

  message = <<-EOT
    💾 **MySQL PVC Corruption Detected**

    A PersistentVolumeClaim in `avion-db` is in Lost phase.
    Count: **{{value}}**

    **Likely cause:** `pvc-break` chaos — PV claimRef removed.

    **Recovery:**
    ```
    kubectl get pvc -n avion-db
    kubectl get pv | grep avion-mysql
    # Re-bind the PV:
    kubectl patch pv avion-mysql-pv \
      -p '{"spec":{"claimRef":{"namespace":"avion-db","name":"mysql-data"}}}'
    ```

    ${var.slack_channel} ${var.pagerduty_handle}
  EOT

  query = "max(last_3m):sum:kubernetes_state.persistentvolumeclaim.status_phase{phase:lost,namespace:avion-db,cluster:${var.cluster_name}} > 0"

  monitor_thresholds {
    critical = 0
  }

  tags = concat(local.db_tags, ["chaos:pvc-break", "severity:critical"])
}
```

---

## Part 6 — Kubernetes Infrastructure Monitors

### Monitor K1 — etcd High Latency

**Detects:** etcd WAL fsync P99 exceeds 500ms — `etcd-latency` chaos
(tc-netem delay on port 2379) or real disk I/O contention.

#### Manual UI Setup

1. **Monitors → New Monitor → Metric**
2. Metric: `etcd.disk.wal_fsync_duration.quantile`
   Filter: `quantile:0.99` `cluster:avion-k8s`
   Aggregation: `avg` / `last 2 minutes`
3. Alert: `> 0.5` | Warning: `> 0.25`
4. Tags: `cluster:avion-k8s` `component:etcd` `chaos:etcd-latency`

#### Terraform

```hcl
# monitors_k8s.tf

resource "datadog_monitor" "etcd_latency" {
  name    = "[CHAOS][K8S] etcd WAL Fsync Latency P99 > 500ms"
  type    = "metric alert"

  message = <<-EOT
    ⏱ **etcd High Latency Detected**

    etcd WAL fsync P99 duration: **{{value}}s** (threshold: {{threshold}}s)
    API server response is degraded cluster-wide.

    **Likely cause:** `etcd-latency` chaos — tc-netem delay on port 2379.

    **Triage:**
    ```
    # Check etcd health
    kubectl exec -n kube-system etcd-MASTER_HOST -- \
      etcdctl --endpoints=https://127.0.0.1:2379 \
      --cacert=/etc/kubernetes/pki/etcd/ca.crt \
      --cert=/etc/kubernetes/pki/etcd/server.crt \
      --key=/etc/kubernetes/pki/etcd/server.key \
      endpoint health

    # Check for netem rules — run on master node:
    tc qdisc show dev eth0
    # Remove if present:
    sudo tc qdisc del dev eth0 root
    ```

    ${var.slack_channel} ${var.pagerduty_handle}
  EOT

  query = "avg(last_2m):avg:etcd.disk.wal_fsync_duration.quantile{quantile:0.99,cluster:${var.cluster_name}} > 0.5"

  monitor_thresholds {
    critical = 0.5
    warning  = 0.25
  }

  tags = concat(local.k8s_tags, ["component:etcd", "chaos:etcd-latency", "severity:critical"])
}

# Also monitor leader elections — sign of etcd instability
resource "datadog_monitor" "etcd_leader_change" {
  name    = "[CHAOS][K8S] etcd Leader Election Detected"
  type    = "metric alert"

  message = <<-EOT
    ⏱ **etcd Leader Election Occurred**

    etcd has had {{value}} leader election(s) in the last 5 minutes.
    This indicates etcd instability — possibly caused by latency injection.

    ${var.slack_channel} ${var.pagerduty_handle}
  EOT

  query = "sum(last_5m):sum:etcd.server.leader_changes_seen_total{cluster:${var.cluster_name}}.as_count() > 1"

  monitor_thresholds {
    critical = 1
  }

  tags = concat(local.k8s_tags, ["component:etcd", "chaos:etcd-latency", "severity:critical"])
}
```

---

### Monitor K2 — Node Drain / NotReady

**Detects:** A worker node leaves the Ready condition — `node-drain` chaos or
real node failure.

#### Manual UI Setup

1. **Monitors → New Monitor → Metric**
2. Metric: `kubernetes_state.node.status`
   Filter: `condition:ready` `cluster:avion-k8s`
   Aggregation: `sum` / `last 2 minutes`
3. Alert: `< 4` (adjust for your number of workers + master)
   Warning: `< 4`
4. Tags: `cluster:avion-k8s` `component:kubernetes` `chaos:node-drain`

#### Terraform

```hcl
resource "datadog_monitor" "node_not_ready" {
  name    = "[CHAOS][K8S] Node NotReady — Cluster Degraded"
  type    = "metric alert"

  message = <<-EOT
    🚧 **Node NotReady Detected**

    Only **{{value}}** of expected nodes are Ready.

    **Likely cause:** `node-drain` chaos or real node failure.

    **Triage:**
    ```
    kubectl get nodes -o wide
    kubectl describe node <node-name>
    # If drained intentionally, restore:
    kubectl uncordon <node-name>
    # Check kubelet on the affected node:
    sudo systemctl status kubelet
    sudo journalctl -fu kubelet | tail -30
    ```

    ${var.slack_channel} ${var.pagerduty_handle}
  EOT

  # Adjust the threshold to match your total node count
  query = "max(last_2m):sum:kubernetes_state.node.status{condition:ready,cluster:${var.cluster_name}} < 4"

  monitor_thresholds {
    critical = 4
    warning  = 4
  }

  tags = concat(local.k8s_tags, ["component:node", "chaos:node-drain", "severity:high"])
}
```

---

### Monitor K3 — CoreDNS Down

**Detects:** CoreDNS pods in `kube-system` drop below 1 — `coredns-kill`
chaos breaks service-to-service DNS.

#### Manual UI Setup

1. **Monitors → New Monitor → Metric**
2. Metric: `kubernetes_state.pod.status_phase`
   Filter: `phase:running` `pod:coredns*` `namespace:kube-system`
   `cluster:avion-k8s`
   Aggregation: `min` / `last 2 minutes`
3. Alert: `< 1` | Warning: `< 2`
4. Tags: `cluster:avion-k8s` `component:coredns` `chaos:coredns-kill`

#### Terraform

```hcl
resource "datadog_monitor" "coredns_down" {
  name    = "[CHAOS][K8S] CoreDNS Down — DNS Resolution Failing"
  type    = "metric alert"

  message = <<-EOT
    🌐 **CoreDNS Pods Down**

    Running CoreDNS pods: **{{value}}** (minimum: {{threshold}})
    Service-to-service DNS is failing across all namespaces.

    **Likely cause:** `coredns-kill` chaos injection.

    **Triage:**
    ```
    kubectl get pods -n kube-system -l k8s-app=kube-dns
    kubectl logs -n kube-system -l k8s-app=kube-dns --tail=50
    # CoreDNS will self-heal — check for CrashLoopBackOff:
    kubectl describe pod -n kube-system <coredns-pod>
    # Test DNS from a pod:
    kubectl exec -n avion-app <pod> -- nslookup mysql-primary.avion-db.svc.cluster.local
    ```

    ${var.slack_channel}
  EOT

  query = "min(last_2m):sum:kubernetes_state.pod.status_phase{phase:running,pod:coredns*,namespace:kube-system,cluster:${var.cluster_name}} < 1"

  monitor_thresholds {
    critical = 1
    warning  = 2
  }

  tags = concat(local.k8s_tags, ["component:coredns", "chaos:coredns-kill", "severity:high"])
}
```

---

### Monitor K4 — API Server Rate Limiting

**Detects:** kube-apiserver returning HTTP 429 responses — `api-flood` chaos
(kubectl LIST flood) or runaway controllers.

#### Manual UI Setup

1. **Monitors → New Monitor → Metric**
2. Metric: `apiserver.request.total`
   Filter: `response_code:429` `cluster:avion-k8s`
   Aggregation: `sum` as count / `last 5 minutes`
3. Alert: `> 10` | Warning: `> 5`
4. Tags: `cluster:avion-k8s` `component:apiserver` `chaos:api-flood`

#### Terraform

```hcl
resource "datadog_monitor" "apiserver_429" {
  name    = "[CHAOS][K8S] API Server Rate Limiting — 429 Responses"
  type    = "metric alert"

  message = <<-EOT
    🚦 **API Server Rate Limiting Active**

    The kube-apiserver has returned {{value}} HTTP 429 responses in 5 minutes.
    kubectl commands and controllers will experience degradation.

    **Likely cause:** `api-flood` chaos — concurrent LIST request storm.

    **Triage:**
    ```
    kubectl logs -n kube-system kube-apiserver-MASTER_HOST --tail=100 | grep "429"
    kubectl top pods --all-namespaces --sort-by=cpu | head -20
    # Kill the flood if manually injected:
    pkill -f "kubectl get pods"
    ```

    ${var.slack_channel}
  EOT

  query = "sum(last_5m):sum:apiserver.request.total{response_code:429,cluster:${var.cluster_name}}.as_count() > 10"

  monitor_thresholds {
    critical = 10
    warning  = 5
  }

  tags = concat(local.k8s_tags, ["component:apiserver", "chaos:api-flood", "severity:medium"])
}
```

---

## Part 7 — Composite Multi-Tier Chaos Monitor

This fires when chaos conditions are simultaneously active across two or more
tiers, indicating a multi-injection scenario or real cascading failure.

#### Manual UI Setup

1. **Monitors → New Monitor → Composite**
2. Add existing monitors by name and build the expression:
   `A || B || C` where A, B, C are monitors from different tiers
3. Set: Alert when **2 or more** of the component monitors are in alert state
4. Tags: `cluster:avion-k8s` `app:avion-dash` `chaos:composite`

#### Terraform

```hcl
# monitors_chaos.tf

resource "datadog_monitor" "multi_tier_chaos" {
  name    = "[CHAOS] 🚨 Multi-Tier Chaos Event — avion-k8s"
  type    = "composite"

  message = <<-EOT
    ⚡⚡ **MULTI-TIER CHAOS EVENT — IMMEDIATE ACTION REQUIRED**

    Multiple chaos conditions are simultaneously active on `${var.cluster_name}`.

    **Possible causes:**
    - Multiple chaos injections fired from Avion Dash
    - A real cascading failure (e.g. node failure triggering OOMKill chain)
    - A misconfiguration cascading across tiers

    **Immediate triage checklist:**
    ```
    kubectl get nodes -o wide
    kubectl get pods --all-namespaces --field-selector=status.phase!=Running
    kubectl get events --all-namespaces --sort-by='.lastTimestamp' | tail -30
    kubectl top nodes
    ```

    4. Open Avion Dash CHAOS tab and click **HEAL ALL** if chaos is intentional.

    ${var.slack_channel} ${var.pagerduty_handle}
  EOT

  # Reference the IDs of monitors from different tiers
  # Format: !<monitor_id> means "is in alert state"
  query = "!${datadog_monitor.apache_pod_kill.id} && !${datadog_monitor.fastapi_crashloop.id} || !${datadog_monitor.fastapi_crashloop.id} && !${datadog_monitor.mysql_primary_down.id} || !${datadog_monitor.apache_pod_kill.id} && !${datadog_monitor.mysql_primary_down.id}"

  tags = concat(local.common_tags, ["chaos:composite", "severity:critical"])
}
```

---

## Part 8 — Recommended Dashboard Layout

### Manual UI Setup

1. Go to **Dashboards → New Dashboard**
2. Name it: `Avion Dash — Full Stack Chaos Detection`
3. Add the widgets below in order

### Widget Queries

```
# 1. Cluster Node Health (Timeseries)
sum:kubernetes_state.node.status{condition:ready,cluster:avion-k8s} by {node}

# 2. Running Pods by Namespace (Timeseries)
sum:kubernetes_state.pod.status_phase{phase:running,cluster:avion-k8s} by {namespace}

# 3. Apache Web Tier RPS (Timeseries)
sum:nginx.net.request_per_s{cluster:avion-k8s,tier:web}

# 4. Python App Tier Request Latency P99 (Timeseries)
avg:trace.fastapi.request.duration{cluster:avion-k8s,tier:app,quantile:0.99}

# 5. MySQL Query Duration P99 (Timeseries)
avg:mysql.performance.query_run_time.avg{cluster:avion-k8s,tier:db}

# 6. Redis Hit Rate (Query Value)
avg:redis.stats.keyspace_hits{cluster:avion-k8s} /
  (avg:redis.stats.keyspace_hits{cluster:avion-k8s} +
   avg:redis.stats.keyspace_misses{cluster:avion-k8s})

# 7. Node CPU Usage (Heatmap)
avg:kubernetes.cpu.usage.total{cluster:avion-k8s} by {host}

# 8. etcd WAL Fsync P99 (Timeseries)
avg:etcd.disk.wal_fsync_duration.quantile{quantile:0.99,cluster:avion-k8s}

# 9. API Server Response Codes (Timeseries)
sum:apiserver.request.total{cluster:avion-k8s} by {response_code}.as_rate()

# 10. Container Restart Count (Top List)
sum:kubernetes_state.container.restarts{cluster:avion-k8s} by {pod_name}

# 11. PVC Phase (Query Value — alert if > 0)
sum:kubernetes_state.persistentvolumeclaim.status_phase{phase:lost,cluster:avion-k8s}

# 12. Active Chaos Monitors (Monitor Summary)
# Filter: tag:cluster:avion-k8s tag:chaos:*
```

### Terraform Dashboard

```hcl
# dashboard.tf

resource "datadog_dashboard" "avion_chaos" {
  title       = "Avion Dash — Full Stack Chaos Detection"
  description = "Apache / Python / MySQL three-tier chaos monitoring on avion-k8s"
  layout_type = "ordered"

  tags = local.common_tags

  widget {
    timeseries_definition {
      title = "Cluster Node Health"
      request {
        q            = "sum:kubernetes_state.node.status{condition:ready,cluster:${var.cluster_name}} by {node}"
        display_type = "line"
      }
    }
  }

  widget {
    timeseries_definition {
      title = "Running Pods by Namespace"
      request {
        q            = "sum:kubernetes_state.pod.status_phase{phase:running,cluster:${var.cluster_name}} by {namespace}"
        display_type = "bars"
      }
    }
  }

  widget {
    timeseries_definition {
      title = "etcd WAL Fsync P99"
      request {
        q            = "avg:etcd.disk.wal_fsync_duration.quantile{quantile:0.99,cluster:${var.cluster_name}}"
        display_type = "line"
      }
    }
  }

  widget {
    query_value_definition {
      title = "Lost PVCs"
      request {
        q          = "sum:kubernetes_state.persistentvolumeclaim.status_phase{phase:lost,cluster:${var.cluster_name}}"
        aggregator = "max"
      }
    }
  }
}
```

---

## Part 9 — Log Pipeline Configuration

### Manual UI Setup

1. **Logs → Pipelines → Add Pipeline**
2. Name: `Avion Dash — Kubernetes Chaos Events`
3. Filter: `source:kubernetes cluster:avion-k8s`
4. Add **Grok Parser** processor, then add these **Remapper** processors:

```
# Processor 1 — OOMKill tagging
Filter: @kubernetes.reason:OOMKilling
Action: Add tag chaos.signal:oom-kill, severity:high

# Processor 2 — Memory/Disk pressure
Filter: @kubernetes.reason:(NodeHasMemoryPressure OR NodeHasDiskPressure)
Action: Add tag chaos.signal:node-pressure, severity:critical

# Processor 3 — Pod eviction
Filter: @kubernetes.reason:Evicted
Action: Add tag chaos.signal:eviction, severity:high

# Processor 4 — DNS failure
Filter: @kubernetes.reason:(DNSConfigForming OR ServiceUnreachable)
Action: Add tag chaos.signal:dns-failure, severity:high

# Processor 5 — CrashLoopBackOff
Filter: @kubernetes.reason:BackOff
Action: Add tag chaos.signal:crashloop, severity:high
```

### Log-Based Monitors — Terraform

```hcl
resource "datadog_monitor" "oomkill_log" {
  name    = "[CHAOS][LOG] OOMKill Event Detected — avion-k8s"
  type    = "log alert"

  message = <<-EOT
    🧠 **OOMKill in Kubernetes Logs**

    An OOMKill event was detected in `${var.cluster_name}` logs.
    This may indicate `python-oom` chaos or a real memory leak.

    ${var.slack_channel}
  EOT

  query = "logs(\"source:kubernetes @kubernetes.reason:OOMKilling cluster:${var.cluster_name}\").index(\"*\").rollup(\"count\").last(\"5m\") > 2"

  tags = concat(local.common_tags, ["chaos:python-oom", "chaos.signal:oom-kill", "severity:high"])
}

resource "datadog_monitor" "crashloop_log" {
  name    = "[CHAOS][LOG] CrashLoopBackOff Events — avion-k8s"
  type    = "log alert"

  message = <<-EOT
    💀 **CrashLoopBackOff in Kubernetes Logs**

    Repeated container restart events in `${var.cluster_name}`.
    Possible `python-crash` chaos injection.

    ${var.slack_channel}
  EOT

  query = "logs(\"source:kubernetes @kubernetes.reason:BackOff cluster:${var.cluster_name}\").index(\"*\").rollup(\"count\").last(\"5m\") > 5"

  tags = concat(local.common_tags, ["chaos:python-crash", "chaos.signal:crashloop", "severity:high"])
}
```

---

## Part 10 — Notification Routing and Downtime

### Notification Channels

| Severity | Tags | Route To |
|----------|------|---------|
| CRITICAL | `severity:critical` | PagerDuty + `#platform-p1` Slack |
| HIGH | `severity:high` | `#platform-alerts` Slack |
| MEDIUM | `severity:medium` | `#platform-warnings` Slack |
| RECOVERED | any | `#platform-alerts` Slack (auto) |

### Scheduled Downtime for Chaos Windows

#### Manual UI Setup

1. **Monitors → Manage Downtime → Schedule Downtime**
2. Scope: `cluster:avion-k8s`
3. Monitor tags: `chaos:*`
4. Duration: 30 minutes
5. Message: `Planned chaos engineering session — Avion Dash`

#### API (one-off)

```bash
curl -X POST "https://api.datadoghq.com/api/v1/downtime" \
  -H "Content-Type: application/json" \
  -H "DD-API-KEY: ${DD_API_KEY}" \
  -H "DD-APPLICATION-KEY: ${DD_APP_KEY}" \
  -d '{
    "scope": ["cluster:avion-k8s"],
    "start": '$(date +%s)',
    "end": '$(( $(date +%s) + 1800 ))',
    "message": "Planned chaos engineering session — Avion Dash",
    "monitor_tags": ["cluster:avion-k8s", "app:avion-dash"]
  }'
```

#### Terraform

```hcl
# downtime.tf

resource "datadog_downtime" "chaos_window" {
  # Set active = true before a planned chaos run, false otherwise
  # Or manage via a CI/CD pipeline step

  scope = ["cluster:${var.cluster_name}"]

  monitor_tags = [
    "cluster:${var.cluster_name}",
    "app:avion-dash",
  ]

  message = "Planned chaos engineering session — Avion Dash APM"

  # Example: every Friday 18:00-19:00 UTC for regular chaos game days
  recurrence {
    type   = "weeks"
    period = 1
    week_days = ["Fri"]
  }

  start = 1700000000   # Update to your desired Unix timestamp
  end   = 1700003600
}
```

---

## Part 11 — Outputs

```hcl
# outputs.tf

output "monitor_ids" {
  description = "All Datadog monitor IDs for reference"
  value = {
    apache_pod_kill      = datadog_monitor.apache_pod_kill.id
    apache_cpu_hog       = datadog_monitor.apache_cpu_hog.id
    tls_secret_missing   = datadog_monitor.tls_secret_missing.id
    fastapi_crashloop    = datadog_monitor.fastapi_crashloop.id
    python_oomkill       = datadog_monitor.python_oomkill.id
    netpol_app_db        = datadog_monitor.netpol_app_db.id
    hpa_thrash           = datadog_monitor.hpa_thrash.id
    mysql_primary_down   = datadog_monitor.mysql_primary_down.id
    redis_cache_miss     = datadog_monitor.redis_cache_miss.id
    mysql_pvc_lost       = datadog_monitor.mysql_pvc_lost.id
    etcd_latency         = datadog_monitor.etcd_latency.id
    etcd_leader_change   = datadog_monitor.etcd_leader_change.id
    node_not_ready       = datadog_monitor.node_not_ready.id
    coredns_down         = datadog_monitor.coredns_down.id
    apiserver_429        = datadog_monitor.apiserver_429.id
    multi_tier_chaos     = datadog_monitor.multi_tier_chaos.id
    oomkill_log          = datadog_monitor.oomkill_log.id
    crashloop_log        = datadog_monitor.crashloop_log.id
  }
}

output "dashboard_url" {
  description = "Avion Dash chaos detection dashboard URL"
  value       = "https://app.datadoghq.com/dashboard/${datadog_dashboard.avion_chaos.id}"
}
```

---

## Part 12 — Quick Reference

### Chaos → Monitor Map

| Chaos Injection | Tier | Primary Monitor | Key Metric |
|----------------|------|-----------------|-----------|
| Apache Pod Kill | Web | `apache_pod_kill` | `kubernetes_state.pod.status_phase{namespace:avion-web}` |
| Apache CPU Hog | Web | `apache_cpu_hog` | `kubernetes.cpu.usage.total{namespace:avion-web}` |
| TLS Secret Delete | Web | `tls_secret_missing` | Log alert — secret delete event |
| FastAPI CrashLoop | App | `fastapi_crashloop` | `kubernetes_state.container.status_report.count.waiting{reason:crashloopbackoff}` |
| Python OOMKill | App | `python_oomkill` | `kubernetes_state.container.restarts{namespace:avion-app}` |
| NetworkPolicy Block | App | `netpol_app_db` | `mysql.net.connections{service:python}` |
| HPA Thrash | App | `hpa_thrash` | `kubernetes_state.deployment.replicas{deployment:flight-api}` |
| MySQL Primary Kill | DB | `mysql_primary_down` | `kubernetes_state.pod.status_phase{pod:mysql-primary*}` |
| Redis FLUSHALL | DB | `redis_cache_miss` | `redis.stats.keyspace_hits / total_ops` |
| MySQL PVC Corruption | DB | `mysql_pvc_lost` | `kubernetes_state.persistentvolumeclaim.status_phase{phase:lost}` |
| etcd Latency | Infra | `etcd_latency` | `etcd.disk.wal_fsync_duration.quantile{0.99}` |
| Worker Node Drain | Infra | `node_not_ready` | `kubernetes_state.node.status{condition:ready}` |
| CoreDNS Kill | Infra | `coredns_down` | `kubernetes_state.pod.status_phase{pod:coredns*}` |
| API Server Flood | Infra | `apiserver_429` | `apiserver.request.total{response_code:429}` |

### Tag Filter Examples

```
# All avion-k8s monitors
tag:cluster:avion-k8s

# Only chaos-related monitors
tag:cluster:avion-k8s tag:app:avion-dash

# Web tier only
tag:cluster:avion-k8s tag:tier:web

# Critical severity only
tag:cluster:avion-k8s tag:severity:critical

# All Apache chaos monitors
tag:cluster:avion-k8s tag:service:apache

# All currently alerting chaos monitors
tag:cluster:avion-k8s tag:app:avion-dash status:alert
```

---

*Guide version: Datadog Agent 7.x · Terraform Datadog Provider 3.30 · Kubernetes v1.30*

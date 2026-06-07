# Avion Dash APM — v3
## Apache · Python · MySQL · Kubernetes

---

## Package Contents

| File | Purpose |
|------|---------|
| `avion-dash-apm.jsx` | React dashboard (build-ready, all bugs fixed) |
| `kubernetes-rancher-install-guide.md` | Generic cluster setup — any nodes, any IPs |
| `datadog-chaos-detection-guide.md` | Full monitoring guide — manual UI + Terraform |

---

## What Changed in v3

| # | Change |
|---|--------|
| 1 | Datadog guide fully rewritten — separate Manual UI and Terraform sections for every monitor |
| 2 | Terraform setup expanded — directory structure, provider config, variables, locals, outputs |
| 3 | Consistent `avion-k8s` tag strategy documented and applied to all monitors and dashboards |
| 4 | 14 monitors updated to match Avion Dash APM chaos catalog (Apache/Python/MySQL/K8s) |
| 5 | Log-based monitors added for OOMKill and CrashLoopBackOff |
| 6 | Composite multi-tier chaos monitor added with Terraform cross-references |
| 7 | Dashboard Terraform resource added |
| 8 | Downtime scheduling added for both API and Terraform |
| 9 | Tag filter examples added for dashboards and monitor searches |
| 10 | `avion-dash-apm.jsx` bug fix from v2 retained (`color=` not `color:`) |

---

## Tag Strategy

Every Datadog resource uses these tags:

| Tag | Value |
|-----|-------|
| `cluster` | `avion-k8s` |
| `env` | `production` |
| `app` | `avion-dash` |
| `team` | `platform` |
| `tier` | `web` / `app` / `db` |
| `service` | `apache` / `python` / `mysql` / `redis` |
| `severity` | `critical` / `high` / `medium` |

---

## Quick Install Summary

### 1 — Kubernetes Cluster
See `kubernetes-rancher-install-guide.md`.
Replace `MASTER_IP`, `MASTER_HOST`, `WORKER_IP_N` with your values.
Works for any number of worker nodes.

### 2 — Build and Deploy the Dashboard

```bash
# Mac / local machine
npx create-react-app avion-dash-apm
cd avion-dash-apm
cp /path/to/avion-dash-apm.jsx src/App.js
npm run build
cat > Dockerfile <<'DOCKER'
FROM nginx:alpine
COPY build/ /usr/share/nginx/html/
EXPOSE 80
CMD ["nginx", "-g", "daemon off;"]
DOCKER
docker build -t avion-dash-apm:latest .
docker save avion-dash-apm:latest | gzip > avion-dash-apm.tar.gz

# Copy to each worker
scp avion-dash-apm.tar.gz USER@WORKER_IP:~

# On each worker
sudo ctr -n k8s.io images import ~/avion-dash-apm.tar.gz

# On master
kubectl create namespace avion-dash
kubectl apply -f - <<'K8S'
apiVersion: apps/v1
kind: Deployment
metadata:
  name: avion-dash-apm
  namespace: avion-dash
spec:
  replicas: 3
  selector:
    matchLabels:
      app: avion-dash-apm
  template:
    metadata:
      labels:
        app: avion-dash-apm
    spec:
      containers:
      - name: avion-dash-apm
        image: docker.io/library/avion-dash-apm:latest
        imagePullPolicy: Never
        ports:
        - containerPort: 80
---
apiVersion: v1
kind: Service
metadata:
  name: avion-dash-apm-svc
  namespace: avion-dash
spec:
  selector:
    app: avion-dash-apm
  type: NodePort
  ports:
    - port: 80
      targetPort: 80
      nodePort: 30081
K8S
```

Access at: `http://MASTER_IP:30081`

### 3 — Datadog Monitoring
See `datadog-chaos-detection-guide.md`.

**Manual path:** Install Agent via Helm (Part 1), then create monitors
in the Datadog UI following the step-by-step instructions in each monitor
section.

**Terraform path:** Install Agent via Helm (Part 1), then:
```bash
cd datadog/
terraform init
terraform plan
terraform apply
```

---

## Architecture

```
Internet → Apache 2.4 (avion-web) → Python/FastAPI (avion-app) → MySQL 8.0 (avion-db)
                                                               → Redis 7   (avion-db)
```

---

*Avion Dash APM v3 — Apache · Python · MySQL · Kubernetes*

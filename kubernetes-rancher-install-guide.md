# Kubernetes + Rancher Installation Guide
## Generic Edition — Deploy on Any Number of Nodes

---

## Overview

This guide installs a production-ready Kubernetes cluster with Rancher management
UI. It is written generically — substitute your own hostnames, IPs, and number of
worker nodes wherever you see placeholder values.

---

## Placeholder Reference

Throughout this guide, replace these placeholders with your actual values:

| Placeholder | Meaning | Example |
|-------------|---------|---------|
| `MASTER_IP` | IP address of your control-plane node | `10.0.0.10` |
| `MASTER_HOST` | Hostname of your control-plane node | `k8s-master` |
| `WORKER_IP_N` | IP of worker node N | `10.0.0.11` |
| `WORKER_HOST_N` | Hostname of worker node N | `k8s-worker1` |
| `YOUR_USER` | Your Linux username | `ubuntu` |
| `NODE_PORT` | NodePort you expose your app on | `30081` |

You can have **any number of worker nodes** — simply repeat the worker steps for
each one.

---

## Minimum Requirements

| Node | CPU | RAM | Disk | OS |
|------|-----|-----|------|----|
| Control plane | 4 vCPU | 8 GB | 50 GB | Ubuntu 22.04 LTS |
| Each worker | 2 vCPU | 4 GB | 30 GB | Ubuntu 22.04 LTS |

---

## PHASE 1 — Prepare ALL Nodes

Run every command in this phase on **every node** (control plane + all workers).

### 1.1 Update the system

```bash
sudo apt-get update && sudo apt-get upgrade -y
```

### 1.2 Disable swap (required by Kubernetes)

```bash
sudo swapoff -a
sudo sed -i '/ swap / s/^\(.*\)$/#\1/g' /etc/fstab

# Verify — swap line must show 0
free -h
```

### 1.3 Set hostname on each node

Run the matching command on each node:

```bash
# On the control-plane node
sudo hostnamectl set-hostname MASTER_HOST

# On each worker (repeat with WORKER_HOST_2, WORKER_HOST_3, etc.)
sudo hostnamectl set-hostname WORKER_HOST_1
```

### 1.4 Configure /etc/hosts on ALL nodes

Add every node's IP and hostname so they can resolve each other:

```bash
sudo tee -a /etc/hosts <<EOF
MASTER_IP    MASTER_HOST
WORKER_IP_1  WORKER_HOST_1
WORKER_IP_2  WORKER_HOST_2
# Add one line per additional worker
EOF
```

Verify name resolution from any node:
```bash
ping -c2 MASTER_HOST
ping -c2 WORKER_HOST_1
```

### 1.5 Load required kernel modules

```bash
sudo tee /etc/modules-load.d/containerd.conf <<EOF
overlay
br_netfilter
EOF

sudo modprobe overlay
sudo modprobe br_netfilter
```

### 1.6 Set kernel networking parameters

```bash
sudo tee /etc/sysctl.d/kubernetes.conf <<EOF
net.bridge.bridge-nf-call-ip6tables = 1
net.bridge.bridge-nf-call-iptables  = 1
net.ipv4.ip_forward                 = 1
EOF

sudo sysctl --system
```

### 1.7 Install containerd

```bash
sudo apt-get install -y curl gnupg2 software-properties-common \
  apt-transport-https ca-certificates

sudo curl -fsSL https://download.docker.com/linux/ubuntu/gpg | \
  sudo gpg --dearmor -o /etc/apt/trusted.gpg.d/docker.gpg

sudo add-apt-repository \
  "deb [arch=amd64] https://download.docker.com/linux/ubuntu $(lsb_release -cs) stable"

sudo apt-get update
sudo apt-get install -y containerd.io
```

### 1.8 Configure containerd (critical — do not skip)

```bash
# Generate default config
sudo mkdir -p /etc/containerd
sudo containerd config default | sudo tee /etc/containerd/config.toml

# Enable SystemdCgroup (required for Kubernetes)
sudo sed -i 's/SystemdCgroup = false/SystemdCgroup = true/' /etc/containerd/config.toml

# Make sure CRI plugin is NOT disabled
grep "disabled_plugins" /etc/containerd/config.toml
# If you see: disabled_plugins = ["cri"]  — fix it:
sudo sed -i 's/disabled_plugins = \["cri"\]/disabled_plugins = []/' /etc/containerd/config.toml

sudo systemctl restart containerd
sudo systemctl enable containerd

# Verify CRI socket is healthy before continuing
sudo crictl --runtime-endpoint unix:///var/run/containerd/containerd.sock info
```

---

## PHASE 2 — Install Kubernetes Packages on ALL Nodes

### 2.1 Add the Kubernetes apt repository

> Note: the repo entry must be a single unbroken line — the command below
> ensures this.

```bash
sudo mkdir -p /etc/apt/keyrings

curl -fsSL https://pkgs.k8s.io/core:/stable:/v1.30/deb/Release.key | \
  sudo gpg --dearmor -o /etc/apt/keyrings/kubernetes-apt-keyring.gpg

echo 'deb [signed-by=/etc/apt/keyrings/kubernetes-apt-keyring.gpg] https://pkgs.k8s.io/core:/stable:/v1.30/deb/ /' | sudo tee /etc/apt/sources.list.d/kubernetes.list

sudo apt-get update
```

Verify the file has exactly one line:
```bash
cat /etc/apt/sources.list.d/kubernetes.list
```

### 2.2 Install kubeadm, kubelet, kubectl

```bash
sudo apt-get install -y kubelet kubeadm kubectl
sudo apt-mark hold kubelet kubeadm kubectl
sudo systemctl enable --now kubelet
```

---

## PHASE 3 — Initialise the Control Plane (MASTER ONLY)

### 3.1 Confirm your master's real IP

```bash
ip addr show | grep "inet " | grep -v 127.0.0.1
```

Use the IP shown here for `MASTER_IP` in the next step. If it does not match
what you set in `/etc/hosts`, update `/etc/hosts` before continuing.

### 3.2 Pull control-plane images

```bash
sudo kubeadm config images pull
```

### 3.3 Initialise the cluster

```bash
sudo kubeadm init \
  --pod-network-cidr=10.244.0.0/16 \
  --control-plane-endpoint=MASTER_HOST \
  --apiserver-advertise-address=MASTER_IP \
  --v=5
```

> **Save the `kubeadm join` command** printed at the end. You will run it on
> every worker. If you lose it, regenerate it later with:
> `kubeadm token create --print-join-command`

### 3.4 Configure kubectl for your user

```bash
mkdir -p $HOME/.kube
sudo cp /etc/kubernetes/admin.conf $HOME/.kube/config
sudo chown $(id -u):$(id -g) $HOME/.kube/config
```

Verify kubectl works (no sudo needed):
```bash
kubectl get nodes
```

### 3.5 Install the Flannel CNI network plugin

```bash
kubectl apply -f \
  https://github.com/flannel-io/flannel/releases/latest/download/kube-flannel.yml
```

Wait for the control plane to become Ready:
```bash
kubectl get nodes -w
# Ctrl-C once MASTER_HOST shows Ready
```

---

## PHASE 4 — Join Worker Nodes (EACH WORKER)

On **each worker node**, run the join command from Phase 3.3:

```bash
sudo kubeadm join MASTER_HOST:6443 \
  --token <your-token> \
  --discovery-token-ca-cert-hash sha256:<your-hash>
```

Then on the **master**, verify all nodes joined:

```bash
kubectl get nodes -o wide
```

All nodes should show `Ready`. This may take 60–90 seconds per worker.

---

## PHASE 5 — Configure kubectl After Reboot or New Shell

If kubectl ever returns `connection refused`, your kubeconfig is not loaded:

```bash
mkdir -p $HOME/.kube
sudo cp /etc/kubernetes/admin.conf $HOME/.kube/config
sudo chown $(id -u):$(id -g) $HOME/.kube/config
```

To make this automatic on every login:
```bash
echo 'export KUBECONFIG=$HOME/.kube/config' >> ~/.bashrc
source ~/.bashrc
```

---

## PHASE 6 — Install Rancher (MASTER ONLY)

### 6.1 Install Helm

```bash
curl https://raw.githubusercontent.com/helm/helm/main/scripts/get-helm-3 | bash
helm version
```

### 6.2 Add Helm repositories

```bash
helm repo add rancher-latest https://releases.rancher.com/server-charts/latest
helm repo add jetstack https://charts.jetstack.io
helm repo update
```

### 6.3 Install cert-manager

```bash
kubectl apply -f \
  https://github.com/cert-manager/cert-manager/releases/download/v1.14.4/cert-manager.crds.yaml

helm install cert-manager jetstack/cert-manager \
  --namespace cert-manager \
  --create-namespace \
  --version v1.14.4

# Wait for cert-manager to be ready
kubectl get pods -n cert-manager -w
```

### 6.4 Install Rancher

```bash
kubectl create namespace cattle-system

helm install rancher rancher-latest/rancher \
  --namespace cattle-system \
  --set hostname=MASTER_HOST \
  --set replicas=1 \
  --set bootstrapPassword=ChangeMe1234!

kubectl -n cattle-system rollout status deploy/rancher
```

### 6.5 Find the Rancher NodePort

```bash
kubectl -n cattle-system patch svc rancher \
  -p '{"spec":{"type":"NodePort"}}'

kubectl -n cattle-system get svc rancher
```

Access Rancher at `https://MASTER_IP:<nodeport>` — your browser will warn
about the self-signed cert; click through and log in with:
- Username: `admin`
- Password: the value you set for `bootstrapPassword` above

**Change the password immediately after first login.**

---

## PHASE 7 — Deploy Avion Dash APM

### 7.1 Build and export the image (on your local machine)

```bash
npx create-react-app avion-dash-apm
cd avion-dash-apm
cp /path/to/avion-dash-apm.jsx src/App.js
npm run build

cat > Dockerfile <<'EOF'
FROM nginx:alpine
COPY build/ /usr/share/nginx/html/
EXPOSE 80
CMD ["nginx", "-g", "daemon off;"]
EOF

docker build -t avion-dash-apm:latest .
docker save avion-dash-apm:latest | gzip > avion-dash-apm.tar.gz
```

### 7.2 Copy image to every worker node

```bash
# Repeat for each worker
scp avion-dash-apm.tar.gz YOUR_USER@WORKER_IP_1:~
scp avion-dash-apm.tar.gz YOUR_USER@WORKER_IP_2:~
```

### 7.3 Import image on each worker node

SSH into each worker and run:

```bash
sudo ctr -n k8s.io images import ~/avion-dash-apm.tar.gz

# Verify
sudo crictl images | grep avion-dash-apm
```

### 7.4 Deploy on the master

```bash
kubectl create namespace avion-dash

cat <<EOF | kubectl apply -f -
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
        resources:
          requests:
            cpu: "100m"
            memory: "128Mi"
          limits:
            cpu: "500m"
            memory: "256Mi"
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
    - protocol: TCP
      port: 80
      targetPort: 80
      nodePort: 30081
EOF

# Watch pods start
kubectl get pods -n avion-dash -w
```

Access the dashboard at `http://MASTER_IP:30081`

### 7.5 Rolling update after code changes

```bash
# Rebuild image, re-export, re-scp to workers, re-import on each worker, then:
kubectl rollout restart deployment/avion-dash-apm -n avion-dash
kubectl rollout status deployment/avion-dash-apm -n avion-dash
```

---

## Firewall Reference

Open these ports on every node before initialising the cluster:

```bash
sudo ufw allow 6443/tcp       # Kubernetes API server
sudo ufw allow 10250/tcp      # Kubelet API
sudo ufw allow 8472/udp       # Flannel VXLAN overlay
sudo ufw allow 30000:32767/tcp # NodePort range
sudo ufw allow 2379:2380/tcp  # etcd (master only)
sudo ufw allow 443/tcp        # Rancher HTTPS (master only)
```

---

## Troubleshooting Quick Reference

| Error | Cause | Fix |
|-------|-------|-----|
| `Malformed entry` in kubernetes.list | Line break in repo entry | Delete file, re-add with single `echo` command (Phase 2.1) |
| `unknown service runtime.v1` | containerd CRI not enabled | Regenerate config, set SystemdCgroup=true, restart containerd (Phase 1.8) |
| `cannot assign requested address` on etcd | Wrong IP passed to kubeadm init | Run `ip addr show`, use the correct IP, full reset then re-init |
| `connection refused` on kubectl | kubeconfig not loaded | Copy admin.conf to ~/.kube/config (Phase 5) |
| `ImagePullBackOff` on pods | Image name mismatch | Run `crictl images`, use the exact name shown |
| `Pending` pods after drain | Node still cordoned | `kubectl uncordon WORKER_HOST_N` |
| Workers can't join | Token expired (>24h) | `kubeadm token create --print-join-command` on master |

---

## Useful Commands

```bash
# Cluster health
kubectl get nodes -o wide
kubectl get pods --all-namespaces

# Resource usage
kubectl top nodes
kubectl top pods -n avion-dash

# Generate a new join command
kubeadm token create --print-join-command

# Drain a worker for maintenance
kubectl drain WORKER_HOST_N --ignore-daemonsets --delete-emptydir-data

# Restore a drained worker
kubectl uncordon WORKER_HOST_N

# Full reset of a node (removes all Kubernetes config)
sudo kubeadm reset -f
sudo rm -rf /etc/kubernetes /var/lib/etcd /var/lib/kubelet /etc/cni/net.d
```

---

*Guide version: Kubernetes v1.30 · Rancher v2.8 · containerd 1.7 · Flannel CNI*

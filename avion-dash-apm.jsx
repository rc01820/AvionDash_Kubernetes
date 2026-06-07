import { useState, useEffect, useCallback } from "react";

// ═══════════════════════════════════════════════════════════
// DESIGN TOKENS
// ═══════════════════════════════════════════════════════════
const C = {
  web:    "#e8a020",  // Apache amber
  app:    "#3b9eff",  // Python blue
  db:     "#ff5f7e",  // MySQL rose
  infra:  "#a78bfa",  // K8s violet
  good:   "#22d3a0",
  warn:   "#f59e0b",
  crit:   "#ff3b5c",
  bg:     "#07090f",
  panel:  "rgba(255,255,255,0.025)",
  border: "rgba(255,255,255,0.06)",
};

// ═══════════════════════════════════════════════════════════
// AVIATION DATA
// ═══════════════════════════════════════════════════════════
const FLIGHTS = [
  { id:"AV1042", from:"JFK", fromCity:"New York",    to:"LHR", toCity:"London",      dep:"08:15", arr:"20:30", status:"EN ROUTE",  pct:72,  aircraft:"Boeing 777",   alt:"38,000 ft", spd:"547 kts", gate:"B14", tier:"web" },
  { id:"AV2381", from:"LAX", fromCity:"Los Angeles", to:"NRT", toCity:"Tokyo",       dep:"11:00", arr:"15:45", status:"BOARDING",  pct:0,   aircraft:"Boeing 787",   alt:"—",         spd:"—",       gate:"C22", tier:"app" },
  { id:"AV0917", from:"CDG", fromCity:"Paris",       to:"DXB", toCity:"Dubai",       dep:"06:30", arr:"13:20", status:"LANDED",    pct:100, aircraft:"Airbus A380",  alt:"—",         spd:"—",       gate:"D08", tier:"db"  },
  { id:"AV3304", from:"SIN", fromCity:"Singapore",   to:"SYD", toCity:"Sydney",      dep:"14:20", arr:"19:55", status:"EN ROUTE",  pct:41,  aircraft:"Airbus A350",  alt:"35,000 ft", spd:"512 kts", gate:"A06", tier:"web" },
  { id:"AV1155", from:"ORD", fromCity:"Chicago",     to:"FRA", toCity:"Frankfurt",   dep:"17:45", arr:"09:10", status:"DELAYED",   pct:18,  aircraft:"Boeing 767",   alt:"32,000 ft", spd:"498 kts", gate:"E11", tier:"app" },
  { id:"AV4420", from:"DFW", fromCity:"Dallas",      to:"GRU", toCity:"São Paulo",   dep:"22:00", arr:"06:40", status:"EN ROUTE",  pct:55,  aircraft:"Boeing 777",   alt:"37,000 ft", spd:"531 kts", gate:"F03", tier:"db"  },
  { id:"AV0081", from:"AMS", fromCity:"Amsterdam",   to:"JFK", toCity:"New York",    dep:"10:05", arr:"12:30", status:"EN ROUTE",  pct:88,  aircraft:"Airbus A330",  alt:"39,000 ft", spd:"558 kts", gate:"B09", tier:"web" },
  { id:"AV2209", from:"HND", fromCity:"Tokyo",       to:"ICN", toCity:"Seoul",       dep:"07:30", arr:"09:45", status:"CANCELLED", pct:0,   aircraft:"Boeing 737",   alt:"—",         spd:"—",       gate:"—",   tier:"app" },
  { id:"AV5512", from:"LHR", fromCity:"London",      to:"BOM", toCity:"Mumbai",      dep:"09:20", arr:"22:45", status:"EN ROUTE",  pct:33,  aircraft:"Boeing 787",   alt:"36,000 ft", spd:"521 kts", gate:"C17", tier:"db"  },
  { id:"AV3871", from:"SYD", fromCity:"Sydney",      to:"LAX", toCity:"Los Angeles", dep:"15:00", arr:"10:30", status:"BOARDING",  pct:0,   aircraft:"Airbus A380",  alt:"—",         spd:"—",       gate:"A14", tier:"web" },
];

const AIRPORTS = [
  { code:"JFK", name:"John F. Kennedy Intl",  city:"New York",     country:"USA",       tz:"UTC-5", gates:48, active:31, dep:14, arr:12, delay:"8 min",  wx:"⛅ 14°C", status:"NORMAL"  },
  { code:"LHR", name:"Heathrow",              city:"London",       country:"GBR",       tz:"UTC+0", gates:60, active:44, dep:18, arr:16, delay:"14 min", wx:"🌧 9°C",  status:"DELAYS"  },
  { code:"NRT", name:"Narita International",  city:"Tokyo",        country:"JPN",       tz:"UTC+9", gates:52, active:38, dep:11, arr:9,  delay:"0 min",  wx:"☀ 21°C",  status:"NORMAL"  },
  { code:"DXB", name:"Dubai International",   city:"Dubai",        country:"UAE",       tz:"UTC+4", gates:80, active:68, dep:22, arr:20, delay:"3 min",  wx:"☀ 37°C",  status:"NORMAL"  },
  { code:"CDG", name:"Charles de Gaulle",     city:"Paris",        country:"FRA",       tz:"UTC+1", gates:55, active:40, dep:16, arr:14, delay:"21 min", wx:"🌦 11°C", status:"DELAYS"  },
  { code:"SIN", name:"Changi Airport",        city:"Singapore",    country:"SGP",       tz:"UTC+8", gates:62, active:55, dep:19, arr:17, delay:"0 min",  wx:"⛅ 30°C",  status:"NORMAL"  },
  { code:"LAX", name:"Los Angeles Intl",      city:"Los Angeles",  country:"USA",       tz:"UTC-8", gates:42, active:29, dep:12, arr:11, delay:"6 min",  wx:"☀ 23°C",  status:"NORMAL"  },
];

// ═══════════════════════════════════════════════════════════
// THREE-TIER STACK  (Apache / Python / MySQL)
// ═══════════════════════════════════════════════════════════
const TIERS = {
  web: {
    id:"web", label:"WEB LAYER", tech:"Apache 2.4", color:C.web,
    ns:"avion-web", desc:"Apache httpd ingress, static assets & reverse proxy",
    icon:"🌐",
    services:[
      { name:"apache-ingress",   image:"httpd:2.4-alpine",  replicas:3, ready:3, cpu:28, mem:35, port:443,  restarts:0 },
      { name:"apache-static",    image:"httpd:2.4-alpine",  replicas:2, ready:2, cpu:15, mem:22, port:8080, restarts:0 },
      { name:"apache-balancer",  image:"httpd:2.4-alpine",  replicas:2, ready:2, cpu:19, mem:28, port:8081, restarts:1 },
    ],
    metrics:{ rps:2140, latency:42,  p99:115,  err:0.1 },
  },
  app: {
    id:"app", label:"APP LAYER", tech:"Python 3.12 / FastAPI", color:C.app,
    ns:"avion-app", desc:"FastAPI flight engine, booking service & scheduler",
    icon:"🐍",
    services:[
      { name:"flight-api",       image:"python:3.12-slim",  replicas:4, ready:4, cpu:58, mem:66, port:8000, restarts:0 },
      { name:"booking-svc",      image:"python:3.12-slim",  replicas:3, ready:3, cpu:44, mem:55, port:8001, restarts:2 },
      { name:"schedule-worker",  image:"python:3.12-slim",  replicas:2, ready:2, cpu:31, mem:42, port:8002, restarts:0 },
      { name:"notif-svc",        image:"python:3.12-slim",  replicas:2, ready:1, cpu:74, mem:88, port:8003, restarts:6 },
    ],
    metrics:{ rps:1020, latency:118, p99:390,  err:1.8 },
  },
  db: {
    id:"db", label:"DB LAYER", tech:"MySQL 8.0 + Redis 7", color:C.db,
    ns:"avion-db", desc:"MySQL primary/replica cluster + Redis session cache",
    icon:"🗄",
    services:[
      { name:"mysql-primary",    image:"mysql:8.0",         replicas:1, ready:1, cpu:62, mem:74, port:3306, restarts:0 },
      { name:"mysql-replica",    image:"mysql:8.0",         replicas:2, ready:2, cpu:34, mem:61, port:3306, restarts:0 },
      { name:"redis-cache",      image:"redis:7-alpine",    replicas:3, ready:3, cpu:18, mem:41, port:6379, restarts:0 },
      { name:"mysql-exporter",   image:"prom/mysqld-exp",   replicas:1, ready:1, cpu:5,  mem:12, port:9104, restarts:0 },
    ],
    metrics:{ rps:480,  latency:7,   p99:24,   err:0.0 },
  },
};

// ═══════════════════════════════════════════════════════════
// K8S NODES
// ═══════════════════════════════════════════════════════════
const K8S_NODES = [
  { id:"k8s-master",  role:"control-plane", ip:"192.168.1.10", cpu:38, mem:58, pods:14, status:"Ready",    uptime:"14d 6h",  k8s:"v1.30.2", os:"Ubuntu 22.04", kernel:"5.15.0-101" },
  { id:"k8s-worker1", role:"worker",        ip:"192.168.1.11", cpu:66, mem:52, pods:21, status:"Ready",    uptime:"14d 5h",  k8s:"v1.30.2", os:"Ubuntu 22.04", kernel:"5.15.0-101" },
  { id:"k8s-worker2", role:"worker",        ip:"192.168.1.12", cpu:48, mem:74, pods:19, status:"Ready",    uptime:"13d 22h", k8s:"v1.30.2", os:"Ubuntu 22.04", kernel:"5.15.0-101" },
  { id:"k8s-worker3", role:"worker",        ip:"192.168.1.13", cpu:31, mem:44, pods:18, status:"Ready",    uptime:"14d 5h",  k8s:"v1.30.2", os:"Ubuntu 22.04", kernel:"5.15.0-101" },
];

const NAMESPACES = [
  { name:"avion-web",    pods:7,  running:7,  cpu:"620m",  mem:"680Mi",  pvcs:1, svc:3, ing:1 },
  { name:"avion-app",    pods:11, running:10, cpu:"1.8c",  mem:"2.1Gi",  pvcs:0, svc:4, ing:0 },
  { name:"avion-db",     pods:7,  running:7,  cpu:"940m",  mem:"1.6Gi",  pvcs:3, svc:4, ing:0 },
  { name:"cattle-system",pods:5,  running:5,  cpu:"890m",  mem:"1.2Gi",  pvcs:0, svc:3, ing:1 },
  { name:"kube-system",  pods:11, running:11, cpu:"440m",  mem:"620Mi",  pvcs:0, svc:4, ing:0 },
  { name:"monitoring",   pods:4,  running:3,  cpu:"550m",  mem:"890Mi",  pvcs:2, svc:3, ing:1 },
];

// ═══════════════════════════════════════════════════════════
// CHAOS CATALOG
// ═══════════════════════════════════════════════════════════
const CHAOS = [
  // ── WEB (Apache) ──
  { id:"apache-kill",      tier:"web",   name:"Apache Pod Kill",       cat:"WORKLOAD",      sev:"HIGH",     color:"#ff6b2b", icon:"💥",
    desc:"Force-deletes Apache ingress pods. External HTTP/S traffic drops until K8s reschedules replacements (~30s RTO).",
    cmd:"kubectl delete pod -n avion-web -l app=apache-ingress --grace-period=0 --force",
    dd:"nginx.net.request_per_s{service:apache-ingress} == 0",
    fx:{ web:{rps:-85,lat:+400,err:+70}, app:{rps:-60,lat:+100,err:+10}, db:{rps:-20,lat:0,err:0}, podDrop:3, msg:"Apache ingress pods killed — HTTP 502 on all routes" } },

  { id:"apache-cpu",       tier:"web",   name:"Apache CPU Hog",        cat:"RESOURCE",      sev:"MEDIUM",   color:"#ff8c00", icon:"🔥",
    desc:"Injects a stress-ng sidecar into the Apache namespace, saturating CPUs and degrading request throughput.",
    cmd:"kubectl run stress-web -n avion-web --image=alexeiled/stress-ng --restart=Never -- --cpu 4 --timeout 120s",
    dd:"kubernetes.cpu.usage.total{namespace:avion-web} > 90",
    fx:{ web:{rps:-25,lat:+200,err:+8}, app:{rps:0,lat:+30,err:+2}, db:{rps:0,lat:0,err:0}, podDrop:0, msg:"CPU saturation in avion-web — Apache worker threads exhausted" } },

  { id:"tls-expire",       tier:"web",   name:"TLS Secret Delete",     cat:"NETWORK",       sev:"HIGH",     color:"#ffaa00", icon:"🔒",
    desc:"Deletes the TLS secret from avion-web, causing cert-manager to regenerate it. HTTPS returns 503 during the gap.",
    cmd:"kubectl delete secret avion-tls -n avion-web",
    dd:"tls.days_remaining{host:avion-dash} < 1",
    fx:{ web:{rps:-70,lat:+300,err:+65}, app:{rps:-10,lat:0,err:+5}, db:{rps:0,lat:0,err:0}, podDrop:0, msg:"TLS secret deleted — HTTPS 503 on avion-web ingress" } },

  // ── APP (Python / FastAPI) ──
  { id:"python-crash",     tier:"app",   name:"FastAPI CrashLoop",     cat:"WORKLOAD",      sev:"CRITICAL", color:"#ff2244", icon:"🐍",
    desc:"Patches flight-api deployment with a bad env var triggering CrashLoopBackOff. Booking flows return 503.",
    cmd:"kubectl set env deployment/flight-api -n avion-app CRASH_ON_INIT=true",
    dd:"kubernetes_state.container.status_report.count.waiting{reason:CrashLoopBackOff,namespace:avion-app} > 0",
    fx:{ web:{rps:-20,lat:+350,err:+30}, app:{rps:-90,lat:+999,err:+80}, db:{rps:-50,lat:+30,err:+5}, podDrop:4, msg:"flight-api CrashLoopBackOff — FastAPI ASGI process failing on startup" } },

  { id:"python-oom",       tier:"app",   name:"Python OOMKill",        cat:"RESOURCE",      sev:"HIGH",     color:"#cc3399", icon:"🧠",
    desc:"Deploys a memory-hungry Python script that leaks until the OOMKiller terminates the booking-svc pods.",
    cmd:"kubectl run oom-app -n avion-app --image=python:3.12-slim --restart=Never -- python -c \"x=[' '*10**7 for _ in iter(int,1)]\"",
    dd:"kubernetes_state.container.restarts{namespace:avion-app,pod:booking*} > 3",
    fx:{ web:{rps:-10,lat:+180,err:+12}, app:{rps:-55,lat:+600,err:+45}, db:{rps:-20,lat:+20,err:0}, podDrop:3, msg:"booking-svc OOMKilled — Python process exceeded memory limits" } },

  { id:"netpol-block",     tier:"app",   name:"NetworkPolicy Block",   cat:"NETWORK",       sev:"CRITICAL", color:"#ff3366", icon:"🔌",
    desc:"Applies a deny-all egress NetworkPolicy to avion-app, severing all Python→MySQL connections.",
    cmd:"kubectl apply -f - <<EOF\napiVersion: networking.k8s.io/v1\nkind: NetworkPolicy\nmetadata:\n  name: deny-egress\n  namespace: avion-app\nspec:\n  podSelector: {}\n  policyTypes: [Egress]\nEOF",
    dd:"mysql.net.connections{service:flight-api} == 0",
    fx:{ web:{rps:-15,lat:+250,err:+20}, app:{rps:-75,lat:+800,err:+70}, db:{rps:-90,lat:0,err:+5}, podDrop:0, msg:"NetworkPolicy deny-egress — all MySQL/Redis connections from avion-app severed" } },

  { id:"hpa-thrash",       tier:"app",   name:"HPA Thrash",            cat:"RESOURCE",      sev:"MEDIUM",   color:"#ff8800", icon:"📈",
    desc:"Spikes CPU in avion-app to trigger HPA rapid scale-up (4→16 replicas) then scale-down, causing scheduling churn.",
    cmd:"kubectl run hpa-stress -n avion-app --image=alexeiled/stress-ng --restart=Never -- --cpu 12 --timeout 180s",
    dd:"kubernetes_state.deployment.replicas{deployment:flight-api} changing > 3 per 5m",
    fx:{ web:{rps:+5,lat:+80,err:+3}, app:{rps:0,lat:+200,err:+8}, db:{rps:+25,lat:+40,err:0}, podDrop:0, msg:"HPA scaling event — flight-api replicas 4→14, scheduling pressure on workers" } },

  // ── DB (MySQL / Redis) ──
  { id:"mysql-kill",       tier:"db",    name:"MySQL Primary Kill",    cat:"DATABASE",      sev:"CRITICAL", color:"#ff5555", icon:"🗄",
    desc:"Kills the MySQL primary pod, forcing a replica to be promoted. Expect 30-60s of write unavailability.",
    cmd:"kubectl delete pod -n avion-db -l role=primary,app=mysql-primary --grace-period=0 --force",
    dd:"mysql.replication.seconds_behind_master > 10 OR mysql.net.connections == 0",
    fx:{ web:{rps:-10,lat:+150,err:+12}, app:{rps:-30,lat:+500,err:+40}, db:{rps:-65,lat:+400,err:+35}, podDrop:1, msg:"MySQL primary killed — replica promotion in progress (est 45s RTO)" } },

  { id:"redis-flush",      tier:"db",    name:"Redis FLUSHALL",        cat:"DATABASE",      sev:"HIGH",     color:"#ff4466", icon:"🗑",
    desc:"Flushes all Redis keys, cold-starting the session cache. Causes a thundering herd of MySQL reads.",
    cmd:"kubectl exec -n avion-db $(kubectl get pod -n avion-db -l app=redis-cache -o name | head -1) -- redis-cli FLUSHALL",
    dd:"redis.stats.keyspace_hits / (redis.stats.keyspace_hits + redis.stats.keyspace_misses) < 0.4",
    fx:{ web:{rps:0,lat:+60,err:+2}, app:{rps:0,lat:+280,err:+6}, db:{rps:+110,lat:+200,err:0}, podDrop:0, msg:"Redis FLUSHALL — cache hit rate 0%, MySQL read storm active (110% normal load)" } },

  { id:"pvc-break",        tier:"db",    name:"MySQL PVC Corruption",  cat:"STORAGE",       sev:"CRITICAL", color:"#ffdd00", icon:"💾",
    desc:"Unbinds the MySQL data PersistentVolume, leaving the pod unable to mount storage and stuck in Pending.",
    cmd:"kubectl patch pv avion-mysql-pv -p '{\"spec\":{\"claimRef\":null}}'",
    dd:"kubernetes_state.persistentvolumeclaim.status_phase{phase:Lost,namespace:avion-db} > 0",
    fx:{ web:{rps:-5,lat:+80,err:+7}, app:{rps:-20,lat:+400,err:+35}, db:{rps:-85,lat:+999,err:+75}, podDrop:2, msg:"MySQL PVC unbound — avion-db pods in Pending, data writes unavailable" } },

  // ── INFRA / K8S ──
  { id:"etcd-latency",     tier:"infra", name:"etcd Latency Inject",   cat:"CONTROL PLANE", sev:"CRITICAL", color:"#a855f7", icon:"⏱",
    desc:"Adds 500ms netem delay on the etcd port (2379) via tc, degrading API server response cluster-wide.",
    cmd:"tc qdisc add dev eth0 root netem delay 500ms 100ms distribution normal",
    dd:"etcd.disk.wal_fsync_duration.quantile{quantile:0.99} > 0.5",
    fx:{ web:{rps:-12,lat:+280,err:+8}, app:{rps:-12,lat:+280,err:+8}, db:{rps:-12,lat:+280,err:+8}, podDrop:0, msg:"etcd WAL fsync 612ms — API server degraded, kubectl commands timing out" } },

  { id:"node-drain",       tier:"infra", name:"Worker Node Drain",     cat:"NODE",          sev:"HIGH",     color:"#f59e0b", icon:"🚧",
    desc:"Cordons k8s-worker3 and drains all pods, simulating planned maintenance or node failure.",
    cmd:"kubectl drain k8s-worker3 --ignore-daemonsets --delete-emptydir-data --force",
    dd:"kubernetes_state.node.status{condition:ready,node:k8s-worker3} < 1",
    fx:{ web:{rps:-8,lat:+80,err:+4}, app:{rps:-18,lat:+140,err:+9}, db:{rps:-12,lat:+90,err:+6}, podDrop:8, msg:"k8s-worker3 cordoned and drained — 18 pods evicted, rescheduling" } },

  { id:"coredns-kill",     tier:"infra", name:"CoreDNS Kill",          cat:"NETWORK",       sev:"HIGH",     color:"#06b6d4", icon:"🌐",
    desc:"Deletes CoreDNS pods, breaking service-to-service DNS resolution across all three tiers.",
    cmd:"kubectl delete pod -n kube-system -l k8s-app=kube-dns --grace-period=0 --force",
    dd:"coredns.dns.request_duration_seconds_count == 0",
    fx:{ web:{rps:-55,lat:+500,err:+50}, app:{rps:-55,lat:+500,err:+50}, db:{rps:-30,lat:+200,err:+20}, podDrop:2, msg:"CoreDNS pods killed — DNS resolution failing across all namespaces" } },

  { id:"api-flood",        tier:"infra", name:"API Server Flood",      cat:"CONTROL PLANE", sev:"MEDIUM",   color:"#f97316", icon:"🚦",
    desc:"Floods the kube-apiserver with 500 concurrent LIST requests, triggering rate limiting (HTTP 429).",
    cmd:"for i in $(seq 1 500); do kubectl get pods --all-namespaces &; done; wait",
    dd:"apiserver.request.total{verb:LIST,code:429} > 0",
    fx:{ web:{rps:-8,lat:+120,err:+5}, app:{rps:-8,lat:+120,err:+5}, db:{rps:-8,lat:+120,err:+5}, podDrop:0, msg:"API server rate limiting active — 429 on /api/v1/pods, kubectl degraded" } },
];

// ═══════════════════════════════════════════════════════════
// HELPERS
// ═══════════════════════════════════════════════════════════
const clamp  = (v,lo,hi) => Math.max(lo,Math.min(hi,v));
const jitter = (v,a=2)   => clamp(v+(Math.random()*a*2-a),2,97);
const nowStr = ()         => { const d=new Date(); return [d.getHours(),d.getMinutes(),d.getSeconds()].map(x=>String(x).padStart(2,"0")).join(":"); };
const STATUS_C = { "EN ROUTE":C.good, "BOARDING":C.app, "LANDED":"rgba(255,255,255,0.3)", "DELAYED":C.warn, "CANCELLED":C.crit };
const SEV_C    = { CRITICAL:C.crit, HIGH:"#ff6b2b", MEDIUM:C.warn };
const TIER_C   = { web:C.web, app:C.app, db:C.db, infra:C.infra };

// ═══════════════════════════════════════════════════════════
// UI ATOMS
// ═══════════════════════════════════════════════════════════
function Pip({ on=true, pulse, color }) {
  const c = color||(on?C.good:C.crit);
  return (
    <span style={{position:"relative",display:"inline-flex",width:8,height:8,flexShrink:0}}>
      <span style={{width:8,height:8,borderRadius:"50%",background:c,display:"block",boxShadow:`0 0 5px ${c}`}}/>
      {pulse&&on&&<span style={{position:"absolute",inset:0,borderRadius:"50%",border:`1px solid ${c}`,animation:"ring 2s infinite",opacity:0}}/>}
    </span>
  );
}

function Arc({ val=0, size=76, color=C.good, label }) {
  const r=size/2-7; const ci=2*Math.PI*r;
  const d=(clamp(val,0,100)/100)*ci*0.75;
  return (
    <div style={{display:"flex",flexDirection:"column",alignItems:"center",gap:3}}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
        <circle cx={size/2} cy={size/2} r={r} fill="none" stroke="rgba(255,255,255,0.05)" strokeWidth={5}
          strokeDasharray={`${ci*0.75} ${ci}`} strokeLinecap="round" transform={`rotate(-225 ${size/2} ${size/2})`}/>
        <circle cx={size/2} cy={size/2} r={r} fill="none" stroke={color} strokeWidth={5}
          strokeDasharray={`${d} ${ci-d}`} strokeLinecap="round" transform={`rotate(-225 ${size/2} ${size/2})`}
          style={{transition:"stroke-dasharray 0.9s ease",filter:`drop-shadow(0 0 4px ${color})`}}/>
        <text x={size/2} y={size/2+2} textAnchor="middle" dominantBaseline="middle"
          fill={color} fontSize={size*0.17} fontFamily="'JetBrains Mono',monospace" fontWeight="700">
          {Math.round(val)}%
        </text>
      </svg>
      {label&&<span style={{fontFamily:"'JetBrains Mono',monospace",fontSize:8,color:"rgba(255,255,255,0.3)",letterSpacing:2,textTransform:"uppercase"}}>{label}</span>}
    </div>
  );
}

function Strip({ label, val, max, color=C.app }) {
  const p=clamp((val/max)*100,0,100);
  return (
    <div style={{marginBottom:8}}>
      <div style={{display:"flex",justifyContent:"space-between",marginBottom:3}}>
        <span style={{fontFamily:"'Syne',sans-serif",fontSize:9,color:"rgba(255,255,255,0.3)",letterSpacing:3,textTransform:"uppercase"}}>{label}</span>
        <span style={{fontFamily:"'JetBrains Mono',monospace",fontSize:10,color}}>{val}/{max}</span>
      </div>
      <div style={{height:2,background:"rgba(255,255,255,0.05)",borderRadius:1}}>
        <div style={{height:"100%",width:`${p}%`,background:color,borderRadius:1,boxShadow:`0 0 4px ${color}`,transition:"width 0.8s ease"}}/>
      </div>
    </div>
  );
}

function Card({ children, border, glow, style={} }) {
  return (
    <div style={{
      background:C.panel,border:`1px solid ${border||C.border}`,borderRadius:4,
      padding:"14px 16px",boxShadow:glow?`0 0 24px ${glow}`:undefined,...style}}>
      {children}
    </div>
  );
}

function Hed({ children, color=C.app, right }) {
  return (
    <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:12}}>
      <span style={{fontFamily:"'Syne',sans-serif",fontSize:9,color:"rgba(255,255,255,0.2)",letterSpacing:4,textTransform:"uppercase",borderLeft:`2px solid ${color}`,paddingLeft:7}}>{children}</span>
      {right}
    </div>
  );
}

function Stat({ label, value, color=C.app, big }) {
  return (
    <div style={{textAlign:"center",padding:"8px 0"}}>
      <div style={{fontFamily:"'JetBrains Mono',monospace",fontSize:big?26:16,fontWeight:"700",color,lineHeight:1}}>{value}</div>
      <div style={{fontFamily:"'Syne',sans-serif",fontSize:8,color:"rgba(255,255,255,0.22)",letterSpacing:3,marginTop:4,textTransform:"uppercase"}}>{label}</div>
    </div>
  );
}

function Badge({ label, color="#aaa" }) {
  return <span style={{fontFamily:"'Syne',sans-serif",fontSize:7,color,border:`1px solid ${color}33`,padding:"1px 6px",borderRadius:2,letterSpacing:2,textTransform:"uppercase"}}>{label}</span>;
}

// ═══════════════════════════════════════════════════════════
// FLIGHT ROW
// ═══════════════════════════════════════════════════════════
function FlightRow({ f, prog }) {
  const sc=STATUS_C[f.status]||"#aaa"; const tc=TIER_C[f.tier];
  const active=prog>0&&prog<100;
  return (
    <div style={{display:"grid",gridTemplateColumns:"88px 110px 110px 60px 60px 120px 1fr 90px 80px",
      padding:"10px 14px",borderBottom:`1px solid ${C.border}`,alignItems:"center",
      background:"rgba(255,255,255,0.008)",gap:0}}>
      <span style={{fontFamily:"'JetBrains Mono',monospace",fontSize:12,color:tc,letterSpacing:1,fontWeight:"700"}}>{f.id}</span>
      <div>
        <div style={{fontFamily:"'JetBrains Mono',monospace",fontSize:11,color:"rgba(255,255,255,0.7)"}}>{f.from}</div>
        <div style={{fontFamily:"'Syne',sans-serif",fontSize:8,color:"rgba(255,255,255,0.28)",letterSpacing:1}}>{f.fromCity}</div>
      </div>
      <div>
        <div style={{fontFamily:"'JetBrains Mono',monospace",fontSize:11,color:"rgba(255,255,255,0.7)"}}>{f.to}</div>
        <div style={{fontFamily:"'Syne',sans-serif",fontSize:8,color:"rgba(255,255,255,0.28)",letterSpacing:1}}>{f.toCity}</div>
      </div>
      <span style={{fontFamily:"'JetBrains Mono',monospace",fontSize:10,color:"rgba(255,255,255,0.45)"}}>{f.dep}</span>
      <span style={{fontFamily:"'JetBrains Mono',monospace",fontSize:10,color:"rgba(255,255,255,0.45)"}}>{f.arr}</span>
      <div style={{display:"flex",alignItems:"center",gap:6}}>
        <Pip on={f.status!=="CANCELLED"} pulse={active} color={sc}/>
        <span style={{fontFamily:"'Syne',sans-serif",fontSize:9,color:sc,letterSpacing:2}}>{f.status}</span>
      </div>
      <div style={{paddingRight:12}}>
        <div style={{height:3,background:"rgba(255,255,255,0.06)",borderRadius:2}}>
          <div style={{height:"100%",width:`${prog}%`,background:tc,borderRadius:2,boxShadow:`0 0 5px ${tc}`,transition:"width 2s linear"}}/>
        </div>
        <div style={{fontFamily:"'JetBrains Mono',monospace",fontSize:8,color:"rgba(255,255,255,0.2)",marginTop:3}}>{Math.round(prog)}%</div>
      </div>
      <span style={{fontFamily:"'JetBrains Mono',monospace",fontSize:9,color:"rgba(255,255,255,0.3)"}}>{f.alt}</span>
      <span style={{fontFamily:"'JetBrains Mono',monospace",fontSize:9,color:"rgba(255,255,255,0.3)"}}>{f.aircraft.replace("Boeing","B").replace("Airbus","A")}</span>
    </div>
  );
}

// ═══════════════════════════════════════════════════════════
// TIER BLOCK (Architecture page)
// ═══════════════════════════════════════════════════════════
function TierBlock({ tier, liveMetrics, impacted }) {
  const tm=liveMetrics||tier.metrics;
  const errC=tm.err>5?C.crit:tm.err>1?C.warn:C.good;
  const latC=tm.latency>500?C.crit:tm.latency>200?C.warn:tier.color;
  const avgCpu=Math.round(tier.services.reduce((a,s)=>a+s.cpu,0)/tier.services.length);
  const avgMem=Math.round(tier.services.reduce((a,s)=>a+s.mem,0)/tier.services.length);
  return (
    <Card border={impacted?`${tier.color}55`:C.border} glow={impacted?`${tier.color}18`:undefined}>
      {impacted&&<div style={{position:"absolute",top:0,left:0,right:0,height:2,background:`linear-gradient(90deg,transparent,${tier.color},transparent)`,borderRadius:"4px 4px 0 0",animation:"shimmer 2s infinite"}}/>}
      <div style={{display:"flex",justifyContent:"space-between",alignItems:"flex-start",marginBottom:12}}>
        <div>
          <div style={{display:"flex",alignItems:"center",gap:8,marginBottom:4}}>
            <span style={{fontSize:18}}>{tier.icon}</span>
            <span style={{fontFamily:"'Syne',sans-serif",fontSize:13,color:tier.color,fontWeight:"700",letterSpacing:2}}>{tier.label}</span>
            {impacted&&<span style={{fontSize:11,animation:"blink 0.7s infinite"}}>⚡</span>}
          </div>
          <div style={{fontFamily:"'JetBrains Mono',monospace",fontSize:9,color:"rgba(255,255,255,0.3)",marginBottom:2}}>{tier.tech}</div>
          <div style={{fontFamily:"'Syne',sans-serif",fontSize:9,color:"rgba(255,255,255,0.22)",letterSpacing:1}}>{tier.desc}</div>
        </div>
        <Pip on={!impacted} pulse={!impacted} color={impacted?C.warn:C.good}/>
      </div>

      {/* Gauges */}
      <div style={{display:"flex",justifyContent:"space-around",marginBottom:12}}>
        <Arc val={avgCpu} size={70} color={avgCpu>80?C.crit:avgCpu>65?C.warn:tier.color} label="CPU"/>
        <Arc val={avgMem} size={70} color={avgMem>80?C.crit:avgMem>70?C.warn:tier.color} label="MEM"/>
      </div>

      {/* Live metrics row */}
      <div style={{display:"grid",gridTemplateColumns:"repeat(4,1fr)",gap:4,marginBottom:12,background:"rgba(0,0,0,0.2)",borderRadius:3,padding:"8px 4px"}}>
        {[
          {l:"RPS",   v:Math.round(tm.rps),          c:tier.color},
          {l:"P50",   v:Math.round(tm.latency)+"ms",  c:latC},
          {l:"P99",   v:Math.round(tm.p99)+"ms",      c:latC},
          {l:"ERR%",  v:tm.err.toFixed(1)+"%",         c:errC},
        ].map(({l,v,c})=>(
          <div key={l} style={{textAlign:"center"}}>
            <div style={{fontFamily:"'JetBrains Mono',monospace",fontSize:12,color:c,fontWeight:"700"}}>{v}</div>
            <div style={{fontFamily:"'Syne',sans-serif",fontSize:7,color:"rgba(255,255,255,0.2)",letterSpacing:2,marginTop:2}}>{l}</div>
          </div>
        ))}
      </div>

      {/* Services */}
      <Hed color={tier.color}>PODS</Hed>
      {tier.services.map(s=>{
        const ok=s.ready===s.replicas&&s.restarts<3;
        return (
          <div key={s.name} style={{display:"flex",justifyContent:"space-between",alignItems:"center",padding:"5px 0",borderBottom:`1px solid ${C.border}`}}>
            <div style={{display:"flex",alignItems:"center",gap:6}}>
              <Pip on={ok} color={s.restarts>=3?C.crit:ok?C.good:C.warn}/>
              <span style={{fontFamily:"'JetBrains Mono',monospace",fontSize:9,color:ok?tier.color:C.warn}}>{s.name}</span>
            </div>
            <div style={{display:"flex",gap:10,alignItems:"center"}}>
              <span style={{fontFamily:"'JetBrains Mono',monospace",fontSize:9,color:ok?C.good:C.crit}}>{s.ready}/{s.replicas}</span>
              {s.restarts>0&&<span style={{fontFamily:"'JetBrains Mono',monospace",fontSize:8,color:C.warn}}>{s.restarts}↺</span>}
            </div>
          </div>
        );
      })}
    </Card>
  );
}

// ═══════════════════════════════════════════════════════════
// CHAOS CARD
// ═══════════════════════════════════════════════════════════
function ChaosCard({ c, active, onFire, onHeal }) {
  const tc=TIER_C[c.tier]||"#aaa";
  return (
    <div style={{
      background:active?`rgba(${parseInt(c.color.slice(1,3),16)},${parseInt(c.color.slice(3,5),16)},${parseInt(c.color.slice(5,7),16)},0.07)`:C.panel,
      border:`1px solid ${active?c.color+"66":C.border}`,
      borderRadius:4,padding:"13px 14px",position:"relative",transition:"all 0.3s",
    }}>
      {active&&<div style={{position:"absolute",top:0,left:0,right:0,height:2,
        background:`linear-gradient(90deg,transparent,${c.color},transparent)`,animation:"shimmer 2s infinite",borderRadius:"4px 4px 0 0"}}/>}

      <div style={{display:"flex",justifyContent:"space-between",alignItems:"flex-start",marginBottom:8}}>
        <div style={{display:"flex",alignItems:"center",gap:7}}>
          <span style={{fontSize:15}}>{c.icon}</span>
          <div>
            <div style={{fontFamily:"'JetBrains Mono',monospace",fontSize:10,color:active?c.color:"#c8d8e8",letterSpacing:0.5,marginBottom:4}}>{c.name}</div>
            <div style={{display:"flex",gap:4,flexWrap:"wrap"}}>
              <Badge label={c.tier.toUpperCase()} color={tc}/>
              <Badge label={c.sev} color={SEV_C[c.sev]||"#aaa"}/>
              <Badge label={c.cat} color="rgba(255,255,255,0.25)"/>
            </div>
          </div>
        </div>
        {active&&<div style={{width:7,height:7,borderRadius:"50%",background:c.color,animation:"blink 0.6s infinite",boxShadow:`0 0 7px ${c.color}`,flexShrink:0,marginTop:3}}/>}
      </div>

      <p style={{fontFamily:"'Syne',sans-serif",fontSize:10,color:"rgba(255,255,255,0.35)",lineHeight:1.6,marginBottom:8}}>{c.desc}</p>

      {/* kubectl */}
      <div style={{background:"rgba(0,0,0,0.35)",borderRadius:3,padding:"7px 10px",marginBottom:7,borderLeft:`2px solid rgba(255,255,255,0.1)`}}>
        <div style={{fontFamily:"'Syne',sans-serif",fontSize:7,color:"rgba(255,255,255,0.18)",letterSpacing:3,marginBottom:3}}>KUBECTL</div>
        <code style={{fontFamily:"'JetBrains Mono',monospace",fontSize:8,color:`${C.app}cc`,wordBreak:"break-all",whiteSpace:"pre-wrap",lineHeight:1.6}}>{c.cmd}</code>
      </div>

      {/* Datadog */}
      <div style={{background:"rgba(255,170,0,0.04)",borderRadius:3,padding:"6px 10px",marginBottom:10,borderLeft:"2px solid rgba(255,170,0,0.2)"}}>
        <div style={{fontFamily:"'Syne',sans-serif",fontSize:7,color:"rgba(255,170,0,0.45)",letterSpacing:3,marginBottom:3}}>DATADOG MONITOR</div>
        <code style={{fontFamily:"'JetBrains Mono',monospace",fontSize:8,color:"rgba(255,170,0,0.6)"}}>{c.dd}</code>
      </div>

      {/* Tier impact */}
      <div style={{display:"grid",gridTemplateColumns:"1fr 1fr 1fr",gap:5,marginBottom:10}}>
        {["web","app","db"].map(t=>{
          const e=c.fx[t]; const tc2=TIER_C[t];
          return (
            <div key={t} style={{background:"rgba(0,0,0,0.25)",borderRadius:3,padding:"5px 7px",border:`1px solid ${tc2}15`}}>
              <div style={{fontFamily:"'Syne',sans-serif",fontSize:7,color:tc2,letterSpacing:2,marginBottom:3}}>{t.toUpperCase()}</div>
              <div style={{fontFamily:"'JetBrains Mono',monospace",fontSize:8,color:e.err>0?C.crit:e.err<0?C.good:"rgba(255,255,255,0.2)"}}>ERR {e.err>0?"+":""}{e.err}%</div>
              <div style={{fontFamily:"'JetBrains Mono',monospace",fontSize:8,color:e.lat>200?C.warn:e.lat>0?"rgba(255,170,0,0.6)":"rgba(255,255,255,0.2)"}}>LAT {e.lat>0?"+":""}{e.lat}ms</div>
            </div>
          );
        })}
      </div>

      <div style={{display:"flex",gap:7}}>
        <button onClick={onFire} disabled={active} style={{
          flex:1,padding:"8px 0",borderRadius:3,border:"none",cursor:active?"not-allowed":"pointer",
          background:active?"rgba(255,255,255,0.04)":`linear-gradient(135deg,${c.color}dd,${c.color}88)`,
          color:active?"rgba(255,255,255,0.15)":"#fff",fontFamily:"'Syne',sans-serif",fontSize:10,
          letterSpacing:3,fontWeight:"700",transition:"all 0.2s",textTransform:"uppercase"}}>
          {active?"INJECTING…":"⚡ INJECT"}
        </button>
        {active&&<button onClick={onHeal} style={{
          flex:1,padding:"8px 0",borderRadius:3,border:`1px solid ${C.good}44`,cursor:"pointer",
          background:`${C.good}0f`,color:C.good,fontFamily:"'Syne',sans-serif",fontSize:10,
          letterSpacing:3,fontWeight:"700",transition:"all 0.2s",textTransform:"uppercase"}}>
          ✚ HEAL
        </button>}
      </div>
    </div>
  );
}

// ═══════════════════════════════════════════════════════════
// K8S NODE CARD
// ═══════════════════════════════════════════════════════════
function NodeCard({ node, nm, selected, onClick }) {
  const isDown=nm.status!=="Ready";
  const cpuC=nm.cpu>85?C.crit:nm.cpu>65?C.warn:C.app;
  const memC=nm.mem>85?C.crit:nm.mem>70?C.warn:C.good;
  return (
    <div onClick={onClick} style={{
      background:selected?"rgba(59,158,255,0.06)":isDown?"rgba(255,60,92,0.04)":C.panel,
      border:`1px solid ${selected?"rgba(59,158,255,0.4)":isDown?"rgba(255,60,92,0.4)":C.border}`,
      borderRadius:4,padding:"13px 15px",cursor:"pointer",transition:"all 0.25s",position:"relative"}}>
      {selected&&<div style={{position:"absolute",top:0,left:0,width:3,height:"100%",background:`linear-gradient(180deg,${C.app},${C.infra})`,borderRadius:"4px 0 0 4px"}}/>}
      <div style={{display:"flex",justifyContent:"space-between",alignItems:"flex-start",marginBottom:10}}>
        <div>
          <div style={{fontFamily:"'JetBrains Mono',monospace",fontSize:12,color:isDown?C.crit:C.app,letterSpacing:1,fontWeight:"700"}}>{node.id}</div>
          <div style={{display:"flex",gap:5,marginTop:4}}>
            <Badge label={node.role} color={node.role==="control-plane"?C.infra:C.app}/>
          </div>
        </div>
        <div style={{display:"flex",alignItems:"center",gap:6}}>
          <Pip on={!isDown} pulse={!isDown} color={isDown?C.crit:C.good}/>
          <span style={{fontFamily:"'JetBrains Mono',monospace",fontSize:9,color:isDown?C.crit:C.good}}>{nm.status}</span>
        </div>
      </div>
      <div style={{display:"flex",justifyContent:"space-around",marginBottom:10}}>
        <Arc val={Math.round(nm.cpu)} size={66} color={cpuC} label="CPU"/>
        <Arc val={Math.round(nm.mem)} size={66} color={memC} label="MEM"/>
      </div>
      <div style={{display:"grid",gridTemplateColumns:"1fr 1fr 1fr",gap:4}}>
        {[["IP",node.ip],["PODS",nm.pods],["UP",node.uptime]].map(([l,v])=>(
          <div key={l} style={{textAlign:"center"}}>
            <div style={{fontFamily:"'Syne',sans-serif",fontSize:7,color:"rgba(255,255,255,0.2)",letterSpacing:2}}>{l}</div>
            <div style={{fontFamily:"'JetBrains Mono',monospace",fontSize:9,color:"rgba(255,255,255,0.55)",marginTop:2}}>{v}</div>
          </div>
        ))}
      </div>
    </div>
  );
}

// ═══════════════════════════════════════════════════════════
// MAIN APP
// ═══════════════════════════════════════════════════════════
export default function AvionDash() {
  const [tab,      setTab]      = useState("overview");
  const [chaosView,setChaosView]= useState("catalog"); // catalog | log
  const [tierFilter,setTierFilter]=useState("all");
  const [nodeIdx,  setNodeIdx]  = useState(0);
  const [clock,    setClock]    = useState(new Date());

  const [tierM, setTierM] = useState({
    web:{...TIERS.web.metrics}, app:{...TIERS.app.metrics}, db:{...TIERS.db.metrics},
  });
  const [nodeM, setNodeM] = useState(K8S_NODES.map(n=>({cpu:n.cpu,mem:n.mem,pods:n.pods,status:n.status})));
  const [flightP,setFlightP]=useState(FLIGHTS.map(f=>f.pct));

  const [active,  setActive]  = useState({});
  const [cLog,    setCLog]    = useState([]);
  const [evLog,   setEvLog]   = useState([
    {t:"00:04:12",type:"Normal", tier:"web", obj:"Pod/apache-ingress-7x4k",msg:"Apache httpd started — 3/3 replicas ready"},
    {t:"00:03:51",type:"Normal", tier:"app", obj:"Pod/flight-api-9p2m",    msg:"FastAPI ASGI server online — uvicorn workers: 4"},
    {t:"00:02:44",type:"Warning",tier:"app", obj:"Pod/notif-svc-3xk2",     msg:"Back-off restarting — high memory usage 88%"},
    {t:"00:01:31",type:"Normal", tier:"db",  obj:"Pod/mysql-primary-0",    msg:"MySQL 8.0 ready — replication lag 0ms"},
    {t:"00:00:19",type:"Normal", tier:"web", obj:"Svc/apache-ingress",     msg:"LoadBalancer healthy — 2140 RPS"},
  ]);
  const [fired, setFired] = useState(0);

  // Live tick
  useEffect(()=>{
    const id=setInterval(()=>{
      setClock(new Date());
      setTierM(prev=>{
        const n={...prev};
        ["web","app","db"].forEach(tid=>{
          const base=TIERS[tid].metrics;
          const inj=Object.values(active).filter(c=>c.tier===tid||c.tier==="infra");
          const de=inj.reduce((a,c)=>a+(c.fx[tid]?.err||0),0);
          const dl=inj.reduce((a,c)=>a+(c.fx[tid]?.lat||0),0);
          const dr=inj.reduce((a,c)=>a+(c.fx[tid]?.rps||0),0);
          n[tid]={
            rps:    clamp(base.rps+dr+(Math.random()*50-25),0,4000),
            latency:clamp(base.latency+dl+(Math.random()*15-7),1,9999),
            p99:    clamp(base.p99+dl*2.5+(Math.random()*30-15),1,9999),
            err:    clamp(base.err+de+(Math.random()*0.15-0.07),0,100),
          };
        });
        return n;
      });
      setNodeM(prev=>prev.map(m=>({...m,cpu:jitter(m.cpu,2),mem:jitter(m.mem,1.5)})));
      setFlightP(prev=>prev.map((p,i)=>{
        if(["BOARDING","CANCELLED","LANDED"].includes(FLIGHTS[i].status))return p;
        return clamp(p+(Math.random()*0.35),0,100);
      }));
    },2000);
    return()=>clearInterval(id);
  },[active]);

  const fire = useCallback((chaos)=>{
    setActive(p=>({...p,[chaos.id]:chaos}));
    setFired(f=>f+1);
    const ev={t:nowStr(),type:"Warning",tier:chaos.tier,obj:`Chaos/${chaos.id}`,msg:chaos.fx.msg,fresh:true};
    setEvLog(p=>[ev,...p].slice(0,40));
    setCLog(p=>[{t:nowStr(),id:chaos.id,name:chaos.name,tier:chaos.tier,status:"ACTIVE",sev:chaos.sev,color:chaos.color},...p].slice(0,30));
  },[]);

  const heal = useCallback((id)=>{
    const ch=active[id];
    setActive(p=>{const n={...p};delete n[id];return n;});
    setEvLog(p=>[{t:nowStr(),type:"Normal",tier:ch?.tier||"infra",obj:`Chaos/${id}`,msg:`${ch?.name} healed — cluster recovering`,fresh:true},...p].slice(0,40));
    setCLog(p=>[{t:nowStr(),id,name:ch?.name,tier:ch?.tier,status:"HEALED",sev:"—",color:C.good},...p].slice(0,30));
  },[active]);

  const healAll=useCallback(()=>Object.keys(active).forEach(heal),[active,heal]);

  const activeCount=Object.keys(active).length;
  const readyNodes=nodeM.filter(n=>n.status==="Ready").length;
  const totalPods=nodeM.reduce((a,n)=>a+n.pods,0);
  const sysStatus=activeCount===0?"NOMINAL":activeCount<=2?"DEGRADED":"CRITICAL";
  const sysColor={NOMINAL:C.good,DEGRADED:C.warn,CRITICAL:C.crit}[sysStatus];
  const filteredChaos=tierFilter==="all"?CHAOS:CHAOS.filter(c=>c.tier===tierFilter);

  const TABS=[
    {id:"overview",   label:"OVERVIEW"},
    {id:"flights",    label:"FLIGHTS"},
    {id:"airports",   label:"AIRPORTS"},
    {id:"architecture",label:"ARCHITECTURE"},
    {id:"k8s",        label:"KUBERNETES"},
    {id:"chaos",      label:"CHAOS ⚡"},
    {id:"events",     label:"EVENTS"},
  ];

  return (<>
    <style>{`
      @import url('https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@400;600;700&family=Syne:wght@400;500;600;700;800&display=swap');
      *{box-sizing:border-box;margin:0;padding:0;}
      body{background:${C.bg};overflow-x:hidden;}
      ::-webkit-scrollbar{width:3px;height:3px;}
      ::-webkit-scrollbar-thumb{background:rgba(59,158,255,0.18);border-radius:2px;}
      @keyframes ring{0%{transform:scale(1);opacity:.7}100%{transform:scale(2.8);opacity:0}}
      @keyframes blink{0%,100%{opacity:1}50%{opacity:0}}
      @keyframes shimmer{0%{opacity:0.4}50%{opacity:1}100%{opacity:0.4}}
      @keyframes ticker{0%{transform:translateX(0)}100%{transform:translateX(-50%)}}
      @keyframes scan{0%{top:-4%}100%{top:106%}}
      @keyframes fadeUp{from{opacity:0;transform:translateY(8px)}to{opacity:1;transform:translateY(0)}}
      .tab{background:none;border:none;cursor:pointer;padding:10px 18px;font-family:'Syne',sans-serif;font-size:10px;letter-spacing:3px;text-transform:uppercase;transition:all .2s;border-bottom:2px solid transparent;white-space:nowrap;}
      .tab.on{color:${C.app};border-bottom-color:${C.app};}
      .tab:not(.on){color:rgba(255,255,255,0.2);}
      .tab:not(.on):hover{color:rgba(255,255,255,0.45);}
      .chip{background:none;border:1px solid;cursor:pointer;padding:4px 12px;font-family:'Syne',sans-serif;font-size:8px;letter-spacing:3px;text-transform:uppercase;transition:all .2s;border-radius:3px;}
    `}</style>

    <div style={{minHeight:"100vh",background:C.bg,color:"#d0e0f0",paddingBottom:28,
      backgroundImage:`
        radial-gradient(ellipse at 8% 0%,rgba(59,158,255,0.12) 0%,transparent 50%),
        radial-gradient(ellipse at 92% 100%,rgba(232,160,32,0.08) 0%,transparent 50%),
        repeating-linear-gradient(0deg,transparent,transparent 79px,rgba(59,158,255,0.007) 80px),
        repeating-linear-gradient(90deg,transparent,transparent 79px,rgba(59,158,255,0.007) 80px)
      `}}>

      {/* Scanline */}
      <div style={{position:"fixed",top:0,left:0,right:0,height:"2px",pointerEvents:"none",zIndex:200,
        background:"linear-gradient(180deg,transparent,rgba(59,158,255,0.06),transparent)",
        animation:"scan 12s linear infinite"}}/>

      {/* ── HEADER ── */}
      <header style={{display:"flex",justifyContent:"space-between",alignItems:"center",
        padding:"11px 24px",borderBottom:"1px solid rgba(59,158,255,0.12)",
        background:"rgba(7,9,15,0.7)",backdropFilter:"blur(16px)",
        position:"sticky",top:0,zIndex:100}}>

        <div style={{display:"flex",alignItems:"center",gap:14}}>
          {/* Logo mark */}
          <svg width="36" height="36" viewBox="0 0 60 60">
            <defs>
              <linearGradient id="lg" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor={C.app}/>
                <stop offset="100%" stopColor={C.web}/>
              </linearGradient>
            </defs>
            <polygon points="30,4 56,52 4,52" fill="none" stroke="url(#lg)" strokeWidth="2.5"
              style={{filter:"drop-shadow(0 0 8px rgba(59,158,255,0.6))"}}/>
            <polygon points="30,18 44,44 16,44" fill="rgba(59,158,255,0.1)" stroke={C.app} strokeWidth="1.2" opacity=".7"/>
            <circle cx="30" cy="34" r="3" fill={C.web} opacity=".8"/>
          </svg>
          <div>
            <div style={{fontFamily:"'Syne',sans-serif",fontSize:18,fontWeight:"800",letterSpacing:6,
              background:`linear-gradient(90deg,${C.app},${C.web})`,WebkitBackgroundClip:"text",WebkitTextFillColor:"transparent",lineHeight:1}}>
              AVION DASH
            </div>
            <div style={{fontFamily:"'JetBrains Mono',monospace",fontSize:8,color:"rgba(255,255,255,0.18)",letterSpacing:4,marginTop:3}}>
              APACHE · PYTHON · MYSQL · KUBERNETES
            </div>
          </div>
        </div>

        {/* KPIs */}
        <div style={{display:"flex",gap:28,alignItems:"center"}}>
          {[
            {l:"STATUS",   v:sysStatus,                                          c:sysColor},
            {l:"NODES",    v:`${readyNodes}/4`,                                  c:readyNodes<4?C.crit:C.app},
            {l:"PODS",     v:totalPods,                                           c:C.app},
            {l:"FLIGHTS",  v:`${FLIGHTS.filter(f=>f.status==="EN ROUTE").length} AIRBORNE`, c:C.good},
            {l:"CHAOS",    v:`${activeCount} ACTIVE`,                            c:activeCount>0?C.warn:"rgba(255,255,255,0.2)"},
          ].map(({l,v,c})=>(
            <div key={l} style={{textAlign:"center"}}>
              <div style={{fontFamily:"'Syne',sans-serif",fontSize:7,color:"rgba(255,255,255,0.2)",letterSpacing:3,textTransform:"uppercase"}}>{l}</div>
              <div style={{fontFamily:"'JetBrains Mono',monospace",fontSize:13,fontWeight:"600",color:c,marginTop:2}}>{v}</div>
            </div>
          ))}
        </div>

        {/* Clock */}
        <div style={{fontFamily:"'JetBrains Mono',monospace",fontSize:9,color:"rgba(59,158,255,0.4)",textAlign:"right"}}>
          <div>{clock.toUTCString().slice(0,16)}</div>
          <div style={{fontSize:17,fontWeight:"700",color:C.app,marginTop:2}}>
            {clock.toTimeString().slice(0,8)}<span style={{animation:"blink 1s infinite",color:C.web}}>_</span>
          </div>
        </div>
      </header>

      {/* ── CHAOS ALERT ── */}
      {activeCount>0&&(
        <div style={{background:"rgba(245,158,11,0.07)",borderBottom:"1px solid rgba(245,158,11,0.18)",
          padding:"6px 24px",display:"flex",alignItems:"center",gap:10}}>
          <div style={{width:6,height:6,borderRadius:"50%",background:C.warn,animation:"blink 0.5s infinite",boxShadow:`0 0 8px ${C.warn}`,flexShrink:0}}/>
          <span style={{fontFamily:"'Syne',sans-serif",fontSize:9,color:C.warn,letterSpacing:2}}>
            ⚡ {activeCount} CHAOS INJECTION{activeCount>1?"S":""} ACTIVE — {Object.values(active).map(c=>c.name).join(" · ")}
          </span>
          <button onClick={healAll} style={{marginLeft:"auto",background:`${C.good}10`,border:`1px solid ${C.good}33`,
            borderRadius:3,color:C.good,fontFamily:"'Syne',sans-serif",fontSize:9,letterSpacing:3,padding:"3px 14px",cursor:"pointer"}}>
            ✚ HEAL ALL
          </button>
        </div>
      )}

      {/* ── TABS ── */}
      <div style={{display:"flex",padding:"0 24px",borderBottom:"1px solid rgba(255,255,255,0.05)",
        background:"rgba(0,0,0,0.25)",overflowX:"auto"}}>
        {TABS.map(({id,label})=>(
          <button key={id} className={`tab ${tab===id?"on":""}`} onClick={()=>setTab(id)}>
            {label}
            {id==="chaos"&&activeCount>0&&(
              <span style={{marginLeft:6,background:C.warn,color:"#000",borderRadius:8,padding:"0 5px",fontSize:7,fontWeight:"700"}}>{activeCount}</span>
            )}
          </button>
        ))}
      </div>

      {/* ══════════════════════════════════════════════════════
          CONTENT
      ══════════════════════════════════════════════════════ */}
      <main style={{padding:"18px 24px",animation:"fadeUp 0.25s ease"}}>

        {/* ── OVERVIEW ── */}
        {tab==="overview"&&(
          <div style={{display:"grid",gridTemplateColumns:"1fr 1fr 1fr",gap:14}}>
            {/* Tier summary cards */}
            {["web","app","db"].map(tid=>{
              const tr=TIERS[tid]; const tm=tierM[tid];
              const imp=Object.values(active).some(c=>c.tier===tid||c.tier==="infra");
              const errC=tm.err>5?C.crit:tm.err>1?C.warn:C.good;
              const latC=tm.latency>500?C.crit:tm.latency>200?C.warn:tr.color;
              return (
                <Card key={tid} border={imp?`${tr.color}44`:undefined} glow={imp?`${tr.color}14`:undefined} style={{position:"relative"}}>
                  {imp&&<div style={{position:"absolute",top:0,left:0,right:0,height:2,borderRadius:"4px 4px 0 0",
                    background:`linear-gradient(90deg,transparent,${tr.color},transparent)`,animation:"shimmer 2s infinite"}}/>}
                  <div style={{display:"flex",justifyContent:"space-between",alignItems:"flex-start",marginBottom:14}}>
                    <div>
                      <div style={{display:"flex",alignItems:"center",gap:7,marginBottom:3}}>
                        <span style={{fontSize:16}}>{tr.icon}</span>
                        <span style={{fontFamily:"'Syne',sans-serif",fontSize:12,color:tr.color,fontWeight:"700",letterSpacing:2}}>{tr.label}</span>
                        {imp&&<span style={{fontSize:10,animation:"blink 0.8s infinite"}}>⚡</span>}
                      </div>
                      <div style={{fontFamily:"'JetBrains Mono',monospace",fontSize:8,color:"rgba(255,255,255,0.28)"}}>{tr.tech}</div>
                    </div>
                    <Pip on={!imp} pulse={!imp} color={imp?C.warn:C.good}/>
                  </div>
                  <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:6,marginBottom:12}}>
                    {[
                      {l:"RPS",  v:Math.round(tm.rps),           c:tr.color},
                      {l:"P50",  v:Math.round(tm.latency)+"ms",   c:latC},
                      {l:"ERR%", v:tm.err.toFixed(1)+"%",          c:errC},
                      {l:"P99",  v:Math.round(tm.p99)+"ms",       c:latC},
                    ].map(({l,v,c})=>(
                      <div key={l} style={{background:"rgba(0,0,0,0.2)",borderRadius:3,padding:"8px",textAlign:"center"}}>
                        <div style={{fontFamily:"'JetBrains Mono',monospace",fontSize:17,color:c,fontWeight:"700"}}>{v}</div>
                        <div style={{fontFamily:"'Syne',sans-serif",fontSize:7,color:"rgba(255,255,255,0.2)",letterSpacing:2,marginTop:3}}>{l}</div>
                      </div>
                    ))}
                  </div>
                  <Hed color={tr.color}>SERVICES</Hed>
                  {tr.services.map(s=>{
                    const ok=s.ready===s.replicas&&s.restarts<3;
                    return(
                      <div key={s.name} style={{display:"flex",justifyContent:"space-between",padding:"4px 0",borderBottom:`1px solid ${C.border}`}}>
                        <div style={{display:"flex",alignItems:"center",gap:5}}>
                          <Pip on={ok} color={s.restarts>=3?C.crit:ok?C.good:C.warn}/>
                          <span style={{fontFamily:"'JetBrains Mono',monospace",fontSize:8,color:"rgba(255,255,255,0.5)"}}>{s.name}</span>
                        </div>
                        <span style={{fontFamily:"'JetBrains Mono',monospace",fontSize:8,color:ok?C.good:C.crit}}>{s.ready}/{s.replicas}</span>
                      </div>
                    );
                  })}
                </Card>
              );
            })}

            {/* Bottom row */}
            <Card>
              <Hed color={C.app}>CLUSTER NODES</Hed>
              {K8S_NODES.map((nd,i)=>{
                const nm2=nodeM[i]; const cpuC=nm2.cpu>80?C.crit:nm2.cpu>60?C.warn:C.app;
                return(
                  <div key={nd.id} style={{display:"flex",justifyContent:"space-between",padding:"6px 0",borderBottom:`1px solid ${C.border}`}}>
                    <div style={{display:"flex",alignItems:"center",gap:6}}>
                      <Pip on={nm2.status==="Ready"} pulse={nm2.status==="Ready"} color={nm2.status==="Ready"?C.good:C.crit}/>
                      <span style={{fontFamily:"'JetBrains Mono',monospace",fontSize:9,color:"rgba(255,255,255,0.6)"}}>{nd.id}</span>
                    </div>
                    <div style={{display:"flex",gap:12}}>
                      <span style={{fontFamily:"'JetBrains Mono',monospace",fontSize:9,color:cpuC}}>CPU {Math.round(nm2.cpu)}%</span>
                      <span style={{fontFamily:"'JetBrains Mono',monospace",fontSize:9,color:"rgba(255,255,255,0.28)"}}>{nm2.pods}p</span>
                    </div>
                  </div>
                );
              })}
            </Card>

            <Card>
              <Hed color={C.good}>AIRBORNE FLIGHTS</Hed>
              {FLIGHTS.filter(f=>f.status==="EN ROUTE").slice(0,5).map((f,i)=>(
                <div key={f.id} style={{marginBottom:9}}>
                  <div style={{display:"flex",justifyContent:"space-between",marginBottom:3}}>
                    <span style={{fontFamily:"'JetBrains Mono',monospace",fontSize:10,color:TIER_C[f.tier],fontWeight:"600"}}>{f.id}</span>
                    <span style={{fontFamily:"'JetBrains Mono',monospace",fontSize:9,color:"rgba(255,255,255,0.4)"}}>{f.from}→{f.to}</span>
                    <span style={{fontFamily:"'JetBrains Mono',monospace",fontSize:8,color:"rgba(255,255,255,0.25)"}}>{f.alt}</span>
                  </div>
                  <div style={{height:2,background:"rgba(255,255,255,0.05)",borderRadius:1}}>
                    <div style={{height:"100%",width:`${flightP[FLIGHTS.indexOf(f)]}%`,background:TIER_C[f.tier],borderRadius:1,boxShadow:`0 0 4px ${TIER_C[f.tier]}`,transition:"width 2s"}}/>
                  </div>
                </div>
              ))}
            </Card>

            <Card>
              <Hed color={C.crit}>CHAOS STATUS</Hed>
              <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:8,marginBottom:12}}>
                {[
                  {l:"ACTIVE",         v:activeCount, c:activeCount>0?C.warn:C.good},
                  {l:"TOTAL FIRED",    v:fired,       c:C.infra},
                  {l:"CATALOG SIZE",   v:CHAOS.length, c:C.app},
                  {l:"TIERS HIT",     v:[...new Set(Object.values(active).map(c=>c.tier))].length, c:C.web},
                ].map(({l,v,c})=>(
                  <div key={l} style={{background:"rgba(0,0,0,0.2)",borderRadius:3,padding:"8px",textAlign:"center"}}>
                    <div style={{fontFamily:"'JetBrains Mono',monospace",fontSize:22,color:c,fontWeight:"700"}}>{v}</div>
                    <div style={{fontFamily:"'Syne',sans-serif",fontSize:7,color:"rgba(255,255,255,0.2)",letterSpacing:2,marginTop:3}}>{l}</div>
                  </div>
                ))}
              </div>
              {cLog.slice(0,4).map((e,i)=>(
                <div key={i} style={{display:"flex",gap:8,padding:"4px 0",borderBottom:`1px solid ${C.border}`}}>
                  <span style={{fontFamily:"'JetBrains Mono',monospace",fontSize:8,color:"rgba(255,255,255,0.2)",minWidth:48}}>{e.t}</span>
                  <span style={{fontFamily:"'JetBrains Mono',monospace",fontSize:8,color:e.color,flex:1}}>{e.name}</span>
                  <span style={{fontFamily:"'Syne',sans-serif",fontSize:8,color:e.status==="HEALED"?C.good:C.warn,letterSpacing:1}}>{e.status}</span>
                </div>
              ))}
              {cLog.length===0&&<div style={{fontFamily:"'Syne',sans-serif",fontSize:9,color:"rgba(255,255,255,0.1)",letterSpacing:2,textAlign:"center",padding:"14px 0"}}>NO INJECTIONS YET</div>}
            </Card>
          </div>
        )}

        {/* ── FLIGHTS ── */}
        {tab==="flights"&&(
          <div>
            <div style={{display:"grid",gridTemplateColumns:"repeat(5,1fr)",gap:10,marginBottom:16}}>
              {[
                {l:"TOTAL",     v:FLIGHTS.length,                                       c:C.app},
                {l:"EN ROUTE",  v:FLIGHTS.filter(f=>f.status==="EN ROUTE").length,     c:C.good},
                {l:"BOARDING",  v:FLIGHTS.filter(f=>f.status==="BOARDING").length,     c:C.app},
                {l:"DELAYED",   v:FLIGHTS.filter(f=>f.status==="DELAYED").length,      c:C.warn},
                {l:"CANCELLED", v:FLIGHTS.filter(f=>f.status==="CANCELLED").length,    c:C.crit},
              ].map(({l,v,c})=>(
                <Card key={l}><Stat label={l} value={v} color={c} big/></Card>
              ))}
            </div>
            <Card style={{padding:0,overflow:"hidden"}}>
              <div style={{display:"grid",gridTemplateColumns:"88px 110px 110px 60px 60px 120px 1fr 90px 80px",
                padding:"9px 14px",borderBottom:`1px solid ${C.border}`,background:"rgba(0,0,0,0.25)"}}>
                {["FLIGHT","FROM","TO","DEP","ARR","STATUS","PROGRESS","ALT","AIRCRAFT"].map(h=>(
                  <span key={h} style={{fontFamily:"'Syne',sans-serif",fontSize:7,color:"rgba(255,255,255,0.2)",letterSpacing:3}}>{h}</span>
                ))}
              </div>
              {FLIGHTS.map((f,i)=><FlightRow key={f.id} f={f} prog={flightP[i]}/>)}
            </Card>
            <div style={{display:"flex",gap:16,marginTop:12,alignItems:"center"}}>
              <span style={{fontFamily:"'Syne',sans-serif",fontSize:8,color:"rgba(255,255,255,0.18)",letterSpacing:2}}>TIER COLOUR KEY:</span>
              {[["web","WEB (Apache)",C.web],["app","APP (Python)",C.app],["db","DB (MySQL)",C.db]].map(([,label,color])=>(
                <div key={label} style={{display:"flex",alignItems:"center",gap:5}}>
                  <div style={{width:8,height:8,borderRadius:"50%",background:color,boxShadow:`0 0 4px ${color}`}}/>
                  <span style={{fontFamily:"'Syne',sans-serif",fontSize:8,color:"rgba(255,255,255,0.3)",letterSpacing:1}}>{label}</span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* ── AIRPORTS ── */}
        {tab==="airports"&&(
          <div style={{display:"grid",gridTemplateColumns:"repeat(2,1fr)",gap:12}}>
            {AIRPORTS.map(ap=>{
              const util=Math.round((ap.active/ap.gates)*100);
              const delayN=parseInt(ap.delay);
              const statusC=ap.status==="DELAYS"?C.warn:C.good;
              return (
                <Card key={ap.code}>
                  <div style={{display:"flex",justifyContent:"space-between",alignItems:"flex-start",marginBottom:14}}>
                    <div>
                      <div style={{display:"flex",alignItems:"center",gap:10,marginBottom:4}}>
                        <span style={{fontFamily:"'Syne',sans-serif",fontSize:26,color:C.app,fontWeight:"800",letterSpacing:3,lineHeight:1}}>{ap.code}</span>
                        <Badge label={ap.status} color={statusC}/>
                      </div>
                      <div style={{fontFamily:"'Syne',sans-serif",fontSize:11,color:"rgba(255,255,255,0.55)"}}>{ap.name}</div>
                      <div style={{fontFamily:"'JetBrains Mono',monospace",fontSize:9,color:"rgba(255,255,255,0.28)",marginTop:2}}>{ap.city} · {ap.country} · {ap.tz}</div>
                    </div>
                    <div style={{textAlign:"right"}}>
                      <div style={{fontFamily:"'Syne',sans-serif",fontSize:22}}>{ap.wx}</div>
                      <div style={{fontFamily:"'JetBrains Mono',monospace",fontSize:9,color:delayN>15?C.crit:delayN>8?C.warn:C.good,marginTop:4}}>AVG DELAY {ap.delay}</div>
                    </div>
                  </div>
                  <div style={{display:"grid",gridTemplateColumns:"repeat(4,1fr)",gap:6,marginBottom:12}}>
                    {[
                      {l:"GATES",  v:ap.gates,  c:C.app},
                      {l:"ACTIVE", v:ap.active, c:C.good},
                      {l:"DEP",    v:ap.dep,    c:C.web},
                      {l:"ARR",    v:ap.arr,    c:C.db},
                    ].map(({l,v,c})=>(
                      <div key={l} style={{background:"rgba(0,0,0,0.2)",borderRadius:3,padding:"8px 0",textAlign:"center"}}>
                        <div style={{fontFamily:"'JetBrains Mono',monospace",fontSize:18,color:c,fontWeight:"700"}}>{v}</div>
                        <div style={{fontFamily:"'Syne',sans-serif",fontSize:7,color:"rgba(255,255,255,0.2)",letterSpacing:2,marginTop:3}}>{l}</div>
                      </div>
                    ))}
                  </div>
                  <div>
                    <div style={{display:"flex",justifyContent:"space-between",marginBottom:4}}>
                      <span style={{fontFamily:"'Syne',sans-serif",fontSize:8,color:"rgba(255,255,255,0.25)",letterSpacing:2}}>GATE UTILISATION</span>
                      <span style={{fontFamily:"'JetBrains Mono',monospace",fontSize:9,color:util>85?C.crit:util>70?C.warn:C.app}}>{util}%</span>
                    </div>
                    <div style={{height:3,background:"rgba(255,255,255,0.05)",borderRadius:2}}>
                      <div style={{height:"100%",width:`${util}%`,background:util>85?C.crit:util>70?C.warn:C.app,borderRadius:2,boxShadow:`0 0 4px ${C.app}`}}/>
                    </div>
                  </div>
                </Card>
              );
            })}
          </div>
        )}

        {/* ── ARCHITECTURE ── */}
        {tab==="architecture"&&(
          <div style={{display:"flex",flexDirection:"column",gap:14}}>
            {/* Stack diagram */}
            <Card>
              <Hed color={C.app}>THREE-TIER STACK — APACHE · PYTHON · MYSQL</Hed>
              <div style={{display:"flex",gap:0,marginBottom:8}}>
                {["web","app","db"].map((tid,i)=>{
                  const tr=TIERS[tid]; const tm=tierM[tid];
                  const imp=Object.values(active).some(c=>c.tier===tid||c.tier==="infra");
                  return(<>
                    <div key={tid} style={{flex:1,background:imp?`rgba(255,255,255,0.03)`:undefined,
                      border:`1px solid ${imp?tr.color+"44":C.border}`,borderRadius:3,padding:"14px",
                      boxShadow:imp?`0 0 18px ${tr.color}14`:undefined}}>
                      <div style={{textAlign:"center",marginBottom:12}}>
                        <div style={{fontSize:22,marginBottom:4}}>{tr.icon}</div>
                        <div style={{fontFamily:"'Syne',sans-serif",fontSize:11,color:tr.color,fontWeight:"700",letterSpacing:2}}>{tr.label}</div>
                        <div style={{fontFamily:"'JetBrains Mono',monospace",fontSize:8,color:"rgba(255,255,255,0.28)",marginTop:2}}>{tr.tech}</div>
                        <div style={{fontFamily:"'JetBrains Mono',monospace",fontSize:8,color:"rgba(255,255,255,0.18)",marginTop:2}}>{tr.ns}</div>
                      </div>
                      <div style={{display:"flex",justifyContent:"space-around",marginBottom:10}}>
                        <Arc val={Math.round(tr.services.reduce((a,s)=>a+s.cpu,0)/tr.services.length)} size={62} color={tr.color} label="CPU"/>
                        <Arc val={Math.round(tr.services.reduce((a,s)=>a+s.mem,0)/tr.services.length)} size={62} color={tr.color} label="MEM"/>
                      </div>
                      <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:4,marginBottom:10}}>
                        {[
                          {l:"RPS",  v:Math.round(tm.rps),        c:tr.color},
                          {l:"P50",  v:Math.round(tm.latency)+"ms",c:tm.latency>300?C.crit:tm.latency>100?C.warn:tr.color},
                        ].map(({l,v,c})=>(
                          <div key={l} style={{background:"rgba(0,0,0,0.2)",borderRadius:2,padding:"6px",textAlign:"center"}}>
                            <div style={{fontFamily:"'JetBrains Mono',monospace",fontSize:14,color:c,fontWeight:"700"}}>{v}</div>
                            <div style={{fontFamily:"'Syne',sans-serif",fontSize:7,color:"rgba(255,255,255,0.2)",letterSpacing:1,marginTop:2}}>{l}</div>
                          </div>
                        ))}
                      </div>
                      {tr.services.map(s=>(
                        <div key={s.name} style={{display:"flex",justifyContent:"space-between",padding:"3px 0",borderBottom:`1px solid ${C.border}`}}>
                          <span style={{fontFamily:"'JetBrains Mono',monospace",fontSize:8,color:"rgba(255,255,255,0.4)"}}>{s.name}</span>
                          <span style={{fontFamily:"'JetBrains Mono',monospace",fontSize:8,color:s.ready===s.replicas?C.good:C.warn}}>{s.ready}/{s.replicas}</span>
                        </div>
                      ))}
                    </div>
                    {i<2&&<div style={{display:"flex",alignItems:"center",padding:"0 5px",flexDirection:"column",justifyContent:"center",gap:3}}>
                      <span style={{fontFamily:"'Syne',sans-serif",fontSize:8,color:"rgba(255,255,255,0.15)",letterSpacing:1}}>HTTP</span>
                      <span style={{color:"rgba(255,255,255,0.25)",fontSize:14}}>→</span>
                    </div>}
                  </>);
                })}
              </div>
            </Card>

            {/* Detailed service tables */}
            {["web","app","db"].map(tid=>{
              const tr=TIERS[tid];
              return(
                <Card key={tid}>
                  <div style={{display:"grid",gridTemplateColumns:"160px 100px 70px 80px 60px 70px 1fr",
                    padding:"7px 14px",borderBottom:`1px solid ${C.border}`,marginBottom:0,background:"rgba(0,0,0,0.15)"}}>
                    <span style={{fontFamily:"'Syne',sans-serif",fontSize:9,color:tr.color,fontWeight:"700",letterSpacing:3}}>{tr.label}</span>
                    {["IMAGE","REPLICAS","CPU","MEM","RESTART","PORT"].map(h=>(
                      <span key={h} style={{fontFamily:"'Syne',sans-serif",fontSize:7,color:"rgba(255,255,255,0.18)",letterSpacing:2}}>{h}</span>
                    ))}
                  </div>
                  {tr.services.map(s=>{
                    const ok=s.ready===s.replicas&&s.restarts<3;
                    return(
                      <div key={s.name} style={{display:"grid",gridTemplateColumns:"160px 100px 70px 80px 60px 70px 1fr",
                        padding:"9px 14px",borderBottom:`1px solid ${C.border}`,alignItems:"center"}}>
                        <div style={{display:"flex",alignItems:"center",gap:6}}>
                          <Pip on={ok} color={s.restarts>=3?C.crit:ok?C.good:C.warn}/>
                          <span style={{fontFamily:"'JetBrains Mono',monospace",fontSize:9,color:ok?tr.color:C.warn}}>{s.name}</span>
                        </div>
                        <span style={{fontFamily:"'JetBrains Mono',monospace",fontSize:8,color:"rgba(255,255,255,0.28)"}}>{s.image}</span>
                        <span style={{fontFamily:"'JetBrains Mono',monospace",fontSize:9,color:ok?C.good:C.crit}}>{s.ready}/{s.replicas}</span>
                        <div style={{height:2,background:"rgba(255,255,255,0.05)",borderRadius:1,marginRight:8}}>
                          <div style={{height:"100%",width:`${s.cpu}%`,background:s.cpu>80?C.crit:s.cpu>65?C.warn:tr.color,borderRadius:1,boxShadow:`0 0 3px ${tr.color}`}}/>
                        </div>
                        <div style={{height:2,background:"rgba(255,255,255,0.05)",borderRadius:1,marginRight:8}}>
                          <div style={{height:"100%",width:`${s.mem}%`,background:s.mem>80?C.crit:s.mem>70?C.warn:tr.color,borderRadius:1}}/>
                        </div>
                        <span style={{fontFamily:"'JetBrains Mono',monospace",fontSize:9,color:s.restarts>0?C.warn:"rgba(255,255,255,0.22)"}}>{s.restarts}↺</span>
                        <span style={{fontFamily:"'JetBrains Mono',monospace",fontSize:9,color:"rgba(255,255,255,0.2)"}}>{s.port}</span>
                      </div>
                    );
                  })}
                  {/* Tier metrics footer */}
                  <div style={{display:"grid",gridTemplateColumns:"repeat(4,1fr)",padding:"8px 14px",background:"rgba(0,0,0,0.15)"}}>
                    {[
                      {l:"RPS",  v:Math.round(tierM[tid].rps),           c:tr.color},
                      {l:"P50",  v:Math.round(tierM[tid].latency)+"ms",  c:tr.color},
                      {l:"P99",  v:Math.round(tierM[tid].p99)+"ms",      c:tierM[tid].p99>300?C.warn:tr.color},
                      {l:"ERR",  v:tierM[tid].err.toFixed(1)+"%",         c:tierM[tid].err>1?C.crit:C.good},
                    ].map(({l,v,c})=>(
                      <div key={l} style={{textAlign:"center"}}>
                        <span style={{fontFamily:"'JetBrains Mono',monospace",fontSize:12,color:c,fontWeight:"600"}}>{v}</span>
                        <span style={{fontFamily:"'Syne',sans-serif",fontSize:8,color:"rgba(255,255,255,0.2)",letterSpacing:2,marginLeft:5}}>{l}</span>
                      </div>
                    ))}
                  </div>
                </Card>
              );
            })}
          </div>
        )}

        {/* ── KUBERNETES STATUS ── */}
        {tab==="k8s"&&(
          <div style={{display:"flex",flexDirection:"column",gap:14}}>
            {/* Node grid */}
            <div style={{display:"grid",gridTemplateColumns:"repeat(4,1fr)",gap:12}}>
              {K8S_NODES.map((nd,i)=>(
                <NodeCard key={nd.id} node={nd} nm={nodeM[i]} selected={nodeIdx===i} onClick={()=>setNodeIdx(i)}/>
              ))}
            </div>

            <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:14}}>
              {/* Cluster overview */}
              <Card>
                <Hed color={C.app}>CLUSTER OVERVIEW</Hed>
                <div style={{display:"flex",justifyContent:"space-around",marginBottom:16}}>
                  <Arc val={Math.round(nodeM.reduce((a,m)=>a+m.cpu,0)/nodeM.length)} size={84} color={C.app} label="AVG CPU"/>
                  <Arc val={Math.round(nodeM.reduce((a,m)=>a+m.mem,0)/nodeM.length)} size={84} color={C.good} label="AVG MEM"/>
                </div>
                <Strip label="Total Pods"    val={totalPods}    max={120} color={C.app}/>
                <Strip label="Nodes Ready"   val={readyNodes}   max={4}   color={C.good}/>
                <Strip label="Chaos Active"  val={activeCount}  max={14}  color={C.warn}/>
                <div style={{display:"grid",gridTemplateColumns:"1fr 1fr 1fr",gap:8,marginTop:14}}>
                  {[
                    {l:"NAMESPACES",v:NAMESPACES.length,c:C.app},
                    {l:"K8S VER",   v:"v1.30.2",         c:C.infra},
                    {l:"RANCHER",   v:"v2.8",             c:C.web},
                  ].map(({l,v,c})=>(
                    <div key={l} style={{background:"rgba(0,0,0,0.2)",borderRadius:3,padding:"8px",textAlign:"center"}}>
                      <div style={{fontFamily:"'JetBrains Mono',monospace",fontSize:12,color:c,fontWeight:"600"}}>{v}</div>
                      <div style={{fontFamily:"'Syne',sans-serif",fontSize:7,color:"rgba(255,255,255,0.2)",letterSpacing:2,marginTop:3}}>{l}</div>
                    </div>
                  ))}
                </div>
              </Card>

              {/* Selected node detail */}
              <Card>
                <Hed color={C.app}>NODE — {K8S_NODES[nodeIdx].id.toUpperCase()}</Hed>
                {[
                  ["HOSTNAME",     K8S_NODES[nodeIdx].id],
                  ["ROLE",         K8S_NODES[nodeIdx].role],
                  ["STATUS",       nodeM[nodeIdx].status],
                  ["IP ADDRESS",   K8S_NODES[nodeIdx].ip],
                  ["CPU LIVE",     Math.round(nodeM[nodeIdx].cpu)+"%"],
                  ["MEM LIVE",     Math.round(nodeM[nodeIdx].mem)+"%"],
                  ["ACTIVE PODS",  nodeM[nodeIdx].pods],
                  ["UPTIME",       K8S_NODES[nodeIdx].uptime],
                  ["K8S VERSION",  K8S_NODES[nodeIdx].k8s],
                  ["OS",           K8S_NODES[nodeIdx].os],
                  ["KERNEL",       K8S_NODES[nodeIdx].kernel],
                  ["CONTAINER RT", "containerd 1.7.2"],
                  ["ARCH",         "amd64"],
                  ["CAPACITY CPU", "4 cores"],
                  ["CAPACITY MEM", "8Gi"],
                ].map(([l,v])=>(
                  <div key={l} style={{display:"flex",justifyContent:"space-between",padding:"5px 0",borderBottom:`1px solid ${C.border}`}}>
                    <span style={{fontFamily:"'Syne',sans-serif",fontSize:8,color:"rgba(255,255,255,0.25)",letterSpacing:2,textTransform:"uppercase"}}>{l}</span>
                    <span style={{fontFamily:"'JetBrains Mono',monospace",fontSize:9,fontWeight:"600",
                      color:l==="STATUS"&&v!=="Ready"?C.crit:l==="STATUS"?C.good:"rgba(255,255,255,0.65)"}}>{v}</span>
                  </div>
                ))}
              </Card>
            </div>

            {/* Namespace table */}
            <Card style={{padding:0,overflow:"hidden"}}>
              <div style={{padding:"10px 16px",borderBottom:`1px solid ${C.border}`,background:"rgba(0,0,0,0.2)"}}>
                <Hed color={C.app} style={{marginBottom:0}}>NAMESPACES</Hed>
              </div>
              <div style={{display:"grid",gridTemplateColumns:"160px 70px 80px 100px 100px 60px 60px 60px",
                padding:"8px 16px",borderBottom:`1px solid ${C.border}`,background:"rgba(0,0,0,0.15)"}}>
                {["NAMESPACE","PODS","RUNNING","CPU","MEMORY","PVCS","SVCS","ING"].map(h=>(
                  <span key={h} style={{fontFamily:"'Syne',sans-serif",fontSize:7,color:"rgba(255,255,255,0.2)",letterSpacing:2}}>{h}</span>
                ))}
              </div>
              {NAMESPACES.map(ns=>{
                const ok=ns.running===ns.pods;
                return(
                  <div key={ns.name} style={{display:"grid",gridTemplateColumns:"160px 70px 80px 100px 100px 60px 60px 60px",
                    padding:"10px 16px",borderBottom:`1px solid ${C.border}`,alignItems:"center",background:"rgba(255,255,255,0.008)"}}>
                    <div style={{display:"flex",alignItems:"center",gap:7}}>
                      <Pip on={ok} color={ok?C.good:C.warn} pulse={ok}/>
                      <span style={{fontFamily:"'JetBrains Mono',monospace",fontSize:10,color:C.app}}>{ns.name}</span>
                    </div>
                    <span style={{fontFamily:"'JetBrains Mono',monospace",fontSize:10,color:"rgba(255,255,255,0.5)"}}>{ns.pods}</span>
                    <span style={{fontFamily:"'JetBrains Mono',monospace",fontSize:10,color:ok?C.good:C.warn}}>{ns.running}/{ns.pods}</span>
                    <span style={{fontFamily:"'JetBrains Mono',monospace",fontSize:10,color:"rgba(255,255,255,0.5)"}}>{ns.cpu}</span>
                    <span style={{fontFamily:"'JetBrains Mono',monospace",fontSize:10,color:"rgba(255,255,255,0.5)"}}>{ns.mem}</span>
                    <span style={{fontFamily:"'JetBrains Mono',monospace",fontSize:10,color:"rgba(255,255,255,0.3)"}}>{ns.pvcs}</span>
                    <span style={{fontFamily:"'JetBrains Mono',monospace",fontSize:10,color:"rgba(255,255,255,0.3)"}}>{ns.svc}</span>
                    <span style={{fontFamily:"'JetBrains Mono',monospace",fontSize:10,color:"rgba(255,255,255,0.3)"}}>{ns.ing}</span>
                  </div>
                );
              })}
            </Card>
          </div>
        )}

        {/* ── CHAOS ── */}
        {tab==="chaos"&&(
          <div>
            <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:14}}>
              <div style={{display:"flex",gap:6}}>
                {[["catalog","CATALOG"],["log","AUDIT LOG"]].map(([id,label])=>(
                  <button key={id} className="chip" onClick={()=>setChaosView(id)}
                    style={{borderColor:chaosView===id?C.app:C.border,color:chaosView===id?C.app:"rgba(255,255,255,0.2)",
                      background:chaosView===id?`${C.app}12`:"none"}}>
                    {label}
                  </button>
                ))}
              </div>
              <span style={{fontFamily:"'JetBrains Mono',monospace",fontSize:9,color:"rgba(255,255,255,0.18)",letterSpacing:1}}>
                {activeCount} active · {fired} fired · {CHAOS.length} in catalog
              </span>
            </div>

            {chaosView==="catalog"&&(<>
              {/* Tier filter */}
              <div style={{display:"flex",gap:6,marginBottom:16}}>
                {[["all","ALL"],["web","APACHE"],["app","PYTHON"],["db","MYSQL"],["infra","K8S INFRA"]].map(([id,label])=>{
                  const tc=TIER_C[id]||C.app;
                  return(
                    <button key={id} className="chip" onClick={()=>setTierFilter(id)}
                      style={{borderColor:tierFilter===id?tc:C.border,color:tierFilter===id?tc:"rgba(255,255,255,0.2)",
                        background:tierFilter===id?`${tc}12`:"none"}}>
                      {label}
                    </button>
                  );
                })}
              </div>

              {/* Cards grouped by tier */}
              {(tierFilter==="all"?["web","app","db","infra"]:[tierFilter]).map(tid=>{
                const cards=CHAOS.filter(c=>c.tier===tid);
                if(!cards.length)return null;
                const tc=TIER_C[tid]||C.infra;
                const tlabel={web:"APACHE WEB LAYER",app:"PYTHON APP LAYER",db:"MYSQL DB LAYER",infra:"K8S INFRASTRUCTURE"}[tid];
                return(
                  <div key={tid} style={{marginBottom:18}}>
                    <div style={{display:"flex",alignItems:"center",gap:10,marginBottom:12}}>
                      <div style={{height:1,flex:1,background:`linear-gradient(90deg,${tc}55,transparent)`}}/>
                      <span style={{fontFamily:"'Syne',sans-serif",fontSize:9,color:tc,letterSpacing:4,fontWeight:"700"}}>{tlabel}</span>
                      <div style={{height:1,flex:1,background:`linear-gradient(270deg,${tc}55,transparent)`}}/>
                    </div>
                    <div style={{display:"grid",gridTemplateColumns:"repeat(3,1fr)",gap:10}}>
                      {cards.map(chaos=>(
                        <ChaosCard key={chaos.id} c={chaos} active={!!active[chaos.id]}
                          onFire={()=>fire(chaos)} onHeal={()=>heal(chaos.id)}/>
                      ))}
                    </div>
                  </div>
                );
              })}
            </>)}

            {chaosView==="log"&&(
              <Card style={{padding:0,overflow:"hidden"}}>
                <div style={{display:"grid",gridTemplateColumns:"60px 120px 70px 1fr 70px",
                  padding:"8px 14px",borderBottom:`1px solid ${C.border}`,background:"rgba(0,0,0,0.2)"}}>
                  {["TIME","INJECTION","TIER","STATUS","SEV"].map(h=>(
                    <span key={h} style={{fontFamily:"'Syne',sans-serif",fontSize:7,color:"rgba(255,255,255,0.2)",letterSpacing:2}}>{h}</span>
                  ))}
                </div>
                {cLog.length===0&&(
                  <div style={{padding:"32px",textAlign:"center",fontFamily:"'Syne',sans-serif",fontSize:10,color:"rgba(255,255,255,0.1)",letterSpacing:3}}>
                    NO CHAOS INJECTED — OPEN THE CATALOG AND FIRE AN INJECTION
                  </div>
                )}
                {cLog.map((e,i)=>(
                  <div key={i} style={{display:"grid",gridTemplateColumns:"60px 120px 70px 1fr 70px",
                    padding:"10px 14px",borderBottom:`1px solid ${C.border}`,animation:"fadeUp 0.3s ease"}}>
                    <span style={{fontFamily:"'JetBrains Mono',monospace",fontSize:8,color:"rgba(255,255,255,0.2)"}}>{e.t}</span>
                    <span style={{fontFamily:"'JetBrains Mono',monospace",fontSize:9,color:e.color}}>{e.name}</span>
                    <span style={{fontFamily:"'Syne',sans-serif",fontSize:8,color:TIER_C[e.tier]||"#aaa",letterSpacing:2}}>{(e.tier||"—").toUpperCase()}</span>
                    <span style={{fontFamily:"'Syne',sans-serif",fontSize:10,color:e.status==="HEALED"?C.good:C.warn,letterSpacing:2}}>{e.status}</span>
                    <span style={{fontFamily:"'Syne',sans-serif",fontSize:8,color:"rgba(255,255,255,0.2)",letterSpacing:1}}>{e.sev}</span>
                  </div>
                ))}
              </Card>
            )}
          </div>
        )}

        {/* ── EVENTS ── */}
        {tab==="events"&&(
          <Card style={{padding:0,overflow:"hidden"}}>
            <div style={{display:"grid",gridTemplateColumns:"60px 70px 80px 180px 1fr",
              padding:"9px 16px",borderBottom:`1px solid ${C.border}`,background:"rgba(0,0,0,0.2)"}}>
              {["TIME","TYPE","TIER","OBJECT","MESSAGE"].map(h=>(
                <span key={h} style={{fontFamily:"'Syne',sans-serif",fontSize:7,color:"rgba(255,255,255,0.2)",letterSpacing:3}}>{h}</span>
              ))}
            </div>
            {evLog.map((ev,i)=>{
              const tc=TIER_C[ev.tier]||"#aaa";
              const tyc=ev.type==="Warning"?C.warn:ev.type==="Critical"?C.crit:`${C.app}80`;
              return(
                <div key={i} style={{display:"grid",gridTemplateColumns:"60px 70px 80px 180px 1fr",
                  padding:"10px 16px",borderBottom:`1px solid ${C.border}`,
                  borderLeft:`3px solid ${tyc}`,animation:ev.fresh?"fadeUp 0.4s ease":"none",
                  background:"rgba(255,255,255,0.008)"}}>
                  <span style={{fontFamily:"'JetBrains Mono',monospace",fontSize:8,color:"rgba(255,255,255,0.2)"}}>{ev.t}</span>
                  <span style={{fontFamily:"'Syne',sans-serif",fontSize:8,color:tyc,letterSpacing:2}}>{ev.type.toUpperCase()}</span>
                  <span style={{fontFamily:"'Syne',sans-serif",fontSize:8,color:tc,letterSpacing:2}}>{(ev.tier||"—").toUpperCase()}</span>
                  <span style={{fontFamily:"'JetBrains Mono',monospace",fontSize:8,color:`${C.app}99`}}>{ev.obj}</span>
                  <span style={{fontFamily:"'Syne',sans-serif",fontSize:11,color:"rgba(255,255,255,0.45)",lineHeight:1.4}}>{ev.msg}</span>
                </div>
              );
            })}
          </Card>
        )}
      </main>

      {/* ── TICKER ── */}
      <div style={{position:"fixed",bottom:0,left:0,right:0,height:24,
        background:"rgba(7,9,15,0.85)",borderTop:"1px solid rgba(59,158,255,0.08)",
        overflow:"hidden",display:"flex",alignItems:"center",zIndex:100}}>
        <div style={{display:"flex",gap:52,paddingLeft:"100%",animation:"ticker 40s linear infinite",whiteSpace:"nowrap"}}>
          {[
            `CLUSTER: ${sysStatus}`,
            `NODES: ${readyNodes}/4 READY`,
            `PODS: ${totalPods} RUNNING`,
            `WEB (APACHE): ${Math.round(tierM.web.rps)} RPS · ${Math.round(tierM.web.latency)}ms`,
            `APP (PYTHON): ${Math.round(tierM.app.rps)} RPS · ${Math.round(tierM.app.latency)}ms`,
            `DB (MYSQL): ${Math.round(tierM.db.rps)} RPS · ${Math.round(tierM.db.latency)}ms`,
            activeCount>0?`⚡ CHAOS: ${activeCount} INJECTIONS ACTIVE`:"CHAOS: STANDBY",
            `FLIGHTS: ${FLIGHTS.filter(f=>f.status==="EN ROUTE").length} AIRBORNE`,
            `AIRPORTS: ${AIRPORTS.length} MONITORED`,
            "RANCHER v2.8 · K8S v1.30 · CONTAINERD 1.7",
          ].map((item,i)=>(
            <span key={i} style={{fontFamily:"'JetBrains Mono',monospace",fontSize:8,letterSpacing:2,
              color:item.includes("CHAOS")&&activeCount>0?`${C.warn}cc`:`${C.app}55`}}>
              ◆ {item}
            </span>
          ))}
        </div>
      </div>
    </div>
  </>);
}

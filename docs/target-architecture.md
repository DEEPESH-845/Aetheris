# Target architecture

A long-term design for moving a live attacker from a production host into a decoy.
None of it is built.
What runs today is described in the [README](../README.md).

## Platform topology

```mermaid
graph TD
    classDef enterprise fill:#06060c,stroke:#333,stroke-width:2px,color:#fff;
    classDef ai fill:#1a0b2e,stroke:#ff00ff,stroke-width:2px,color:#fff;
    classDef data fill:#001a33,stroke:#00f3ff,stroke-width:2px,color:#fff;
    classDef execution fill:#33001a,stroke:#ff0033,stroke-width:2px,color:#fff;

    subgraph Enterprise["Production Environment"]
        Ingress[Load Balancer / Ingress]
        Pods[Kubernetes Pods]
        eBPF[Cilium eBPF Hooks]
    end
    class Enterprise enterprise;

    subgraph DataPlane["Data & Telemetry Plane"]
        Kafka[Apache Kafka Stream]
        ClickHouse[(ClickHouse OLAP)]
    end
    class DataPlane data;

    subgraph AICore["Autonomous AI Core"]
        FastAPI[FastAPI Gateway]
        LangGraph[LangGraph State Machine]
        vLLM[vLLM Inference Engine]
        Qdrant[(Qdrant Vector RAG)]
    end
    class AICore ai;

    subgraph ExecutionPlane["Deception & Execution Plane"]
        Celery[Celery Task Workers]
        Ansible[Ansible Orchestrator]
        Proxmox[Proxmox VE Sandboxes]
    end
    class ExecutionPlane execution;

    Ingress --> Pods
    Pods --> eBPF
    eBPF -.->|Kernel Telemetry| Kafka
    
    Kafka --> ClickHouse
    Kafka --> FastAPI
    
    FastAPI -->|Threat Analysis| LangGraph
    LangGraph <-->|Context Retrieval| Qdrant
    LangGraph <-->|Local LLM inference| vLLM
    
    LangGraph -->|Mitigation Decision| Celery
    Celery --> Ansible
    Ansible -->|Provision Digital Twin| Proxmox
    Celery -->|Rewrite Routing Rules| eBPF
    
    Proxmox -.->|Transparent Redirection| eBPF
```

## Reasoning loop

```mermaid
stateDiagram-v2
    direction TB
    
    [*] --> Detect: eBPF Telemetry Ingest
    
    state "AI Reasoning Engine" as AI {
        Detect --> Enrich: Extract IP/Hash
        Enrich --> VectorRAG: Query Qdrant for past IOCs
        VectorRAG --> MITRE_Mapping: Align with ATT&CK TTPs
        MITRE_Mapping --> Formulate: Determine Action
    }
    
    Formulate --> ProvisionTwin: If High Confidence Threat
    Formulate --> AlertHuman: If Low Confidence (Anomaly)
    
    state "Autonomous Deception" as Deception {
        ProvisionTwin --> Terraform: Spin up Proxmox VM
        Terraform --> HardenTwin: Ansible Zero-Trust Config
        HardenTwin --> Redirect: eBPF Socket Rewrite
    }
    
    Redirect --> CombatLab: Threat isolated in Sandbox
    CombatLab --> [*]: Extract Intelligence
```

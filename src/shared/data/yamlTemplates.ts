/**
 * YAML Templates for quests - Pre-filled templates to help beginners
 */

export interface YAMLTemplate {
  questId: string;
  name: string;
  description: string;
  yaml: string;
  editableFields?: string[]; // Fields that should be highlighted as editable
}

export const yamlTemplates: Record<string, YAMLTemplate> = {
  "quest1-lost-pod": {
    questId: "quest1",
    name: "Lost Pod Template",
    description: "Template for fixing the lost pod namespace issue",
    yaml: `apiVersion: v1
kind: Pod
metadata:
  name: lost-pod
  namespace: forest  # Change this from 'wrong-namespace' to 'forest'
  labels:
    app: web
spec:
  containers:
    - name: nginx
      image: nginx:latest
      ports:
        - containerPort: 80`,
    editableFields: ["namespace"],
  },
  "quest2-treant-pod": {
    questId: "quest2",
    name: "Treant Pod Template",
    description: "Template for fixing the CrashLoopBackOff issue",
    yaml: `apiVersion: v1
kind: Pod
metadata:
  name: treant-pod
  namespace: forest
  labels:
    app: treant
spec:
  containers:
    - name: app
      image: busybox:latest
      command: ["sh", "-c", "sleep 3600"]  # Replace 'invalid-command' with a valid command
      # Examples of valid commands:
      # ["sh", "-c", "sleep 3600"]
      # ["sh", "-c", "echo 'Hello' && sleep 3600"]
      # ["nginx", "-g", "daemon off;"]`,
    editableFields: ["command"],
  },
  "quest3-service-fix": {
    questId: "quest3",
    name: "Service Label Fix Template",
    description: "Template for fixing service selector mismatch",
    yaml: `apiVersion: v1
kind: Service
metadata:
  name: web-service
  namespace: forest
spec:
  type: ClusterIP
  selector:
    app: webapp  # Change this to match the pod's label, OR change the pod's label to 'web'
  ports:
    - port: 80
      targetPort: 80`,
    editableFields: ["selector"],
  },
  "quest3-pod-fix": {
    questId: "quest3",
    name: "Pod Label Fix Template",
    description: "Alternative: Fix the pod labels instead",
    yaml: `apiVersion: v1
kind: Pod
metadata:
  name: web-pod
  namespace: forest
  labels:
    app: web  # Change this from 'webapp' to 'web' to match the service
spec:
  containers:
    - name: nginx
      image: nginx:latest
      ports:
        - containerPort: 80`,
    editableFields: ["labels"],
  },
  "boss-crashloop-treant": {
    questId: "boss-battle",
    name: "CrashLoop Treant Template",
    description: "Fix the image, init command, and resource limits to defeat the boss",
    yaml: `apiVersion: v1
kind: Pod
metadata:
  name: crashloop-treant
  namespace: forest
  labels:
    app: treant-boss
spec:
  initContainers:
    - name: root-init
      image: busybox:latest
      command: ["sh", "-c", "echo 'Init complete'"]  # Replace invalid-command
  containers:
    - name: treant
      image: nginx:latest  # Replace invalid-treant:corrupted
      ports:
        - containerPort: 80
      resources:
        limits:
          memory: "128Mi"
          cpu: "100m"`,
    editableFields: ["image", "command", "resources"],
  },

  // Sector 02 templates
  "dh-quest1-watchtower": {
    questId: "dh-quest1",
    name: "Watchtower Scale Template",
    description: "Scale the Watchtower Deployment to 3 replicas",
    yaml: `apiVersion: apps/v1
kind: Deployment
metadata:
  name: watchtower
  namespace: hills
  labels:
    app: watchtower
spec:
  replicas: 3  # Scale from 1 to 3
  selector:
    matchLabels:
      app: watchtower
  strategy:
    type: RollingUpdate
  template:
    metadata:
      labels:
        app: watchtower
    spec:
      containers:
        - name: sentry
          image: nginx:latest
          ports:
            - containerPort: 80`,
    editableFields: ["replicas"],
  },
  "dh-quest2-hill-scouts": {
    questId: "dh-quest2",
    name: "Hill Scouts Label Fix",
    description: "Align Deployment selector and Pod template labels",
    yaml: `apiVersion: apps/v1
kind: Deployment
metadata:
  name: hill-scouts
  namespace: hills
  labels:
    app: scouts
spec:
  replicas: 2
  selector:
    matchLabels:
      app: scout  # Must match template labels below
  strategy:
    type: RollingUpdate
  template:
    metadata:
      labels:
        app: scout  # Was 'hillside' — now matches selector
    spec:
      containers:
        - name: scout
          image: busybox:latest
          command: ["sh", "-c", "sleep 3600"]`,
    editableFields: ["labels", "selector"],
  },
  "dh-quest3-signal-beacon": {
    questId: "dh-quest3",
    name: "Signal Beacon Rollout Fix",
    description: "Fix the image and keep RollingUpdate strategy",
    yaml: `apiVersion: apps/v1
kind: Deployment
metadata:
  name: signal-beacon
  namespace: hills
  labels:
    app: beacon
spec:
  replicas: 2
  selector:
    matchLabels:
      app: beacon
  strategy:
    type: RollingUpdate  # Keep RollingUpdate
    rollingUpdate:
      maxUnavailable: 1
      maxSurge: 1
  template:
    metadata:
      labels:
        app: beacon
    spec:
      containers:
        - name: beacon
          image: nginx:latest  # Was invalid-beacon:corrupted
          ports:
            - containerPort: 8080`,
    editableFields: ["image", "strategy"],
  },
  "dh-boss-replica-hydra": {
    questId: "dh-boss",
    name: "Replica Hydra Template",
    description: "Fix replicas, labels, strategy, and image to defeat the Hydra",
    yaml: `apiVersion: apps/v1
kind: Deployment
metadata:
  name: replica-hydra
  namespace: hills
  labels:
    app: hydra
spec:
  replicas: 4  # Was 1 — Hydra needs 4 heads
  selector:
    matchLabels:
      app: hydra
  strategy:
    type: RollingUpdate  # Was Recreate
  template:
    metadata:
      labels:
        app: hydra  # Was 'serpent' — must match selector
    spec:
      containers:
        - name: hydra
          image: nginx:latest  # Was invalid-hydra:many-heads
          ports:
            - containerPort: 80`,
    editableFields: ["replicas", "labels", "strategy", "image"],
  },
};

/**
 * Get template for a quest
 */
export function getTemplateForQuest(questId: string): YAMLTemplate | null {
  const templates = Object.values(yamlTemplates).filter((t) => t.questId === questId);
  return templates[0] || null;
}

/**
 * Get all templates for a quest
 */
export function getTemplatesForQuest(questId: string): YAMLTemplate[] {
  return Object.values(yamlTemplates).filter((t) => t.questId === questId);
}


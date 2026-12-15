# Cluster EKS avec les ressources natives et le rôle LabRole (ADR-0004) :
# ni module communautaire terraform-aws-modules/eks, ni eksctl, ni ressource aws_iam_*.

data "aws_iam_role" "lab" {
  name = var.lab_role_name
}

resource "aws_eks_cluster" "main" {
  name     = local.cluster_name
  version  = var.cluster_version
  role_arn = data.aws_iam_role.lab.arn

  access_config {
    authentication_mode                         = "API_AND_CONFIG_MAP"
    bootstrap_cluster_creator_admin_permissions = true
  }

  vpc_config {
    # Interfaces du plan de contrôle dans les quatre sous-réseaux ; nœuds en public.
    subnet_ids              = concat(values(aws_subnet.public)[*].id, values(aws_subnet.private)[*].id)
    endpoint_public_access  = true
    endpoint_private_access = true
  }

  # Chiffrement des Secrets Kubernetes avec une clé KMS gérée par le client :
  # non activé dans le POC (création de clé KMS à valider dans le lab), voir remédiation.

  depends_on = [
    aws_route_table_association.public,
    aws_route_table_association.private,
  ]
}

# Modèle de lancement dédié : IMDSv2 obligatoire et hop limit = 2, pour que les
# contrôleurs qui héritent des droits du nœud (AWS Load Balancer Controller,
# pilote EBS CSI) puissent joindre le service de métadonnées depuis un pod.
# Pas d'AMI ni de groupe de sécurité ici : EKS fournit l'AMI AL2023 et le groupe
# de sécurité du cluster.
resource "aws_launch_template" "nodes" {
  name_prefix = "${local.cluster_name}-nodes-"

  metadata_options {
    http_endpoint               = "enabled"
    http_tokens                 = "required"
    http_put_response_hop_limit = 2
  }

  block_device_mappings {
    device_name = "/dev/xvda"

    ebs {
      volume_size           = var.node_disk_size_gb
      volume_type           = "gp3"
      encrypted             = true
      delete_on_termination = true
    }
  }

  tag_specifications {
    resource_type = "instance"

    tags = {
      Name = "${local.cluster_name}-node"
    }
  }
}

resource "aws_eks_node_group" "default" {
  cluster_name    = aws_eks_cluster.main.name
  node_group_name = "default"
  node_role_arn   = data.aws_iam_role.lab.arn
  subnet_ids      = values(aws_subnet.public)[*].id

  ami_type       = "AL2023_x86_64_STANDARD"
  capacity_type  = "ON_DEMAND"
  instance_types = [var.node_instance_type]

  launch_template {
    id      = aws_launch_template.nodes.id
    version = aws_launch_template.nodes.latest_version
  }

  scaling_config {
    min_size     = var.node_min_size
    desired_size = var.node_desired_size
    max_size     = var.node_max_size
  }

  update_config {
    max_unavailable = 1
  }

  lifecycle {
    # Le nombre de nœuds peut être modifié à chaud (démo de montée en charge).
    ignore_changes = [scaling_config[0].desired_size]
  }

  depends_on = [aws_eks_addon.vpc_cni]
}

# --- Add-ons ----------------------------------------------------------------
# Versions non fixées : EKS installe la version par défaut pour la version du cluster.
# Aucun rôle de compte de service (IRSA impossible) : les add-ons utilisent les droits du nœud.

# vpc-cni est configuré avant la création du node group (depends_on de celui-ci) :
#   - enableNetworkPolicy : sans cette option, les NetworkPolicy sont acceptées par
#     l'API mais n'ont aucun effet (mesure compensatoire de l'ADR-0004) ;
#   - ENABLE_PREFIX_DELEGATION : chaque interface réseau reçoit des préfixes /28 au
#     lieu d'adresses isolées. Un t3.medium passe d'environ 17 à 110 pods ; EKS calcule
#     le maxPods des nœuds managés en tenant compte de ce réglage.
resource "aws_eks_addon" "vpc_cni" {
  cluster_name                = aws_eks_cluster.main.name
  addon_name                  = "vpc-cni"
  resolve_conflicts_on_create = "OVERWRITE"
  resolve_conflicts_on_update = "OVERWRITE"

  configuration_values = jsonencode({
    enableNetworkPolicy = "true"
    env = {
      ENABLE_PREFIX_DELEGATION = "true"
      WARM_PREFIX_TARGET       = "1"
    }
  })
}

resource "aws_eks_addon" "kube_proxy" {
  cluster_name                = aws_eks_cluster.main.name
  addon_name                  = "kube-proxy"
  resolve_conflicts_on_create = "OVERWRITE"
  resolve_conflicts_on_update = "OVERWRITE"
}

# CoreDNS et le pilote EBS CSI ont besoin de nœuds pour devenir actifs.
resource "aws_eks_addon" "coredns" {
  cluster_name                = aws_eks_cluster.main.name
  addon_name                  = "coredns"
  resolve_conflicts_on_create = "OVERWRITE"
  resolve_conflicts_on_update = "OVERWRITE"

  depends_on = [aws_eks_node_group.default]
}

resource "aws_eks_addon" "ebs_csi" {
  cluster_name                = aws_eks_cluster.main.name
  addon_name                  = "aws-ebs-csi-driver"
  resolve_conflicts_on_create = "OVERWRITE"
  resolve_conflicts_on_update = "OVERWRITE"

  depends_on = [aws_eks_node_group.default]
}

# metrics-server (add-on communautaire EKS) : métriques CPU et mémoire des pods,
# nécessaires au HorizontalPodAutoscaler de la démonstration de montée en charge (C5)
# et à « kubectl top ».
resource "aws_eks_addon" "metrics_server" {
  cluster_name                = aws_eks_cluster.main.name
  addon_name                  = "metrics-server"
  resolve_conflicts_on_create = "OVERWRITE"
  resolve_conflicts_on_update = "OVERWRITE"

  depends_on = [aws_eks_node_group.default]
}

# La StorageClass gp3 par défaut est un objet Kubernetes : elle est appliquée par
# scripts/session-start.sh (infra/platform/storage/gp3-storageclass.yaml) plutôt que
# par un provider Kubernetes dans cette racine, qui dépendrait d'un cluster pas encore créé.

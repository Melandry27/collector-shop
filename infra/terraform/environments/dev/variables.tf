variable "region" {
  description = "Région AWS. Le Learner Lab n'autorise que us-east-1 et us-west-2 (ADR-0004)."
  type        = string
  default     = "us-east-1"
}

variable "project" {
  description = "Préfixe des noms de ressources."
  type        = string
  default     = "collector"
}

variable "environment" {
  description = "Nom de l'environnement."
  type        = string
  default     = "dev"
}

variable "lab_role_name" {
  description = "Rôle IAM imposé par le Learner Lab pour le cluster et les nœuds (aucun rôle ne peut être créé)."
  type        = string
  default     = "LabRole"
}

# --- Réseau ---------------------------------------------------------------

variable "vpc_cidr" {
  description = "Plage d'adresses du VPC."
  type        = string
  default     = "10.20.0.0/16"
}

variable "availability_zones" {
  description = <<-EOT
    Deux zones de disponibilité. Liste explicite : le plan de contrôle EKS refuse
    us-east-1e, qu'une sélection automatique pourrait retenir.
  EOT
  type        = list(string)
  default     = ["us-east-1a", "us-east-1b"]

  validation {
    condition     = length(var.availability_zones) == 2
    error_message = "Le POC utilise exactement deux zones de disponibilité."
  }
}

# --- EKS --------------------------------------------------------------------

variable "cluster_version" {
  description = <<-EOT
    Version de Kubernetes. Choisir la plus récente en support standard :
    aws eks describe-cluster-versions --region us-east-1 --status STANDARD_SUPPORT \
      --query 'clusterVersions[].clusterVersion'
  EOT
  type        = string
  default     = "1.37"
}

variable "node_instance_type" {
  description = "Type d'instance des nœuds."
  type        = string
  default     = "t3.medium"
}

variable "node_min_size" {
  description = "Nombre minimal de nœuds."
  type        = number
  default     = 2
}

variable "node_desired_size" {
  description = "Nombre de nœuds au démarrage."
  type        = number
  default     = 2
}

variable "node_max_size" {
  description = "Nombre maximal de nœuds."
  type        = number
  default     = 3
}

variable "node_disk_size_gb" {
  description = "Taille du disque racine des nœuds (Go)."
  type        = number
  default     = 30
}

# --- RDS --------------------------------------------------------------------

variable "db_instance_class" {
  description = "Classe de l'instance PostgreSQL (le lab autorise jusqu'à medium)."
  type        = string
  default     = "db.t3.micro"
}

variable "db_engine_version" {
  description = "Version majeure de PostgreSQL (RDS choisit la mineure par défaut)."
  type        = string
  default     = "17"
}

variable "db_allocated_storage_gb" {
  description = "Stockage alloué à la base (Go)."
  type        = number
  default     = 20
}

variable "db_name" {
  description = "Base créée au démarrage, partagée par les services (la base keycloak est créée en S2-03)."
  type        = string
  default     = "collector"
}

variable "db_username" {
  description = "Utilisateur administrateur de la base."
  type        = string
  default     = "collector_admin"
}

# --- Certificat -------------------------------------------------------------

variable "certificate_validity_hours" {
  description = "Durée de validité du certificat auto-signé (recréé à chaque session)."
  type        = number
  default     = 720
}

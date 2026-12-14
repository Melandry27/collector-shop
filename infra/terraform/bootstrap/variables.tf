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

variable "ecr_repositories" {
  description = "Dépôts ECR, un par image applicative."
  type        = list(string)
  default     = ["web-app", "catalog-service", "notification-service"]
}

variable "ecr_keep_last_images" {
  description = "Nombre d'images étiquetées conservées par dépôt (les plus anciennes sont supprimées)."
  type        = number
  default     = 15
}

variable "photo_cors_origins" {
  description = <<-EOT
    Origines autorisées à envoyer des photos (CORS du bucket, ADR-0005).
    Sans nom de domaine, le nom DNS de l'ALB change à chaque session : le joker
    S3 (un seul « * » par origine) couvre tous les ALB de la région, ce qui évite
    de relancer le bootstrap à chaque session. L'envoi reste conditionné à une URL
    pré-signée. Cible : l'origine exacte du domaine de l'application.
  EOT
  type        = list(string)
  default = [
    "https://*.us-east-1.elb.amazonaws.com",
    "http://localhost:5173",
  ]
}

variable "photo_pending_expiration_days" {
  description = "Durée de vie des photos envoyées mais jamais rattachées à un article (objets étiquetés status=pending)."
  type        = number
  default     = 2
}

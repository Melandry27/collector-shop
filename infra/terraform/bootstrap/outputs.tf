output "account_id" {
  description = "Compte AWS du Learner Lab."
  value       = local.account_id
}

output "state_bucket" {
  description = "Bucket du state de environments/dev (à passer à terraform init -backend-config=bucket=...)."
  value       = terraform_data.bucket["tfstate"].output
}

output "ecr_repository_urls" {
  description = "URI des dépôts ECR, par image."
  value       = { for name, repo in aws_ecr_repository.app : name => repo.repository_url }
}

output "ecr_registry" {
  description = "Registre ECR (pour docker login)."
  value       = "${local.account_id}.dkr.ecr.${var.region}.amazonaws.com"
}

output "photo_bucket" {
  description = "Bucket privé des photos d'articles (ADR-0005)."
  value       = terraform_data.bucket["photos"].output
}

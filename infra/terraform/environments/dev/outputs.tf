output "region" {
  description = "Région AWS."
  value       = var.region
}

output "cluster_name" {
  description = "Nom du cluster EKS."
  value       = aws_eks_cluster.main.name
}

output "cluster_version" {
  description = "Version de Kubernetes du cluster (à reporter dans le protocole d'expérimentation)."
  value       = aws_eks_cluster.main.version
}

output "update_kubeconfig_command" {
  description = "Commande pour configurer kubectl."
  value       = "aws eks update-kubeconfig --region ${var.region} --name ${aws_eks_cluster.main.name}"
}

output "vpc_id" {
  description = "VPC (valeur vpcId d'AWS Load Balancer Controller, S2-02)."
  value       = aws_vpc.main.id
}

output "rds_endpoint" {
  description = "Adresse et port de PostgreSQL."
  value       = "${aws_db_instance.main.address}:${aws_db_instance.main.port}"
}

output "rds_secret_name" {
  description = "Secret Secrets Manager contenant les identifiants de la base."
  value       = aws_secretsmanager_secret.db.name
}

output "certificate_arn" {
  description = "ARN du certificat auto-signé importé dans ACM (annotation certificate-arn de l'Ingress, S2-02)."
  value       = aws_acm_certificate.alb.arn
}

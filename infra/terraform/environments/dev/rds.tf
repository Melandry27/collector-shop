# PostgreSQL managé (RDS), en sous-réseaux privés, joignable uniquement depuis les nœuds.

resource "aws_db_subnet_group" "main" {
  name       = local.name
  subnet_ids = values(aws_subnet.private)[*].id
}

resource "aws_security_group" "rds" {
  name        = "${local.name}-rds"
  description = "PostgreSQL accessible uniquement depuis les noeuds EKS"
  vpc_id      = aws_vpc.main.id

  tags = {
    Name = "${local.name}-rds"
  }
}

# Les nœuds d'un node group managé sans groupe de sécurité dans le modèle de
# lancement portent le groupe de sécurité du cluster créé par EKS.
resource "aws_vpc_security_group_ingress_rule" "rds_from_nodes" {
  security_group_id            = aws_security_group.rds.id
  description                  = "PostgreSQL depuis les noeuds et pods EKS"
  ip_protocol                  = "tcp"
  from_port                    = 5432
  to_port                      = 5432
  referenced_security_group_id = aws_eks_cluster.main.vpc_config[0].cluster_security_group_id
}

resource "random_password" "db" {
  length = 32
  # RDS refuse / @ " et l'espace dans le mot de passe maître.
  override_special = "!#$%^&*()-_=+[]{}<>:?"
}

resource "aws_db_instance" "main" {
  identifier     = local.name
  engine         = "postgres"
  engine_version = var.db_engine_version
  instance_class = var.db_instance_class

  allocated_storage = var.db_allocated_storage_gb
  storage_type      = "gp3"
  storage_encrypted = true

  db_name  = var.db_name
  username = var.db_username
  password = random_password.db.result

  db_subnet_group_name   = aws_db_subnet_group.main.name
  vpc_security_group_ids = [aws_security_group.rds.id]
  publicly_accessible    = false
  multi_az               = false

  auto_minor_version_upgrade = true
  apply_immediately          = true

  # Base détruite à chaque fin de session : ni sauvegarde ni instantané final
  # (création et suppression plus rapides). Cible : sauvegardes 7 jours, Multi-AZ,
  # protection contre la suppression.
  backup_retention_period = 0
  skip_final_snapshot     = true
  deletion_protection     = false
}

# Identifiants de connexion dans Secrets Manager, lus par External Secrets Operator (S3-07).
resource "aws_secretsmanager_secret" "db" {
  name        = "${var.project}/${var.environment}/rds"
  description = "Connexion PostgreSQL (RDS) de ${local.name}"
  # Suppression immédiate : sinon le même nom reste réservé 7 jours et la
  # session suivante échoue à le recréer.
  recovery_window_in_days = 0
}

resource "aws_secretsmanager_secret_version" "db" {
  secret_id = aws_secretsmanager_secret.db.id
  secret_string = jsonencode({
    engine   = "postgres"
    host     = aws_db_instance.main.address
    port     = aws_db_instance.main.port
    dbname   = var.db_name
    username = var.db_username
    password = random_password.db.result
  })
}

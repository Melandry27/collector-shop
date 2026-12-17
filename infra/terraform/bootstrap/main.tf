# Socle conservé entre les sessions du Learner Lab : créé une fois, jamais détruit
# en fin de session (coût de quelques centimes par mois).
#   - bucket du state Terraform de environments/dev
#   - dépôts ECR des trois images
#   - bucket privé des photos d'articles (ADR-0005)

data "aws_caller_identity" "current" {}

locals {
  account_id   = data.aws_caller_identity.current.account_id
  state_bucket = "${var.project}-tfstate-${local.account_id}"
  photo_bucket = "${var.project}-photos-${local.account_id}"

  buckets = {
    tfstate = local.state_bucket
    photos  = local.photo_bucket
  }
}

# ---------------------------------------------------------------------------
# State Terraform
# ---------------------------------------------------------------------------

# Création des buckets hors de la ressource aws_s3_bucket : après chaque création ou
# lecture, le provider AWS appelle s3:GetBucketObjectLockConfiguration, que la SCP du
# Learner Lab refuse explicitement (AccessDenied, constaté le 15/12/2026). Le bucket est
# donc créé par l'AWS CLI (idempotent : rien n'est fait s'il existe déjà) et toutes ses
# configurations restent gérées par Terraform avec les ressources aws_s3_bucket_*.
# Cible (compte AWS complet) : revenir à aws_s3_bucket.
resource "terraform_data" "bucket" {
  for_each = local.buckets

  input = each.value

  provisioner "local-exec" {
    command = "aws s3api head-bucket --bucket ${each.value} 2>/dev/null || aws s3api create-bucket --bucket ${each.value} --region ${var.region}"
  }

  lifecycle {
    # Le bucket du state ne doit jamais être supprimé par Terraform.
    prevent_destroy = true
  }
}

resource "aws_s3_bucket_versioning" "tfstate" {
  bucket = terraform_data.bucket["tfstate"].output

  versioning_configuration {
    status = "Enabled"
  }
}

resource "aws_s3_bucket_server_side_encryption_configuration" "tfstate" {
  bucket = terraform_data.bucket["tfstate"].output

  rule {
    apply_server_side_encryption_by_default {
      sse_algorithm = "AES256"
    }
  }
}

resource "aws_s3_bucket_public_access_block" "tfstate" {
  bucket                  = terraform_data.bucket["tfstate"].output
  block_public_acls       = true
  block_public_policy     = true
  ignore_public_acls      = true
  restrict_public_buckets = true
}

resource "aws_s3_bucket_ownership_controls" "tfstate" {
  bucket = terraform_data.bucket["tfstate"].output

  rule {
    object_ownership = "BucketOwnerEnforced"
  }
}

resource "aws_s3_bucket_lifecycle_configuration" "tfstate" {
  bucket = terraform_data.bucket["tfstate"].output

  rule {
    id     = "expire-old-state-versions"
    status = "Enabled"

    filter {}

    noncurrent_version_expiration {
      noncurrent_days = 30
    }
  }
}

resource "aws_s3_bucket_policy" "tfstate" {
  bucket = terraform_data.bucket["tfstate"].output
  policy = data.aws_iam_policy_document.deny_insecure_transport["tfstate"].json

  depends_on = [aws_s3_bucket_public_access_block.tfstate]
}

# ---------------------------------------------------------------------------
# Dépôts ECR
# ---------------------------------------------------------------------------

resource "aws_ecr_repository" "app" {
  for_each = toset(var.ecr_repositories)

  name = each.key
  # Tag = SHA du commit de main (ci-cd.md) : une étiquette ne doit jamais être réécrite.
  image_tag_mutability = "IMMUTABLE"
  # Permet de supprimer le socle même s'il reste des images (POC uniquement).
  force_delete = true

  image_scanning_configuration {
    scan_on_push = true
  }

  encryption_configuration {
    encryption_type = "AES256"
  }
}

resource "aws_ecr_lifecycle_policy" "app" {
  for_each = aws_ecr_repository.app

  repository = each.value.name
  policy = jsonencode({
    rules = [
      {
        rulePriority = 1
        description  = "Supprimer les images sans étiquette après 1 jour"
        selection = {
          tagStatus   = "untagged"
          countType   = "sinceImagePushed"
          countUnit   = "days"
          countNumber = 1
        }
        action = { type = "expire" }
      },
      {
        rulePriority = 2
        description  = "Conserver les ${var.ecr_keep_last_images} images étiquetées les plus récentes"
        selection = {
          tagStatus   = "any"
          countType   = "imageCountMoreThan"
          countNumber = var.ecr_keep_last_images
        }
        action = { type = "expire" }
      },
    ]
  })
}

# ---------------------------------------------------------------------------
# Photos d'articles (ADR-0005)
# ---------------------------------------------------------------------------

resource "aws_s3_bucket_server_side_encryption_configuration" "photos" {
  bucket = terraform_data.bucket["photos"].output

  rule {
    apply_server_side_encryption_by_default {
      sse_algorithm = "AES256"
    }
  }
}

resource "aws_s3_bucket_public_access_block" "photos" {
  bucket                  = terraform_data.bucket["photos"].output
  block_public_acls       = true
  block_public_policy     = true
  ignore_public_acls      = true
  restrict_public_buckets = true
}

resource "aws_s3_bucket_ownership_controls" "photos" {
  bucket = terraform_data.bucket["photos"].output

  rule {
    object_ownership = "BucketOwnerEnforced"
  }
}

resource "aws_s3_bucket_cors_configuration" "photos" {
  bucket = terraform_data.bucket["photos"].output

  cors_rule {
    allowed_methods = ["PUT", "GET"]
    allowed_origins = var.photo_cors_origins
    allowed_headers = ["content-type", "content-length", "x-amz-*"]
    expose_headers  = ["ETag"]
    max_age_seconds = 3000
  }
}

resource "aws_s3_bucket_lifecycle_configuration" "photos" {
  bucket = terraform_data.bucket["photos"].output

  # catalog-service signe l'envoi avec l'étiquette status=pending et la retire quand
  # la photo est rattachée à un article : les envois abandonnés disparaissent seuls.
  rule {
    id     = "expire-unattached-photos"
    status = "Enabled"

    filter {
      tag {
        key   = "status"
        value = "pending"
      }
    }

    expiration {
      days = var.photo_pending_expiration_days
    }
  }

  rule {
    id     = "abort-incomplete-multipart-uploads"
    status = "Enabled"

    filter {}

    abort_incomplete_multipart_upload {
      days_after_initiation = 1
    }
  }
}

resource "aws_s3_bucket_policy" "photos" {
  bucket = terraform_data.bucket["photos"].output
  policy = data.aws_iam_policy_document.deny_insecure_transport["photos"].json

  depends_on = [aws_s3_bucket_public_access_block.photos]
}

# ---------------------------------------------------------------------------
# Refus de tout accès non chiffré (HTTP) aux deux buckets
# ---------------------------------------------------------------------------

data "aws_iam_policy_document" "deny_insecure_transport" {
  for_each = {
    tfstate = "arn:aws:s3:::${terraform_data.bucket["tfstate"].output}"
    photos  = "arn:aws:s3:::${terraform_data.bucket["photos"].output}"
  }

  statement {
    sid     = "DenyInsecureTransport"
    effect  = "Deny"
    actions = ["s3:*"]
    resources = [
      each.value,
      "${each.value}/*",
    ]

    principals {
      type        = "*"
      identifiers = ["*"]
    }

    condition {
      test     = "Bool"
      variable = "aws:SecureTransport"
      values   = ["false"]
    }
  }
}

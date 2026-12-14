# HTTPS sans nom de domaine (ADR-0003, variante du 20/11) : certificat auto-signé
# importé dans ACM et utilisé par l'ALB. Le navigateur affiche un avertissement,
# accepté pour la démonstration ; la page reste un contexte sécurisé (HTTPS), ce
# qu'exige PKCE (Web Crypto) côté front.
#
# Le nom alternatif *.us-east-1.elb.amazonaws.com couvre le nom DNS de l'ALB, qui
# change à chaque session : seul l'avertissement « émetteur inconnu » subsiste.
#
# Écart accepté pour le POC : la clé privée est stockée dans le state Terraform
# (bucket chiffré, accès LabRole). Cible : nom de domaine + certificat ACM validé
# par DNS, sans clé privée manipulée (plan de remédiation).

resource "tls_private_key" "alb" {
  algorithm = "RSA"
  rsa_bits  = 2048
}

resource "tls_self_signed_cert" "alb" {
  private_key_pem = tls_private_key.alb.private_key_pem

  subject {
    common_name  = "*.${var.region}.elb.amazonaws.com"
    organization = "Collector.shop (POC)"
  }

  dns_names = ["*.${var.region}.elb.amazonaws.com"]

  validity_period_hours = var.certificate_validity_hours

  allowed_uses = [
    "key_encipherment",
    "digital_signature",
    "server_auth",
  ]
}

resource "aws_acm_certificate" "alb" {
  private_key      = tls_private_key.alb.private_key_pem
  certificate_body = tls_self_signed_cert.alb.cert_pem

  tags = {
    Name = "${local.name}-self-signed"
  }

  lifecycle {
    create_before_destroy = true
  }
}

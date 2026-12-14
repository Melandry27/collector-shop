# VPC sur deux zones, sans NAT Gateway (budget du Learner Lab, ADR-0004) :
#   - sous-réseaux publics : nœuds EKS (IP publique, sortie Internet par l'IGW) et ALB
#   - sous-réseaux privés : RDS uniquement, sans route vers Internet
# Cible (plan de remédiation) : nœuds en sous-réseaux privés derrière une NAT Gateway par zone.

locals {
  name         = "${var.project}-${var.environment}"
  cluster_name = local.name

  public_subnets = {
    for index, az in var.availability_zones : az => cidrsubnet(var.vpc_cidr, 4, index)
  }
  private_subnets = {
    for index, az in var.availability_zones : az => cidrsubnet(var.vpc_cidr, 4, index + 8)
  }
}

resource "aws_vpc" "main" {
  cidr_block           = var.vpc_cidr
  enable_dns_support   = true
  enable_dns_hostnames = true

  tags = {
    Name = local.name
  }
}

resource "aws_internet_gateway" "main" {
  vpc_id = aws_vpc.main.id

  tags = {
    Name = local.name
  }
}

resource "aws_subnet" "public" {
  for_each = local.public_subnets

  vpc_id                  = aws_vpc.main.id
  availability_zone       = each.key
  cidr_block              = each.value
  map_public_ip_on_launch = true

  tags = {
    Name = "${local.name}-public-${each.key}"
    # Découverte des sous-réseaux par AWS Load Balancer Controller (ALB publique).
    "kubernetes.io/role/elb"                      = "1"
    "kubernetes.io/cluster/${local.cluster_name}" = "shared"
  }
}

resource "aws_subnet" "private" {
  for_each = local.private_subnets

  vpc_id            = aws_vpc.main.id
  availability_zone = each.key
  cidr_block        = each.value

  tags = {
    Name = "${local.name}-private-${each.key}"
  }
}

resource "aws_route_table" "public" {
  vpc_id = aws_vpc.main.id

  route {
    cidr_block = "0.0.0.0/0"
    gateway_id = aws_internet_gateway.main.id
  }

  tags = {
    Name = "${local.name}-public"
  }
}

resource "aws_route_table_association" "public" {
  for_each = aws_subnet.public

  subnet_id      = each.value.id
  route_table_id = aws_route_table.public.id
}

# Table sans route par défaut : les sous-réseaux privés n'ont aucun accès Internet.
resource "aws_route_table" "private" {
  vpc_id = aws_vpc.main.id

  tags = {
    Name = "${local.name}-private"
  }
}

resource "aws_route_table_association" "private" {
  for_each = aws_subnet.private

  subnet_id      = each.value.id
  route_table_id = aws_route_table.private.id
}

# Configuration tflint commune aux deux racines (bootstrap et environments/dev).
# Usage : tflint --recursive --config "$(pwd)/.tflint.hcl"

config {
  call_module_type = "local"
}

plugin "terraform" {
  enabled = true
  preset  = "recommended"
}

# Le jeu de règles AWS (tflint-ruleset-aws) pourra être ajouté en S2-08 ; les
# erreurs de configuration AWS seront couvertes par trivy config (S2-08).

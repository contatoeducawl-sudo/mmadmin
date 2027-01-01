#!/usr/bin/env bash
# Monta a pasta que vai para a Hostinger, só com o que o site publica.
# Uso: hospedagem/montar.sh <pasta-de-destino-nova>
set -euo pipefail
dest=${1:?informe a pasta de destino}
[ ! -e "$dest" ] || { echo "A pasta $dest já existe; escolha outra." >&2; exit 1; }
raiz=$(cd "$(dirname "$0")/.." && pwd)
mkdir -p "$dest"
# Lista explícita: arquivo novo de bastidor nunca vai ao ar por engano.
git -C "$raiz" archive HEAD .htaccess .well-known index.html robots.txt api aplicativos condominio contabilidade financeiro img limpeza reclamacoes respostas vendor | tar -x -C "$dest"
echo "Pronto: $(find "$dest" -type f | wc -l) arquivos em $dest"

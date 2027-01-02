# Portal MM Administração: leia antes de mexer

Site público e painel da MM Administração, que faz **sindicatura profissional** em São Paulo. No ar em https://www.mmadministracao.com.br, na Hostinger (PHP 8.3 + MariaDB). Este repositório é **público**.

Quem usa não é programador: responda em português do Brasil, simples e sem jargão. Diga o que mudou e o que não foi testado.

## Nunca

- Pôr no repositório (código, comentário, commit ou PR) senha, chave, valor de contrato, e-mail de terceiros ou dado de morador e condomínio. As chaves são digitadas pela pessoa no painel; não peça nem repita chave na conversa.
- Apagar, recriar ou mover a pasta `mm-privado` do servidor, ou o arquivo `no-ar` dentro dela. Ele impede `hospedagem/migrar.php` e `hospedagem/testar.sh` de **apagar o banco real**. Não rode esses dois no servidor.
- Apagar tabela, coluna ou registro sem o sim da pessoa. Mudança de banco deve só acrescentar e poder rodar de novo.
- Ligar a cobrança ("Valendo") ou enviar cobrança, nota ou e-mail a condomínio sem o sim da pessoa.
- Mudar o que já está impresso ou instalado: o endereço com `www` e https, os caminhos `limpeza/`, `condominio/`, `contabilidade/` e `aplicativos/`, o código `cod` da limpeza (está nos QR Codes) e `.well-known/assetlinks.json`.
- Mudar o DNS de e-mail da MM (Microsoft 365) ou mexer nos outros sites da conta de hospedagem.

## Onde está cada coisa

- `index.html`: site público, chat "Resolva agora" e painel da equipe, num arquivo só.
- `api/`: servidor. `index.php` é a porta única; `nucleo.php` cuida de banco, sessão e permissões; `tabelas.php` diz quem lê e grava cada tabela; `conta.php` cuida de entrada e senhas.
- `api/conversa.php` e `api/atendimento.php`: atendimento por regras, sem IA paga. `api/whatsapp.php` é a porta do BotConversa. Urgência vem sempre primeiro.
- `respostas/`: respostas prontas. `iniciais.js` é lido pelo painel **e** pelo PHP (mantenha JSON válido) e só vale até a administração salvar a própria lista no banco.
- `api/cobranca.php`, `api/asaas.php`, `financeiro/`: cobrança, nota fiscal, reembolso, lembretes e reajuste. `asaas.php` recebe os avisos de pagamento.
- `api/rotina.php`: tarefa da hospedagem, de hora em hora (minuto 5).
- `condominio/`, `contabilidade/`, `limpeza/`, `reclamacoes/`, `aplicativos/`: áreas próprias. `android/`: código dos .apk.
- `vendor/banco.js`: liga as telas à `api/` e imita o supabase-js. Não há Supabase no site novo.
- `hospedagem/`: `banco.sql` (banco inteiro), `banco-cobranca.sql` (acréscimos, podem rodar de novo), `instalar.php` (aplica os acréscimos).
- `supabase/`: banco **antigo**, só histórico. `.github/workflows/manter-banco.yml` evita que ele seja pausado; não desligue sem perguntar.

## Como mudar

1. Crie um ramo a partir do `main` atualizado. O `main` é a versão oficial, mas confira também o ramo de publicação (abaixo), que pode estar à frente. Pode haver outra pessoa trabalhando: nunca publique sem incluir o que já está no ar, porque isso desfaz o trabalho dela.
2. Ao mudar um .js ou .css carregado com `?v=N`, aumente o N em quem o carrega.
3. Confira com `php -l` e `node --check`. Os testes da API (`hospedagem/teste-api.py`) só rodam contra um banco local e vazio, **nunca** contra o site: eles criam e apagam dados. A variável `MM_PRIVADO` aponta para uma pasta privada local.
4. Abra um PR, explique em português simples e espere o sim da pessoa.

## Como publicar

Publicar muda o site na hora. Só com o sim da pessoa.

1. A Hostinger publica do ramo `claude/project-thread-app78i`, não direto do `main`. Não apague esse ramo. Antes de publicar, junte nele o `main` mais novo e a sua mudança (sem forçar o push) e envie. Depois, pelo conector da Hostinger, faça o deploy por Git desse ramo no domínio `mmadministracao.com.br`. Descubra o usuário da conta pelo próprio conector. Pedir outro ramo dá erro 422: a Hostinger só troca de ramo com a pasta do site vazia, o que tira o site do ar por um tempo.
2. O registro do deploy diz "up to date" mesmo quando atualiza. Confira pelo conteúdo da página no www e pelo tamanho dos arquivos de `api/`.
3. Se o banco mudou: publique primeiro no endereço provisório `*.hostingersite.com` da mesma conta, rode de lá `hospedagem/instalar.php` e só depois publique o www. O provisório usa **o mesmo banco e os mesmos arquivos**: o que se grava lá é real.
4. O SSH fica desligado. Comando no servidor: tarefa agendada no formato `sh -c "..."`, esperar um minuto, ler a saída e apagar a tarefa. Não apague a tarefa do `api/rotina.php`.
5. Para voltar atrás, desfaça o commit (`git revert`) e publique de novo. Restaurar cópia de segurança troca os dados atuais pelos antigos: só com o sim da pessoa.

## Estilo

- Diga "administração" e "síndico profissional". Nunca "administradora" nem "administrador".
- Cores: azul-marinho e prata, com dourado discreto. Sem rosa e sem animação que fique repetindo.
- Atendimento gentil e humano, assinado "Equipe MM". Não afirma ser uma pessoa; se perguntarem, passa para a equipe.
- Regra de um condomínio só sai dos documentos dele. Sem documento, vale a regra geral, dizendo que é geral.

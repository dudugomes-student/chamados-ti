# Escalare Chamados (antes Chamados TI)

App de chamados de TI do Escritório SP. Os funcionários abrem chamados pelo programa no Windows (.exe), e a TI atende pelo mesmo programa e pelo celular.

## O que tem aqui

- **Telas** (`public/`): login, primeiro acesso com troca de senha, início do funcionário com os blocos de categoria, chamados da equipe (líderes e diretoria), fila da TI com prazos, conversas, painel do mês e pessoas. A mesma pasta vira o programa do Windows e o app do celular do técnico.
- **Programa para Windows** (`desktop/`): Electron com ícone ao lado do relógio, abre junto com o Windows, botão de print da tela nos chamados e atualização automática.
- **Banco**: Supabase (projeto `bftfybqbczlazmpjveqe`). Regras de acesso por perfil, prazos calculados sozinhos, histórico de cada chamado, anexos privados e atualização em tempo real.

## Instalador do Windows

A cada envio para a branch `main` que mexa em `public/` ou `desktop/`, o GitHub gera o instalador sozinho e publica na página **Releases** do repositório como `Chamados-TI-Instalador-<versão>.exe`.

Para lançar uma versão nova para todo mundo, aumente o número de `version` em `desktop/package.json` (por exemplo de `0.1.0` para `0.1.1`) e envie. Os programas já instalados baixam a versão nova sozinhos e atualizam quando forem fechados.

Para gerar no próprio Windows, dentro da pasta `desktop`:

```
npm install
npm run exe
```

O instalador sai em `desktop/dist`. Para abrir sem instalar: `npm start`.

Se o Windows avisar que o aplicativo não é reconhecido, clique em **Mais informações** e depois em **Executar assim mesmo**. O aviso some quando o programa tiver um certificado de assinatura.

## App do celular do técnico (Firebase Hosting)

```
npm install -g firebase-tools
firebase login
firebase use --add
firebase deploy --only hosting
```

No celular, abra o endereço do Firebase, entre com o login da TI e use **Adicionar à tela inicial**.

## Rodar no computador

Abrir o `index.html` com dois cliques não funciona. Use um servidor simples:

```
npx serve public
```

## Logins

Os logins são internos, no formato `nome.sobrenome@chamadosti.app`. Na tela de login basta digitar `nome.sobrenome`. No primeiro acesso o app pede uma senha nova.

## App Android (.apk) para a TI

A pasta `android` gera um app Android que abre o app do celular em tela cheia, pelo Chrome. As telas e as notificações vêm do site, então o .apk não precisa ser reinstalado quando o app muda.

A cada envio que mexa em `android/`, o GitHub gera o `Chamados-TI-Android-<versão>.apk` e publica na página **Releases** (marcado como pré-lançamento, para não confundir o atualizador do .exe). Para gerar de novo sem mudar nada: aba **Actions**, **Gerar app Android (.apk)**, **Run workflow**.

O .apk é assinado com a chave guardada nos segredos `ANDROID_KEYSTORE_B64` e `ANDROID_KEYSTORE_SENHA` (Settings, Secrets and variables, Actions). Guarde uma cópia da chave: sem ela não dá para publicar versões novas que atualizem por cima da instalada.

O arquivo `public/.well-known/assetlinks.json` liga o site ao app (tira a barra de endereço). Ele precisa estar publicado no Firebase: depois de mudar, rode `firebase deploy --only hosting`.

## Notificações e senhas (Supabase)

- **notificar** (função do Supabase): o banco chama esta função quando abre chamado, chega mensagem, muda o status ou o responsável, e a cada 10 minutos para chamados perto do prazo ou atrasados. Ela manda a notificação para os celulares que ativaram o aviso (botão "Ativar notificações" no app do celular). As chaves de notificação ficam guardadas no cofre do Supabase.
- **gerar-senha** (função do Supabase): usada pelo botão "Nova senha" da tela Pessoas. Só técnicos e administradores podem usar. Gera uma senha provisória, e a pessoa cria a dela no próximo acesso.
- No computador, o próprio .exe mostra os avisos do Windows enquanto está aberto ou na bandeja.

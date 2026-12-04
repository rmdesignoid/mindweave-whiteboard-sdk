# MindWeave Whiteboard SDK

Repositório privado para a extração do whiteboard do MindWave e a validação do pacote em um aplicativo React independente.

O exemplo em `examples/react-consumer` foi preparado para testar o pacote real assim que houver um arquivo `.tgz` gerado pelo SDK.

## Executar o exemplo

A partir de `examples/react-consumer`, instale o pacote gerado pelo SDK e rode a compilação e o servidor de desenvolvimento.

```sh
npm install --no-save --package-lock=false /caminho/para/mindweave-whiteboard-sdk.tgz
npm run build
npm run dev
```

O exemplo espera a API proposta para a primeira versão: o componente `Whiteboard`, os estilos em `./style.css` e as propriedades `initialDocument`, `onChange` e `readOnly`. O documento inicial inclui `version: 1` e um mapa `items`.

## Verificar no navegador

1. Crie uma nota e desenhe no quadro A. Faça uma alteração diferente no quadro B.
2. Use desfazer e refazer no quadro ativo. Confirme que o outro quadro não mudou.
3. Escreva no campo fora dos quadros. Confirme que digitação, colagem e desfazer continuam funcionando no campo.
4. Recarregue a página e confira se as alterações de cada quadro foram restauradas separadamente.
5. Reabra o quadro A em modo somente leitura. Confirme que é possível navegar no canvas e que os itens não podem ser alterados.

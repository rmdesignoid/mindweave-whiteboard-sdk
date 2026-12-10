# MindWeave Whiteboard SDK

Editor de whiteboard incorporável para aplicações React 19. Inclui páginas, desenho livre, conectores, formas, texto, notas, mídia, widgets, camadas, busca e histórico de edição. O aplicativo que incorpora o editor fornece a identidade, a persistência e a autorização.

Extraído do [whiteboard do MindWave](https://github.com/rmdesignoid/MindWave/tree/cf3378b95105720c3429f457277fe0bbd716612e) no commit `cf3378b`. Temas e controles de busca e painéis sincronizados até [`0433c44`](https://github.com/rmdesignoid/MindWave/commit/0433c44988688ac66c831e7f625bc872d1ceb072).

## Gerar e instalar o pacote

Use Node.js 22.12 ou superior para compilar o SDK.

```sh
npm ci
npm pack
```

No aplicativo consumidor, instale o arquivo gerado pelo comando anterior.

```sh
npm install /caminho/para/mindweave-whiteboard-sdk-0.4.0.tgz
```

## Incorporar o editor

```tsx
import { Whiteboard, type WhiteboardDocument } from 'mindweave-whiteboard-sdk';
import 'mindweave-whiteboard-sdk/style.css';

export function Board({
  id,
  document,
  onSave,
}: {
  id: string;
  document: WhiteboardDocument;
  onSave: (document: WhiteboardDocument) => void;
}) {
  return (
    <div style={{ width: '100%', height: 540 }}>
      <Whiteboard
        key={id}
        title="Quadro do projeto"
        initialDocument={document}
        onChange={onSave}
      />
    </div>
  );
}
```

- O elemento pai define o tamanho do editor. O CSS do SDK vem compilado e usa `@scope` para restringir os estilos ao quadro.
- `initialDocument` é lido na montagem. Para carregar outro quadro ou outra versão, altere a `key` da instância. Um quadro vazio tem a forma `{ version: 1, items: {} }`. O mapa `items` de whiteboards existentes pode ser usado diretamente, inclusive registros sem `pageId`.
- `onChange` recebe uma cópia do documento após uma edição local, incluindo desfazer e refazer. Use o callback para persistir a versão mais recente.
- `readOnly` permite abrir, navegar e pesquisar no quadro em modo de leitura. Controle permissões de gravação no serviço de persistência.
- `actorId` identifica o autor das alterações em `updatedBy`. O seletor de fundo faz parte do quadro. Use `defaultTheme` para escolher o fundo inicial ou passe `theme` e `onThemeChange` para controlar a preferência no aplicativo.
- `media` aceita callbacks opcionais para prévia de links, busca de stickers online e busca paginada de GIFs. Os stickers incorporados, links simples, imagens e GIFs por URL e embeds do YouTube estão disponíveis sem fornecer callbacks. URLs externas podem carregar conteúdo dos respectivos serviços. Firebase, salas de colaboração, comentários e compartilhamento ficam a cargo do aplicativo integrador.

## Interações do quadro

- Use **Present board** para visualizar em tela cheia quando o navegador permitir.
- Copie, recorte e cole elementos entre quadros montados na mesma página. Setas copiadas com seus elementos preservam as conexões.
- Arraste ou cole imagens do dispositivo no canvas. Para texto, notas e formas, selecione a ferramenta e clique no ponto desejado.

## SVGs animados e GIPHY

Os stickers animados ficam na aba **Animated** em **Stickers & GIFs**. Eles vêm no pacote e respeitam a preferência de movimento reduzido.

Para ativar GIPHY, configure a chave **Web** e a URL da imagem oficial de atribuição. Crie o objeto uma vez, fora do render, ou mantenha-o estável. O navegador consulta o GIPHY diretamente e a chave Web fica visível no navegador. O documento do quadro salva o ID do GIF e busca as mídias novamente ao exibi-lo. [Requisitos de integração do GIPHY](https://developers.giphy.com/docs/api/)

```tsx
import { Whiteboard } from 'mindweave-whiteboard-sdk';
import { createGiphyMedia } from 'mindweave-whiteboard-sdk/giphy';
import 'mindweave-whiteboard-sdk/style.css';

const media = {
  giphy: createGiphyMedia({
    apiKey: 'SUA_CHAVE_WEB_GIPHY',
    attributionImageUrl: '/assets/powered-by-giphy.png',
    rating: 'g',
  }),
};

export function Board() {
  return <div style={{ height: 540 }}><Whiteboard media={media} /></div>;
}
```

Sem `media.giphy`, o SDK aceita GIFs por URL e o callback `media.searchGifs` para outros provedores.

## Testar em um app separado

Na pasta `examples/react-consumer`, instale o pacote gerado na raiz do SDK.

```sh
npm install --no-save --package-lock=false ../../mindweave-whiteboard-sdk-0.4.0.tgz
npm run build
npm run dev
```

1. Crie uma nota e faça um desenho no quadro A. Faça uma alteração diferente no quadro B.
2. Use desfazer e refazer no quadro ativo. Confira que o outro quadro conserva seus itens.
3. Digite, cole e desfaça no campo acima dos quadros para verificar o escopo dos atalhos.
4. Recarregue a página e confira que cada quadro restaura seu documento.
5. Abra o quadro A em modo somente leitura. Confira a navegação e a disponibilidade das ferramentas de edição.

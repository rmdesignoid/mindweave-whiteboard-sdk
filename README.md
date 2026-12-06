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
npm install /caminho/para/mindweave-whiteboard-sdk-0.1.2.tgz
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
- `actorId` identifica o autor das alterações em `updatedBy`. Use `theme` para definir a aparência e `onThemeChange` para oferecer a seleção de temas.
- `media` aceita callbacks opcionais para prévia de links, busca de stickers online e busca paginada de GIFs. Os stickers incorporados, links simples, imagens e GIFs por URL e embeds do YouTube estão disponíveis sem fornecer callbacks. URLs externas podem carregar conteúdo dos respectivos serviços. Firebase, salas de colaboração, comentários e compartilhamento ficam a cargo do aplicativo integrador.

## Testar em um app separado

Na pasta `examples/react-consumer`, instale o pacote gerado na raiz do SDK.

```sh
npm install --no-save --package-lock=false ../../mindweave-whiteboard-sdk-0.1.2.tgz
npm run build
npm run dev
```

1. Crie uma nota e faça um desenho no quadro A. Faça uma alteração diferente no quadro B.
2. Use desfazer e refazer no quadro ativo. Confira que o outro quadro conserva seus itens.
3. Digite, cole e desfaça no campo acima dos quadros para verificar o escopo dos atalhos.
4. Recarregue a página e confira que cada quadro restaura seu documento.
5. Abra o quadro A em modo somente leitura. Confira a navegação e a disponibilidade das ferramentas de edição.

# VideoLocal

Site local em português para consultar vídeos públicos do YouTube e baixar MP4 ou extrair MP3. Interface com campo de link, qualidades disponíveis, progresso, tema claro/escuro e botão para salvar uma cópia pelo navegador.

## Abrir

No Windows, dê dois cliques em **Iniciar.cmd**. Mantenha a janela aberta enquanto usa o site. Feche com **Ctrl+C** para encerrar o servidor. O endereço é **http://127.0.0.1:8787**.

Os arquivos são salvos automaticamente em **VideoLocal/downloads**, numa subpasta por download. O botão de salvar no navegador permite guardar uma segunda cópia em outro local.

## Requisitos

- Node.js 22 ou superior. Ambiente usado no desenvolvimento com Node.js 24.24.0.
- yt-dlp disponível no PATH ou em tools/yt-dlp.exe. A cópia local foi atualizada pelo atualizador oficial para **2026.12.12**. O executável não é incluído no repositório. Instale a versão atual com WinGet ou a distribuição oficial do yt-dlp.
- FFmpeg disponível no PATH.
- Internet para acessar o YouTube.

Não há pacotes npm para instalar. Para iniciar pelo terminal execute `node server.mjs` nesta pasta. Os testes de validação de links são executados com `node --test test.mjs`.

Em um Windows que ainda não tenha os requisitos, use os instaladores oficiais ou execute os comandos abaixo no terminal. Depois feche e reabra o terminal para atualizar o PATH.

```powershell
winget install --id OpenJS.NodeJS.LTS --exact
winget install --id yt-dlp.yt-dlp --exact
winget install --id yt-dlp.FFmpeg --exact
```

Na página do repositório, use **Code > Download ZIP**, extraia o arquivo e abra **Iniciar.cmd** na pasta extraída. Não execute diretamente de dentro do ZIP.

As variáveis opcionais `YTDLP_PATH`, `FFMPEG_PATH` e `PORT` definem os executáveis e a porta. Iniciar.cmd usa a porta padrão. O caminho alternativo do Node.js no iniciador corresponde a este computador. Em outra máquina instale Node.js no PATH ou ajuste esse caminho.

## Funcionamento

O servidor usa apenas 127.0.0.1 e não é publicado na internet. A página encaminha links de vídeos individuais para o yt-dlp. Informações de sessão e estado ficam na memória do servidor. O download continua enquanto o processo estiver aberto, mesmo após fechar a aba. A aba original tenta recuperar um download em andamento ao ser recarregada. Arquivos existentes permanecem na pasta ao reiniciar, mas os botões da sessão anterior não são recuperados.

Vídeos e Shorts públicos são suportados. Playlists, transmissões ao vivo, vídeos privados, conteúdo que exige login e DRM não são suportados. O YouTube pode limitar o acesso ou exigir verificação. Nesses casos o site mostra o erro retornado. Resoluções são limites máximos, a qualidade real depende dos formatos disponíveis. MP4 tenta primeiro H.264 com áudio AAC. Outros formatos podem exigir conversão pelo FFmpeg. MP3 é convertido da fonte disponível.

Use vídeos seus ou para os quais tenha autorização. Apenas cole o link do vídeo. O aplicativo não pede senhas nem acessa cookies do navegador.

## Referências

A prévia do GitHub Pages serve apenas a interface. Os downloads são executados pelo servidor Node.js no PC. Para abrir a versão funcional, siga as instruções de instalação e execute Iniciar.cmd.

- Fluxo de uso inspirado em https://saveyt.net/ com interface própria.
- Motor de download https://github.com/yt-dlp/yt-dlp
- Processamento de áudio e vídeo https://ffmpeg.org/

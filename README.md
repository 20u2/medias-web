# medias. Web

Biblioteca pessoal de mídias para navegador e instalação na tela inicial. Os dados ficam no armazenamento local do navegador. Nenhuma conta ou servidor de banco de dados é necessário.

## Instalar no iPhone

Abra o site no Safari, toque em **Compartilhar** e escolha **Adicionar à Tela de Início**. Abra uma vez com internet para preparar o uso offline. A pesquisa em catálogos requer conexão.

## Backups

Em **Configurações e backup**, exporte ou importe o arquivo ZIP no formato medias. backup 1, compatível com o banco e as imagens das versões PC e Android. A importação substitui a biblioteca local e guarda uma cópia de recuperação no navegador. Guarde backups exportados em um local seguro, pois o navegador pode limpar seus dados.

## Desenvolvimento local

Sirva esta pasta por HTTP em localhost, por exemplo com python -m http.server 8000. Abra http://localhost:8000. A instalação e o modo offline exigem HTTPS ou localhost.

O aplicativo usa SQLite compilado para WebAssembly (sql.js) e fflate. As licenças estão em vendor/. As consultas usam AniList, Open Library, TVMaze e iTunes. Alguns catálogos podem impedir o download de capas pelo navegador. Nesse caso, é possível escolher uma capa manualmente.

Para publicar uma atualização, altere a versão do cache em sw.js.

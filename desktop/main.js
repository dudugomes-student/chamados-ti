// Programa Escalare Chamados para Windows (antes Chamados TI).
// Abre o app numa janela própria, fica no ícone ao lado do relógio, abre junto com o Windows,
// tira print da tela para anexar e se atualiza sozinho pelas versões publicadas no GitHub.
const { app, BrowserWindow, protocol, net, shell, Menu, Tray, nativeImage, ipcMain, desktopCapturer, screen } = require('electron');
const path = require('path');
const { pathToFileURL } = require('url');

let autoUpdater = null;
try { ({ autoUpdater } = require('electron-updater')); } catch { /* rodando sem o atualizador */ }

app.setAppUserModelId('br.com.chamadosti.app');
// Mantém a pasta de dados do nome antigo, para ninguém precisar entrar de novo depois da troca de nome.
app.setPath('userData', path.join(app.getPath('appData'), 'Chamados TI'));
app.commandLine.appendSwitch('force-prefers-no-reduced-motion');
// Usa a placa de vídeo mesmo em drivers que o Chromium deixa na lista de bloqueio (comum em Intel), para as animações não travarem.
app.commandLine.appendSwitch('ignore-gpu-blocklist');
app.commandLine.appendSwitch('enable-gpu-rasterization');

protocol.registerSchemesAsPrivileged([
  { scheme: 'chamados', privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true } },
]);

const pasta = path.join(__dirname, 'app');
let janela = null;
let bandeja = null;
let saindo = false;
let naoLidas = 0;

function mostrar() {
  if (!janela) return criarJanela();
  if (janela.isMinimized()) janela.restore();
  janela.show();
  janela.focus();
}

function criarJanela() {
  janela = new BrowserWindow({
    width: 1320,
    height: 860,
    minWidth: 380,
    minHeight: 560,
    title: 'Escalare Chamados',
    backgroundColor: '#ECEDF8',
    autoHideMenuBar: true,
    icon: path.join(__dirname, 'build', 'icon.png'),
    show: !process.argv.includes('--oculto'),
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      preload: path.join(__dirname, 'preload.js'),
    },
  });
  janela.loadURL('chamados://app/index.html');
  janela.webContents.setWindowOpenHandler(({ url }) => { shell.openExternal(url); return { action: 'deny' }; });
  janela.webContents.on('will-navigate', (e, url) => {
    if (!url.startsWith('chamados://')) { e.preventDefault(); shell.openExternal(url); }
  });
  // Fechar a janela só esconde: o app continua recebendo chamados e mensagens.
  janela.on('close', (e) => {
    if (!saindo) { e.preventDefault(); janela.hide(); }
  });
}

function criarBandeja() {
  const icone = nativeImage.createFromPath(path.join(pasta, 'assets', 'bandeja.png'));
  bandeja = new Tray(icone);
  atualizarBandeja();
  bandeja.on('click', mostrar);
}

function atualizarBandeja() {
  if (!bandeja) return;
  bandeja.setToolTip(naoLidas ? `Escalare Chamados · ${naoLidas} ${naoLidas === 1 ? 'mensagem nova' : 'mensagens novas'}` : 'Escalare Chamados');
  bandeja.setContextMenu(Menu.buildFromTemplate([
    { label: 'Abrir Escalare Chamados', click: mostrar },
    { label: 'Abrir com o Windows', type: 'checkbox', checked: app.getLoginItemSettings().openAtLogin, click: (i) => app.setLoginItemSettings({ openAtLogin: i.checked, args: ['--oculto'] }) },
    { type: 'separator' },
    { label: 'Sair', click: () => { saindo = true; app.quit(); } },
  ]));
}

// Print da tela inteira (tela onde está o mouse), com a janela do app escondida por um instante.
ipcMain.handle('capturar-tela', async () => {
  const estavaVisivel = janela && janela.isVisible();
  if (estavaVisivel) janela.hide();
  await new Promise((r) => setTimeout(r, 350));
  try {
    const alvo = screen.getDisplayNearestPoint(screen.getCursorScreenPoint());
    const { width, height } = alvo.size;
    const fator = alvo.scaleFactor || 1;
    const fontes = await desktopCapturer.getSources({ types: ['screen'], thumbnailSize: { width: Math.round(width * fator), height: Math.round(height * fator) } });
    const fonte = fontes.find((f) => String(f.display_id) === String(alvo.id)) || fontes[0];
    return fonte ? fonte.thumbnail.toDataURL() : null;
  } finally {
    if (estavaVisivel) mostrar();
  }
});

ipcMain.on('contador', (_e, n) => {
  naoLidas = Number(n) || 0;
  atualizarBandeja();
  if (janela) janela.setOverlayIcon(naoLidas ? nativeImage.createFromPath(path.join(pasta, 'assets', 'bandeja.png')) : null, naoLidas ? `${naoLidas} novas` : '');
  if (naoLidas && janela && !janela.isFocused()) janela.flashFrame(true);
});
ipcMain.on('mostrar', mostrar);

const unica = app.requestSingleInstanceLock();
if (!unica) {
  app.quit();
} else {
  app.on('second-instance', mostrar);

  app.whenReady().then(() => {
    Menu.setApplicationMenu(null);
    protocol.handle('chamados', (req) => {
      const { pathname } = new URL(req.url);
      const arquivo = path.normalize(path.join(pasta, decodeURIComponent(pathname)));
      if (!arquivo.startsWith(pasta)) return new Response('Não encontrado', { status: 404 });
      return net.fetch(pathToFileURL(arquivo).toString());
    });
    // Na primeira vez, já deixa marcado para abrir com o Windows.
    if (app.isPackaged && !app.getLoginItemSettings().openAtLogin && !require('fs').existsSync(path.join(app.getPath('userData'), 'iniciado-2'))) {
      app.setLoginItemSettings({ openAtLogin: true, args: ['--oculto'] });
      require('fs').writeFileSync(path.join(app.getPath('userData'), 'iniciado-2'), '1');
    }
    criarJanela();
    criarBandeja();
    if (app.isPackaged && autoUpdater) {
      autoUpdater.autoInstallOnAppQuit = true;
      autoUpdater.checkForUpdatesAndNotify().catch(() => {});
      setInterval(() => autoUpdater.checkForUpdatesAndNotify().catch(() => {}), 4 * 60 * 60 * 1000);
    }
  });

  app.on('before-quit', () => { saindo = true; });
  app.on('window-all-closed', () => { /* continua na bandeja */ });
}

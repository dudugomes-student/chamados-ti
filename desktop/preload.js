// Ponte segura entre o app e o Windows: só estas funções ficam disponíveis para as telas.
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('chamadosDesktop', {
  capturarTela: () => ipcRenderer.invoke('capturar-tela'),
  contador: (n) => ipcRenderer.send('contador', n),
  mostrar: () => ipcRenderer.send('mostrar'),
});

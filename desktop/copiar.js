// Copia as telas (pasta public) para dentro do programa desktop.
// O app é o mesmo do celular: uma correção em public vale aqui depois de rodar este script.
const fs = require('fs');
const path = require('path');

const raiz = path.join(__dirname, '..', 'public');
const destino = path.join(__dirname, 'app');

fs.rmSync(destino, { recursive: true, force: true });
fs.cpSync(raiz, destino, { recursive: true });
console.log('Telas copiadas para desktop/app');

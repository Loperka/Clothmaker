const { contextBridge } = require('electron');

contextBridge.exposeInMainWorld('clothmakerDesktop', {
  isElectron: true,
  platform: process.platform,
  version: '1.0.4',
});

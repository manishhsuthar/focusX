// The only bridge between the pages and the desktop. Pages get these few messages and nothing else.
const { contextBridge, ipcRenderer } = require('electron');

const send = (channel) => (value) => ipcRenderer.send(channel, value);
const listen = (channel) => (fn) => ipcRenderer.on(channel, (_event, value) => fn(value));

contextBridge.exposeInMainWorld('desktop', {
  // the full window
  publish: send('publish'),
  window: send('window'),
  left: send('left'),
  startup: (on) => ipcRenderer.invoke('startup', on),      // true or false changes it, nothing only asks
  hear: (on) => ipcRenderer.invoke('hear', on),            // the music this computer plays
  onSound: listen('sound'),
  onCommand: listen('command'),
  // the floating Hoot
  ready: send('ready'),
  command: (name, value) => ipcRenderer.send('command', { name, value }),
  size: send('size'),
  air: send('air'),
  onAir: listen('air'),
  onState: listen('state'),
  onPlace: listen('place'),
  // the sky, where he flies
  onFly: listen('fly'),
  flight: send('flight'),
});

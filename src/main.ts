import { startGame } from './game/app';

const canvas = document.querySelector<HTMLCanvasElement>('#view');
const host = document.querySelector<HTMLElement>('#ui');
if (canvas && host) void startGame(canvas, host);

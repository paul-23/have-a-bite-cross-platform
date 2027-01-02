import { startSession } from '../party/session.js';
import { createBoard } from './board.js';

startSession(createBoard, ['play', 'bread']);

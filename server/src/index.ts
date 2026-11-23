import { listen } from '@colyseus/tools';
import app from './app.config.js';

// Port from the PORT environment variable when the host sets one (Render does), else 2567.
listen(app);

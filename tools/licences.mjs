// The built site carries the licence texts and the sources of the aircraft models, as their licences ask.
import { copyFileSync, cpSync } from 'node:fs';
cpSync('licences', 'dist/licences', { recursive: true }); copyFileSync('LICENSE', 'dist/LICENSE');

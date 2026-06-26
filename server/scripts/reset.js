// Wipe data.json and rebuild the seed dataset. Run with: npm run reset-data
import { reset } from '../db.js';
reset();
console.log('Data reset to fresh seed.');

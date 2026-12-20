// Keep the original entry point and use the same v5 build as the other examples.
import { rebuild } from '../rebuild-example.mjs';
await rebuild('idc', process.argv[2]);

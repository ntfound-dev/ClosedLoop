import {cpSync, rmSync} from 'node:fs';
rmSync('dist',{recursive:true,force:true});
cpSync('public','dist',{recursive:true});
cpSync('node_modules/@evenrealities/even_hub_sdk/dist/index.js','dist/vendor/even.js');

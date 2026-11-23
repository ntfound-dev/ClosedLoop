import {cpSync, rmSync, readFileSync, writeFileSync} from 'node:fs';
import {execFileSync} from "node:child_process";
rmSync('dist',{recursive:true,force:true});
cpSync('public','dist',{recursive:true});
cpSync('node_modules/@evenrealities/even_hub_sdk/dist/index.js','dist/vendor/even.js');
const g2='dist/g2';
cpSync('public',g2,{recursive:true});
rmSync(g2+'/g2-setup.html');
cpSync('dist/vendor/even.js',g2+'/vendor/even.js');
const html=readFileSync('public/index.html','utf8')
  .replace('<html lang','<html data-even lang')
  .replace('href="/style.css"','href="./style.css"').replace('src="/ui.js"','src="./ui.js"')
  .replace(/<section id="signin".*?<\/section>/s,
    '<section id="signin" class="panel" hidden><h1>Connect your group</h1><p>Send /inbox@ClosedLoopDemo_bot in your Telegram group. Open the group inbox link and press Start in the private chat. Choose Copy G2 pairing code.</p><form id="pair-form"><label for="pair-code">Private pairing code</label> <input id="pair-code" type="password" required autocomplete="off"> <button>Connect</button></form><p id="login-error" role="alert"></p></section>');
writeFileSync(g2+'/index.html',html);
execFileSync('node_modules/.bin/evenhub',['pack','app.json',g2,'-o','dist/ClosedLoop.ehpk','--sdk-ver','0.0.16'],{stdio:'inherit'});

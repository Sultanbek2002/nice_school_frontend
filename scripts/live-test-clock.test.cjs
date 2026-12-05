const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const ts=require('typescript');
for(const app of ['frontend','admin']){
 const source=fs.readFileSync(path.resolve(__dirname,'../../',app,'src/utils/liveTestTimer.ts'),'utf8');
 const js=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS}}).outputText;
 let elapsed=0,wallClock=Date.now()+7200000;
 const context={exports:{},performance:{now:()=>elapsed},Date:{now:()=>wallClock}};
 vm.runInNewContext(js,context);
 const timer=context.exports.createLiveTestCountdown({ends_at:1,remaining_ms:30000});
 assert.equal(timer(),30);
 elapsed=5001;assert.equal(timer(),25);
 wallClock-=86400000;assert.equal(timer(),25,'wall clock adjustment must not affect countdown');
 elapsed=30000;assert.equal(timer(),0);
 elapsed=0;
 const synchronized=context.exports.createLiveTestCountdown({ends_at:110,server_now:100});
 assert.equal(synchronized(),10);
 elapsed=10001;assert.equal(synchronized(),0);
 const closed=context.exports.createLiveTestCountdown({ends_at:99999999999,remaining_ms:0});
 assert.equal(closed(),0,'closed question must not restart');
 console.log(app+': relative timer, clock skew, wall-clock changes, server sync, expiry PASS');
}

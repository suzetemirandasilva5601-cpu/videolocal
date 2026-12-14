import test from 'node:test';
import assert from 'node:assert/strict';
import {normalizeUrl} from './server.mjs';
test('normaliza vídeos e Shorts sem encaminhar parâmetros extras',()=>{
 const expected='https://www.youtube.com/watch?v=aqz-KE-bpKQ';
 for(const url of [expected+'&list=foo','https://youtu.be/aqz-KE-bpKQ?t=20','https://www.youtube.com/shorts/aqz-KE-bpKQ','https://m.youtube.com/watch?v=aqz-KE-bpKQ'])assert.equal(normalizeUrl(url),expected);
});
test('rejeita hosts arbitrários, links sem vídeo e esquemas inválidos',()=>{
 for(const url of ['file:///C:/Windows','https://127.0.0.1/','https://youtube.com.evil.test/watch?v=aqz-KE-bpKQ','https://www.youtube.com/playlist?list=foo','https://www.youtube.com:8080/watch?v=aqz-KE-bpKQ','https://user@youtube.com/watch?v=aqz-KE-bpKQ','https://youtube.com/watch?v=--exec','garbage'])assert.throws(()=>normalizeUrl(url));
});
